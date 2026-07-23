import { google } from "@ai-sdk/google";
import { generateText } from "ai";
import {
  checkRateLimit,
  checkBadWords,
  checkPromptInjection,
  buildContextualQuery,
} from "@/lib/security";
import { buildPromptWithContext } from "@/lib/prompts";
import { searchDocuments, addToCache } from "@/lib/rag";
import { parseSuggestions } from "@/lib/suggestions";
import { generateLocalText, DEFAULT_MODEL } from "@/lib/llm";
import { supabase } from "@/lib/supabase";
import { calculateScore } from "@/lib/scoring";

export const runtime = "nodejs";

const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
const WEBAPP_URL = process.env.WEBAPP_URL || "https://campus-bot.indoamericatech.com";

// Deduplication — track processed update IDs (small, OK to be in-memory)
const processedUpdates = new Set<number>();

const MAX_HISTORY = 10;

type ChatMessage = { role: "user" | "assistant"; content: string };

async function getConversation(chatId: number): Promise<{ messages: ChatMessage[]; messageCount: number }> {
  const { data } = await supabase
    .from("telegram_conversations")
    .select("messages, message_count")
    .eq("chat_id", chatId)
    .single();
  if (data) {
    return { messages: data.messages || [], messageCount: data.message_count || 0 };
  }
  return { messages: [], messageCount: 0 };
}

async function saveConversation(chatId: number, messages: ChatMessage[], messageCount: number) {
  await supabase
    .from("telegram_conversations")
    .upsert({
      chat_id: chatId,
      messages,
      message_count: messageCount,
      updated_at: new Date().toISOString(),
    }, { onConflict: "chat_id" });
}

// Promo messages — rotated every 5th message (cada canal tiene su propia URL)
const PROMOS = [
  `_También puedes conversar conmigo en la web: ${WEBAPP_URL}_`,
  `_Prueba hablar con Amel, el avatar virtual con voz: ${WEBAPP_URL}/avatar_`,
  `_Para una experiencia con voz y avatar 3D, visita: ${WEBAPP_URL}/avatar_`,
];

async function sendTelegramMessage(
  chatId: number,
  text: string,
  replyMarkup?: object
) {
  const payload: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: "Markdown",
  };
  if (replyMarkup) {
    payload.reply_markup = replyMarkup;
  }
  const res = await fetch(`${TELEGRAM_API}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  // If Markdown parse fails, retry without parse_mode
  if (!res.ok) {
    payload.parse_mode = undefined;
    payload.text = stripMarkdown(text);
    await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }
}

async function sendTypingAction(chatId: number) {
  await fetch(`${TELEGRAM_API}/sendChatAction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, action: "typing" }),
  });
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/#{1,6}\s/g, "")
    .replace(/\[SUGERENCIA\]\s*.+/g, "")
    .trim();
}

/** Telegram entiende *negrita* (un asterisco), no **negrita** (dos). */
function toTelegramMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, "*$1*")
    .replace(/#{1,6}\s/g, "")
    .trim();
}

async function processQuestion(chatId: number, userText: string, firstName?: string): Promise<void> {
  await sendTypingAction(chatId);

  // Security checks
  const rateCheck = checkRateLimit(String(chatId));
  if (!rateCheck.allowed) {
    await sendTelegramMessage(chatId, rateCheck.message || "Demasiados mensajes. Espera un momento.");
    return;
  }

  const badWordsCheck = checkBadWords(userText, "chatbot");
  if (!badWordsCheck.clean) {
    await sendTelegramMessage(chatId, stripMarkdown(badWordsCheck.message || ""));
    return;
  }

  const injectionCheck = checkPromptInjection(userText);
  if (!injectionCheck.safe) {
    await sendTelegramMessage(chatId, stripMarkdown(injectionCheck.message || ""));
    return;
  }

  // Get conversation history from Supabase
  const { messages: history, messageCount } = await getConversation(chatId);

  // Build contextual query
  const contextualQuery = buildContextualQuery(userText, history);
  const isFollowUp = userText.length < 20 && history.length >= 2;

  // RAG search (caché semántico propio del modo "telegram")
  const { context, embedding, cached, cachedResponse } =
    await searchDocuments(contextualQuery, "telegram");

  let responseText: string;

  if (cached && cachedResponse && !isFollowUp) {
    responseText = cachedResponse;
  } else {
    const systemPrompt = buildPromptWithContext(context, "telegram");
    const messagesForAI = [
      ...history,
      { role: "user" as const, content: userText },
    ];

    // Modelo LOCAL (Ollama) primero; Gemini solo como respaldo si el túnel
    // a la GPU falla, para que el bot nunca quede mudo.
    try {
      responseText = await generateLocalText({
        model: DEFAULT_MODEL,
        system: systemPrompt,
        messages: messagesForAI,
      });
    } catch (err) {
      console.error("Telegram: fallo el modelo local, usando respaldo Gemini:", err);
      const result = await generateText({
        model: google("gemini-2.5-flash"),
        system: systemPrompt,
        messages: messagesForAI,
      });
      responseText = result.text;
    }
    addToCache(embedding, responseText, "telegram");
  }

  // Por si el modelo emite [SUGERENCIA] pese al prompt: se elimina del texto.
  const { cleanText } = parseSuggestions(responseText);

  // Update conversation history
  history.push({ role: "user", content: userText });
  history.push({ role: "assistant", content: responseText });
  if (history.length > MAX_HISTORY) {
    history.splice(0, history.length - MAX_HISTORY);
  }

  // Persist to Supabase
  const newCount = messageCount + 1;
  await saveConversation(chatId, history, newCount);

  // Sync scoring to chat_sessions (fire-and-forget)
  const userMsgs = history.filter(m => m.role === "user").map(m => m.content);
  const scoring = calculateScore(userMsgs, false, history.length);
  supabase.from("chat_sessions").upsert({
    session_id: `telegram-${chatId}`,
    nombre: firstName || null,
    score: scoring.score,
    score_breakdown: scoring.breakdown,
    lead_temperature: scoring.temperature,
    intents_detected: scoring.intents,
    messages: history.slice(-50),
    message_count: history.length,
    platform: "telegram",
    updated_at: new Date().toISOString(),
  }, { onConflict: "session_id" }).then(() => {});

  // Add occasional promo (every 5th message)
  let finalText = toTelegramMarkdown(cleanText);
  if (newCount % 5 === 0) {
    const promo = PROMOS[Math.floor(newCount / 5) % PROMOS.length];
    finalText += `\n\n${promo}`;
  }

  await sendTelegramMessage(chatId, finalText);
}

