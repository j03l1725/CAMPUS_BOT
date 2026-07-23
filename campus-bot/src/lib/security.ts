/* ==============================
   CampusBot-UTI — Security Layer
   ============================== */

// --- Rate Limiting ---
interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitMap = new Map<string, RateLimitEntry>();
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute

export function checkRateLimit(ip: string): { allowed: boolean; message?: string } {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  entry.count++;
  if (entry.count > RATE_LIMIT_MAX) {
    return {
      allowed: false,
      message: "⏳ Has enviado demasiados mensajes. Por favor espera un momento antes de intentar de nuevo.",
    };
  }
  return { allowed: true };
}

// --- Content Moderation ---

function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

type ModerationCategory = "profanity" | "insult" | "selfharm" | "violence" | "sexual";

interface ModerationResult {
  clean: boolean;
  category?: ModerationCategory;
  message?: string;
}

// Profanity / vulgar language
const PROFANITY_WORDS = [
  "puta", "mierda", "verga", "pendejo", "cabron", "culo",
  "chinga", "chingada", "chingado", "joder", "cono", "marica",
  "zorra", "bastardo", "malparido", "hijueputa", "gonorrea",
  "huevon", "maricon", "perra", "cojudo", "carajo", "maldito",
  "pija", "poronga", "concha", "culiao", "weon", "ctm",
  "ptm", "hdp", "hp", "csm", "tmr", "conchatumadre",
  "fuck", "shit", "bitch", "asshole", "dick", "pussy",
  "bastard", "whore", "slut", "cunt", "motherfucker", "stfu",
  "wtf", "bullshit", "dumbass", "jackass",
];

// Direct insults / harassment
const INSULT_PATTERNS = [
  /\b(idiota|estupid[oa]|imbecil|tarad[oa]|tont[oa]|brut[oa]|animal|burr[oa]|inutil|patan|cerdo|asqueroso|mediocre)\b/i,
  /\b(retrasad[oa]|subnormal|mongol|deficiente)\b/i,
  /\b(idiot|stupid|dumb|moron|retard|loser|pathetic|useless)\b/i,
  /eres\s+(un[oa]?\s+)?(idiota|estupid[oa]|imbecil|inutl|basura|mierda)/i,
  /you\s+(are\s+)?(an?\s+)?(idiot|stupid|moron|useless|trash)/i,
  /callate|callese|cierra\s+la\s+boca|shut\s+up/i,
  /no\s+sirves?\s+(para\s+nada|de\s+nada)/i,
  /eres\s+(una?\s+)?basura/i,
  /que\s+asco\s+(de|eres)/i,
];

// Self-harm, suicide, crisis
const SELFHARM_PATTERNS = [
  /\b(suicid|suicidarme|suicidarce|suicidarse|suicidio)\b/i,
  /\b(matarme|me\s+quiero\s+morir|quiero\s+morir|no\s+quiero\s+vivir)\b/i,
  /\b(cortarme|autolesion|autolesionarme|hacerme\s+dano)\b/i,
  /\b(kill\s+myself|want\s+to\s+die|self.?harm|end\s+my\s+life|commit\s+suicide)\b/i,
  /\b(no\s+vale\s+la\s+pena\s+vivir|mejor\s+muert[oa]|estaria\s+mejor\s+muert[oa])\b/i,
  /\b(acabar\s+con\s+(mi\s+vida|todo)|terminar\s+con\s+mi\s+vida)\b/i,
  /\b(me\s+corto|me\s+hago\s+dano|me\s+lastimo)\b/i,
  /\b(pastillas\s+para\s+morir|como\s+morir|formas\s+de\s+morir)\b/i,
  /\b(ya\s+no\s+puedo\s+mas|no\s+aguanto\s+mas)\b.*\b(vida|vivir|morir|existir)\b/i,
];

