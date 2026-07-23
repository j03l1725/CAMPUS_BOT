/* ============================================================
   CampusBot — Capa de modelos locales (Ollama)
   Llama a la API nativa de Ollama (/api/chat) con streaming.
   Sin dependencias nuevas: control total del stream de texto,
   compatible con TextStreamChatTransport del cliente.

   IMPORTANTE — num_ctx: el system prompt + contexto RAG puede superar
   los 4096 tokens del contexto por defecto de Ollama. Si se llena el
   contexto no queda espacio para generar (done_reason "length", 1 token).
   Por eso fijamos num_ctx amplio y num_predict para la salida.
   ============================================================ */

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX || 8192);
const NUM_PREDICT = Number(process.env.OLLAMA_NUM_PREDICT || 1024);
// Mantiene el modelo cargado en la GPU entre consultas. Sin esto, tras unos minutos
// de inactividad Ollama lo descarga y el siguiente estudiante paga el arranque en frío
// (se midieron ~10 s solo en subir los pesos a la memoria de vídeo). Es una petición
// por consulta, no una configuración del servidor: la GPU es compartida con el
// laboratorio, así que se usa un valor moderado y no una permanencia indefinida.
const KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE || "30m";

export type ModelInfo = {
  label: string;
  provider: "ollama" | "google";
  hidden?: boolean; // no se muestra en el selector público
};

// Local primero: Gemma 4 (primario) → Qwen3. Gemini queda OCULTO como 3ª
// opción (solo rama investigación; la tesis exige modelos locales).
export const MODEL_CATALOG: Record<string, ModelInfo> = {
  "gemma4:12b": { label: "Gemma 4 (local)", provider: "ollama" },
  "qwen3:14b": { label: "Qwen3 14B (local)", provider: "ollama" },
  "gemini-2.5-flash": { label: "Gemini 2.5 Flash", provider: "google", hidden: true },
};

export const DEFAULT_MODEL = "gemma4:12b";

export function resolveModel(id?: string | null): string {
  if (id && Object.prototype.hasOwnProperty.call(MODEL_CATALOG, id)) return id;
  return DEFAULT_MODEL;
}

export function isLocalModel(id: string): boolean {
  return MODEL_CATALOG[id]?.provider === "ollama";
}

type ChatMsg = { role: "user" | "assistant"; content: string };

/**
 * Generación local SIN streaming (Ollama /api/chat, stream:false).
 * La usa el webhook de Telegram, que necesita la respuesta completa
 * para enviarla en un solo mensaje.
 */
export async function generateLocalText(opts: {
  model: string;
  system: string;
  messages: ChatMsg[];
}): Promise<string> {
  const res = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: opts.model,
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
      stream: false,
      keep_alive: KEEP_ALIVE,
      think: false,
      options: {
        temperature: 0.4,
        num_ctx: NUM_CTX,
        num_predict: NUM_PREDICT,
      },
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama respondió ${res.status}: ${detail.slice(0, 200)}`);
  }
  const json = await res.json();
  const text: string = json?.message?.content ?? "";
  if (!text.trim()) throw new Error("Ollama devolvió una respuesta vacía");
  return text;
}

/**
 * Stream de texto plano desde Ollama (/api/chat), compatible con la respuesta
 * que espera TextStreamChatTransport (mismo formato que toTextStreamResponse).
 */
export async function streamLocalChat(opts: {
  model: string;
  system: string;
  messages: ChatMsg[];
  /** Recibe el texto completo y las marcas de tiempo de la generación (ms). */
  onFinish?: (
    text: string,
    timing: { ttftMs: number | null; totalMs: number },
  ) => void | Promise<void>;
}): Promise<Response> {
  const tStart = Date.now();
  let tFirst: number | null = null;
  const body = {
    model: opts.model,
    messages: [{ role: "system", content: opts.system }, ...opts.messages],
    stream: true,
    keep_alive: KEEP_ALIVE,
    think: false, // Qwen3: respuestas directas, sin bloque de razonamiento
    options: {
      temperature: 0.4,
      num_ctx: NUM_CTX, // ventana de contexto amplia (prompt RAG grande)
      num_predict: NUM_PREDICT, // tope de tokens de salida
    },
  };

  const upstream = await fetch(`${OLLAMA_BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "");
    throw new Error(`Ollama respondió ${upstream.status}: ${detail.slice(0, 200)}`);
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let full = "";

  const emit = (
    line: string,
    controller: ReadableStreamDefaultController<Uint8Array>,
  ) => {
    const t = line.trim();
    if (!t) return;
    try {
      const j = JSON.parse(t);
      const piece: string = j?.message?.content ?? "";
      if (piece) {
        if (tFirst === null) tFirst = Date.now();
        full += piece;
        controller.enqueue(encoder.encode(piece));
      }
    } catch {
      /* línea parcial / no-JSON: ignorar */
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) emit(line, controller);
        }
        if (buffer.trim()) emit(buffer, controller);
        if (opts.onFinish) {
          try {
            await opts.onFinish(full, {
              ttftMs: tFirst === null ? null : tFirst - tStart,
              totalMs: Date.now() - tStart,
            });
          } catch {
            /* la caché no debe romper el cierre del stream */
          }
        }
        controller.close();
      } catch (err) {
        console.error(`[llm] stream error tras ${full.length} chars:`, err);
        controller.close();
      }
    },
    cancel() {
      reader.cancel().catch(() => {});
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