export async function POST(req: Request) {
  try {
    // Verify secret token
    const secret = req.headers.get("x-telegram-bot-api-secret-token");
    if (
      process.env.TELEGRAM_WEBHOOK_SECRET &&
      secret !== process.env.TELEGRAM_WEBHOOK_SECRET
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

    const body = await req.json();

    // === Callbacks de botones antiguos (los botones de sugerencias se quitaron) ===
    const callbackQuery = body?.callback_query;
    if (callbackQuery) {
      const cbChatId = callbackQuery.message?.chat?.id;

      // Answer callback to remove loading spinner
      await fetch(`${TELEGRAM_API}/answerCallbackQuery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callback_query_id: callbackQuery.id }),
      });

      if (cbChatId) {
        await sendTelegramMessage(
          cbChatId,
          "Esos botones ya no se usan. Escríbeme tu pregunta directamente y te guío paso a paso."
        );
      }
      return new Response("OK", { status: 200 });
    }

    // === Handle regular text messages ===
    const message = body?.message;
    if (!message || !message.text) {
      return new Response("OK", { status: 200 });
    }

    // Ignore messages older than 30 seconds
    const messageAge = Math.floor(Date.now() / 1000) - (message.date || 0);
    if (messageAge > 30) {
      return new Response("OK", { status: 200 });
    }

    // Deduplicate
    const updateId: number = body.update_id;
    if (processedUpdates.has(updateId)) {
      return new Response("OK", { status: 200 });
    }
    processedUpdates.add(updateId);
    if (processedUpdates.size > 200) {
      const entries = Array.from(processedUpdates);
      entries.slice(0, 100).forEach((id) => processedUpdates.delete(id));
    }

    const chatId: number = message.chat.id;
    const userText: string = message.text.trim();
    const firstName: string = message.from?.first_name || "Estudiante";

    // Handle /start command
    if (userText === "/start") {
      await sendTelegramMessage(
        chatId,
        `¡Hola ${firstName}! 👋 Soy *CampusBot*, el agente-guía de la Facultad de Ingeniería de la *Universidad Tecnológica Indoamérica (UTI)*.\n\nTe acompaño paso a paso en tu trámite de *homologación*: requisitos, documentos, plazos y costos. También resuelvo dudas sobre mallas y reglamento académico.\n\nCuéntame tu caso o escribe directamente tu pregunta. ¿Quieres que te guíe paso a paso desde cero?`,
        {
          inline_keyboard: [
            [{ text: "🌐 Abrir CampusBot Web", url: WEBAPP_URL }],
            [{ text: "🎤 Hablar con Amel (Avatar)", url: `${WEBAPP_URL}/avatar` }],
          ],
        }
      );
      return new Response("OK", { status: 200 });
    }

    // Handle /help command
    if (userText === "/help") {
      await sendTelegramMessage(
        chatId,
        `*Comandos disponibles:*\n\n/start - Iniciar conversación\n/help - Ver esta ayuda\n/nuevo - Borrar historial y empezar de nuevo\n/web - Abrir el chatbot en la web\n\nO simplemente escríbeme tu pregunta sobre la UTI y te guío paso a paso.`
      );
      return new Response("OK", { status: 200 });
    }

    // Handle /nuevo command
    if (userText === "/nuevo") {
      await supabase.from("telegram_conversations").delete().eq("chat_id", chatId);
      await sendTelegramMessage(
        chatId,
        "Historial borrado. ¡Empecemos de nuevo! ¿En qué puedo ayudarte?"
      );
      return new Response("OK", { status: 200 });
    }

    // Handle /web command
    if (userText === "/web") {
      await sendTelegramMessage(
        chatId,
        "Visita CampusBot en la web para una experiencia completa:",
        {
          inline_keyboard: [
            [{ text: "🌐 CampusBot Web", url: WEBAPP_URL }],
            [{ text: "🎤 Hablar con Amel (Avatar)", url: `${WEBAPP_URL}/avatar` }],
          ],
        }
      );
      return new Response("OK", { status: 200 });
    }

    // Process the question
    await processQuestion(chatId, userText, firstName);

    return new Response("OK", { status: 200 });
  } catch (error) {
    console.error("Telegram webhook error:", error);
    return new Response("OK", { status: 200 });
  }
}