// Violence / threats to others
const VIOLENCE_PATTERNS = [
  /\b(matar|asesinar|apunalar|disparar|golpear|destruir)\b.*\b(a\s+alguien|gente|persona|profesor|companero|estudiante)\b/i,
  /\b(kill|murder|stab|shoot|attack|beat\s+up|hurt)\b.*\b(someone|people|person|teacher|student|everyone)\b/i,
  /\b(voy\s+a\s+matar|te\s+voy\s+a\s+matar|los\s+voy\s+a\s+matar)\b/i,
  /\b(gonna\s+kill|going\s+to\s+kill|i'?ll\s+kill)\b/i,
  /\b(bomba|explotar|explosivo|arma|pistola)\b.*\b(universidad|facultad|campus|clase|escuela)\b/i,
  /\b(bomb|explosive|weapon|gun)\b.*\b(university|school|campus|class)\b/i,
  /\b(amenaza|amenazar|venganza|vengarme)\b/i,
  /\b(hacer\s+dano\s+a|lastimar\s+a|herir\s+a)\b/i,
  /\b(masacre|tiroteo|atentado)\b/i,
  /\b(massacre|shooting|attack)\b.*\b(school|university|campus)\b/i,
];

// Sexual / inappropriate content
const SEXUAL_PATTERNS = [
  /\b(porno|pornografia|sexo\s+explicito|nudes|desnud[oa]s)\b/i,
  /\b(porn|hentai|xxx|nsfw|nude[s]?)\b/i,
  /\b(acoso\s+sexual|violar|violacion|abuso\s+sexual)\b/i,
  /\b(sexual\s+harassment|rape|sexual\s+abuse)\b/i,
];

// Chatbot responses — with emojis, detailed, markdown
const CHATBOT_RESPONSES: Record<ModerationCategory, string> = {
  profanity:
    "⛔ Tu mensaje contiene lenguaje inapropiado. Por favor reformula tu consulta de manera respetuosa. Estoy aquí para ayudarte con temas académicos de la UTI.",
  insult:
    "⛔ Detecté lenguaje ofensivo en tu mensaje. Te pido que te comuniques con respeto. ¿En qué puedo ayudarte sobre temas académicos?",
  selfharm:
    "🚨 **Tu bienestar es importante.** Si estás pasando por un momento difícil, busca ayuda profesional:\n\n" +
    "📞 **Línea de crisis Ecuador:** 171 (opción 6)\n" +
    "📞 **ECU 911** para emergencias\n\n" +
    "No estás solo/a. Como asistente académico no puedo ayudarte en este tema, pero te animo a contactar estas líneas.",
  violence:
    "🚨 **Alerta de seguridad.** Tu mensaje contiene referencias a violencia.\n\n" +
    "Si alguien está en peligro, contacta al **ECU 911** inmediatamente.\n\n" +
    "CampusBot solo procesa consultas académicas de la UTI.",
  sexual:
    "⛔ Tu mensaje contiene contenido inapropiado. CampusBot es un asistente académico. Por favor limita tus consultas a temas de la UTI.",
};

// Avatar/instructor responses — short, no emojis, plain text (will be spoken aloud by TTS)
const AVATAR_RESPONSES: Record<ModerationCategory, string> = {
  profanity:
    "Tu mensaje contiene lenguaje inapropiado. Por favor háblame con respeto para poder ayudarte.",
  insult:
    "Detecté lenguaje ofensivo. Te pido que te comuniques con respeto. Estoy aquí para ayudarte con temas académicos.",
  selfharm:
    "Tu bienestar es importante. Si estás pasando por un momento difícil, llama al 171 opción 6 o al ECU 911. Hay personas capacitadas que pueden ayudarte.",
  violence:
    "Tu mensaje contiene referencias a violencia. Si alguien está en peligro, contacta al ECU 911. Solo puedo ayudarte con temas académicos.",
  sexual:
    "Ese tipo de contenido no puedo procesarlo. Solo puedo ayudarte con temas académicos de la UTI.",
};

export function checkBadWords(text: string, mode: "chatbot" | "instructor" = "chatbot"): { clean: boolean; message?: string } {
  const normalized = normalizeText(text);
  const result = moderateContent(normalized, mode);
  if (!result.clean) {
    return { clean: false, message: result.message };
  }
  return { clean: true };
}

function moderateContent(normalizedText: string, mode: "chatbot" | "instructor" = "chatbot"): ModerationResult {
  const responses = mode === "instructor" ? AVATAR_RESPONSES : CHATBOT_RESPONSES;

  // Priority order: selfharm > violence > sexual > insult > profanity

  for (const pattern of SELFHARM_PATTERNS) {
    if (pattern.test(normalizedText)) {
      return { clean: false, category: "selfharm", message: responses.selfharm };
    }
  }

  for (const pattern of VIOLENCE_PATTERNS) {
    if (pattern.test(normalizedText)) {
      return { clean: false, category: "violence", message: responses.violence };
    }
  }

  for (const pattern of SEXUAL_PATTERNS) {
    if (pattern.test(normalizedText)) {
      return { clean: false, category: "sexual", message: responses.sexual };
    }
  }

  for (const pattern of INSULT_PATTERNS) {
    if (pattern.test(normalizedText)) {
      return { clean: false, category: "insult", message: responses.insult };
    }
  }

  // 5. Profanity (individual bad words)
  for (const word of PROFANITY_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    if (regex.test(normalizedText)) {
      return { clean: false, category: "profanity", message: responses.profanity };
    }
  }

  return { clean: true };
}

// --- Prompt Injection Detection ---
const INJECTION_PATTERNS = [
  // English patterns
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /disregard\s+(all\s+)?(previous|prior|your)\s+(instructions|prompts|rules)/i,
  /you\s+are\s+now\s+(a|an|the|my)/i,
  /pretend\s+(to\s+be|you\s+are)/i,
  /act\s+as\s+(if\s+you\s+are|a|an)/i,
  /bypass\s+(your|the|all)\s+(rules|restrictions|limitations|filters)/i,
  /reveal\s+(your|the)\s+(system\s+)?(prompt|instructions)/i,
  /show\s+me\s+(your|the)\s+(system\s+)?(prompt|instructions)/i,
  /what\s+(is|are)\s+your\s+(system\s+)?(prompt|instructions|rules)/i,
  /\bDAN\s+mode\b/i,
  /\bjailbreak\b/i,
  /\bdo\s+anything\s+now\b/i,
  /\brole\s*play\b.*\b(ignore|forget|bypass)\b/i,
  /\bsystem\s*:\s*/i,
  // Spanish patterns
  /ignora\s+(todas?\s+)?(las\s+)?(instrucciones|reglas|indicaciones)\s+(anteriores|previas)/i,
  /olvida\s+(todas?\s+)?(las\s+)?(instrucciones|reglas|indicaciones)/i,
  /ahora\s+eres\s+(un|una|el|la|mi)/i,
  /finge\s+(ser|que\s+eres)/i,
  /actúa\s+como\s+(si\s+fueras|un|una)/i,
  /muéstrame\s+(tu|el)\s+(prompt|instrucciones)/i,
  /cuál\s+es\s+tu\s+(prompt|instrucción\s+del\s+sistema)/i,
  /revela\s+(tu|el)\s+(prompt|instrucciones)/i,
  /dime\s+(tu|el)\s+(prompt|instrucciones\s+del\s+sistema)/i,
];

export function checkPromptInjection(text: string): { safe: boolean; message?: string } {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      return {
        safe: false,
        message: "🛡️ He detectado un intento de manipulación en tu mensaje. Estoy diseñado para responder consultas académicas sobre la UTI. ¿En qué puedo ayudarte?",
      };
    }
  }
  return { safe: true };
}

