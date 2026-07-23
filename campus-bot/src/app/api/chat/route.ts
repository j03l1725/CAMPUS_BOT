import { google } from "@ai-sdk/google";
import { streamText } from "ai";
import {
  checkRateLimit,
  checkBadWords,
  checkPromptInjection,
  buildContextualQuery,
} from "@/lib/security";
import { buildPromptWithContext } from "@/lib/prompts";
import { searchDocuments, addToCache } from "@/lib/rag";
import { logQueryMetric } from "@/lib/metrics";
import { resolveModel, isLocalModel, streamLocalChat } from "@/lib/llm";
import { supabase } from "@/lib/supabase";
import { verifyParticipantToken, PARTICIPANT_COOKIE } from "@/lib/evaluacion-token";

export const runtime = "nodejs";

// Tiempo máximo de la fase de intervención (debe coincidir con IntervencionTimer).
const INTERVENCION_LIMIT_SECONDS = 1200; // 20 min

// Enforcement de tiempo para el Grupo B: si un participante en fase de
// intervención excede su tiempo, se le bloquea el chat (aunque haya saltado el
// temporizador del cliente) para que la comparación A/B sea justa en tiempo.
async function intervencionTimeExceeded(cookieHeader: string): Promise<boolean> {
  const m = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${PARTICIPANT_COOKIE}=([^;]+)`),
  );
  if (!m) return false;
  const verified = await verifyParticipantToken(decodeURIComponent(m[1]));
  if (!verified) return false;
  const { data } = await supabase
    .from("evaluation_participants")
    .select("grupo, estado, intervencion_inicio_at")
    .eq("participant_id", verified.participantId)
    .maybeSingle();
  if (
    data?.grupo === "B" &&
    data?.estado === "intervencion" &&
    data?.intervencion_inicio_at
  ) {
    const elapsed =
      (Date.now() - new Date(data.intervencion_inicio_at).getTime()) / 1000;
    return elapsed > INTERVENCION_LIMIT_SECONDS;
  }
  return false;
}

// Extract text from AI SDK v6 message (supports both .content and .parts[])
function extractText(msg: Record<string, unknown>): string {
  // v6 format: parts array
  if (Array.isArray(msg.parts)) {
    return (msg.parts as Array<{ type: string; text?: string }>)
      .filter((p) => p.type === "text" && p.text)
      .map((p) => p.text)
      .join("");
  }
  // Fallback: direct content string
  if (typeof msg.content === "string") return msg.content;
  return "";
}

export async function POST(req: Request) {
  try {
    // Get client IP
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";

    // Parse body
    const { messages } = await req.json();

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return new Response("Mensajes inválidos", { status: 400 });
    }

    const lastMessage = messages[messages.length - 1];
    if (lastMessage.role !== "user") {
      return new Response("Se espera un mensaje del usuario", { status: 400 });
    }

    const userText = extractText(lastMessage);

    if (!userText.trim()) {
      return new Response("Mensaje vacío", { status: 400 });
    }

    // === Detect mode + modelo seleccionado ===
    const url = new URL(req.url);
    const mode = (url.searchParams.get("mode") || "chatbot") as "chatbot" | "instructor";
    const modelId = resolveModel(url.searchParams.get("model")); // default: gemma4:12b (local)

    // === Enforcement de tiempo (Grupo B en intervención) ===
    if (await intervencionTimeExceeded(req.headers.get("cookie") || "")) {
      return new Response(
        '⏱️ Se acabó tu tiempo de consulta con el chatbot. Por favor presiona "Terminar" para pasar al test.',
        { status: 200 },
      );
    }

    // === SECURITY LAYER 1: Rate Limiting ===
    const rateCheck = checkRateLimit(ip);
    if (!rateCheck.allowed) {
      return new Response(rateCheck.message, { status: 429 });
    }

    // === SECURITY LAYER 2: Bad Words ===
    const badWordsCheck = checkBadWords(userText, mode);
    if (!badWordsCheck.clean) {
      return new Response(badWordsCheck.message, { status: 200 });
    }

    // === SECURITY LAYER 3: Prompt Injection ===
    const injectionCheck = checkPromptInjection(userText);
    if (!injectionCheck.safe) {
      return new Response(injectionCheck.message, { status: 200 });
    }

    // === Build Contextual Query ===
    // Normalize history to { role, content } for the context builder
    const normalizedHistory = messages.map(
      (m: Record<string, unknown>) => ({
        role: m.role as "user" | "assistant" | "system" | "data",
        content: extractText(m),
      })
    );
    const contextualQuery = buildContextualQuery(userText, normalizedHistory);

    // Detect if this is a follow-up (short message in a conversation)
    const isFollowUp = userText.length < 20 && messages.length >= 3;

    // === RAG Search ===
    const {
      context,
      embedding,
      cached,
      cachedResponse,
      docIds,
      topSimilarity,
      retrievalMs,
    } = await searchDocuments(contextualQuery, mode);

    // If semantic cache hit, return cached response directly
    // BUT skip cache for follow-ups — they need the model to see conversation history
    if (cached && cachedResponse && !isFollowUp) {
      logQueryMetric({
        canal: mode,
        modelo: modelId,
        consulta: userText,
        cacheHit: true,
        retrievalMs,
        respuestaChars: cachedResponse.length,
      });
      return new Response(cachedResponse, { status: 200 });
    }

    // === Read user name from cookie ===
    const cookieHeader = req.headers.get("cookie") || "";
    const userNameMatch = cookieHeader.match(/campusbot-username=([^;]+)/);
    const userName = userNameMatch ? decodeURIComponent(userNameMatch[1]) : null;

    // === Build System Prompt ===
    let systemPrompt = buildPromptWithContext(context, mode);
    if (userName) {
      systemPrompt += `\n\nEl estudiante se llama ${userName}. Usa su nombre de forma natural en la conversación (no en cada mensaje, pero sí al saludar o cuando sea apropiado).`;
    }

    // === Stream: modelo LOCAL (Ollama) por defecto, Gemini oculto (investigación) ===
    const chatMessages = normalizedHistory
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({
        role: (m.role === "assistant" ? "assistant" : "user") as
          | "user"
          | "assistant",
        content: m.content,
      }));

    if (isLocalModel(modelId)) {
      return await streamLocalChat({
        model: modelId,
        system: systemPrompt,
        messages: chatMessages,
        onFinish: (text, timing) => {
          addToCache(embedding, text, mode);
          logQueryMetric({
            canal: mode,
            modelo: modelId,
            consulta: userText,
            cacheHit: false,
            docIds,
            topSimilarity,
            retrievalMs,
            ttftMs: timing.ttftMs,
            totalMs: timing.totalMs,
            respuestaChars: text.length,
            sinContexto: !docIds || docIds.length === 0,
          });
        },
      });
    }

    // Fallback Gemini (solo si se pide explícitamente ?model=gemini-2.5-flash)
    const result = streamText({
      model: google(modelId),
      system: systemPrompt,
      messages: chatMessages,
      onFinish: ({ text }) => {
        addToCache(embedding, text, mode);
      },
    });

    return result.toTextStreamResponse();
  } catch (error) {
    console.error("CampusBot API Error:", error);
    return new Response(
      "❌ Ocurrió un error interno. Por favor intenta de nuevo.",
      { status: 500 }
    );
  }
}