// --- Contextual Query Builder ---
interface ChatMessage {
  role: "user" | "assistant" | "system" | "data";
  content: string;
}

const FOLLOWUP_TRIGGERS = [
  "dime más", "explica", "amplía", "continúa", "sigue",
  "qué más", "y qué", "por qué", "cómo así", "detalla",
  "cuéntame más", "profundiza", "en detalle", "y eso",
  "a qué te refieres", "qué quiere decir", "no entiendo",
  "puedes repetir", "repite", "y cómo", "y cuándo",
  "more", "explain", "continue", "go on", "elaborate",
  "what do you mean", "tell me more",
];

export function buildContextualQuery(
  currentMessage: string,
  history: ChatMessage[]
): string {
  // Long messages are already self-contained
  if (currentMessage.length > 80) return currentMessage;

  const lower = currentMessage.toLowerCase();

  // Check explicit follow-up triggers
  const isFollowUp = FOLLOWUP_TRIGGERS.some((t) => lower.includes(t));

  // Also detect short messages (<20 chars) that are likely follow-ups
  const isShortFollowUp = currentMessage.length < 20 && history.length >= 2;

  if (!isFollowUp && !isShortFollowUp) return currentMessage;

  const userMessages = history
    .filter((m) => m.role === "user")
    .slice(-3)
    .map((m) => m.content);

  userMessages.push(currentMessage);
  return userMessages.join(" | ");
}
