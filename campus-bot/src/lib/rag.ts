import { supabase } from "./supabase";
import { generateEmbedding } from "./embedding";

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";

interface RagResult {
  id: number;
  contenido: string;
  metadata: Record<string, string>;
  similarity: number;
}

// --- Semantic Cache ---
interface CacheEntry {
  embedding: number[];
  response: string;
  timestamp: number;
  mode: string; // "chatbot" | "instructor" — no mezclar respuestas entre modos
}

const cache: CacheEntry[] = [];
const CACHE_MAX = 50;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CACHE_SIMILARITY_THRESHOLD = 0.88;

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function checkCache(embedding: number[], mode: string): string | null {
  const now = Date.now();
  for (let i = cache.length - 1; i >= 0; i--) {
    if (now - cache[i].timestamp > CACHE_TTL_MS) cache.splice(i, 1);
  }

  for (const entry of cache) {
    if (
      entry.mode === mode &&
      cosineSimilarity(embedding, entry.embedding) >=
        CACHE_SIMILARITY_THRESHOLD
    ) {
      return entry.response;
    }
  }
  return null;
}

export function addToCache(
  embedding: number[],
  response: string,
  mode: string = "chatbot",
) {
  if (response.length < 30) return;
  if (cache.length >= CACHE_MAX) cache.shift();
  cache.push({ embedding, response, timestamp: Date.now(), mode });
}

// --- RAG Search ---
export async function searchDocuments(
  query: string,
  mode: string = "chatbot"
): Promise<{
  context: string;
  embedding: number[];
  cached: boolean;
  cachedResponse?: string;
  /** Ids de los fragmentos entregados como contexto (para métricas). */
  docIds?: number[];
  /** Similitud del mejor fragmento recuperado. */
  topSimilarity?: number;
  /** Tiempo de la etapa de recuperación en ms. */
  retrievalMs?: number;
}> {
  const tRag = Date.now();
  const embedding = await generateEmbedding(query);

  // Check semantic cache (separado por modo: chat vs avatar)
  const cachedResponse = checkCache(embedding, mode);
  if (cachedResponse) {
    return {
      context: "",
      embedding,
      cached: true,
      cachedResponse,
      retrievalMs: Date.now() - tRag,
    };
  }

  // Recuperación amplia (12 candidatos) → se conservan los mejores por similitud.
  const { data, error } = await supabase.rpc("match_campus_docs", {
    query_embedding: embedding,
    match_threshold: 0.30,
    match_count: 12,
  });

  if (error) {
    console.error("RAG search error:", error);
    return {
      context: "Error al buscar en la base de datos documental.",
      embedding,
      cached: false,
      docIds: [],
      retrievalMs: Date.now() - tRag,
    };
  }

  const results = (data as RagResult[]) || [];

  if (results.length === 0) {
    return {
      context:
        "No se encontraron documentos relevantes para esta consulta en la base de datos de la UTI.",
      embedding,
      cached: false,
      docIds: [],
      retrievalMs: Date.now() - tRag,
    };
  }

  // Selección por similitud pura. La evaluación técnica del 2026-07-22 (32 consultas
  // sobre el corpus real) midió que conservar 10 fragmentos recupera más normativa
  // correcta (0,87) que reordenar 6 con el LLM (0,84), sin la llamada extra ni sus
  // ~2,7 s, y corrigió el fallo de "dónde se presenta la solicitud". El avatar usa 5
  // porque sus respuestas son cortas y prioriza el tiempo de reacción.
  const topN = mode === "instructor" ? 5 : 10;
  const selected = results.slice(0, topN);

  // Build context from chunks with rich metadata
  const context = selected
    .map((r, i) => {
      const doc =
        r.metadata?.documento_descripcion ||
        r.metadata?.documento ||
        "Documento UTI";
      const section = r.metadata?.seccion || "";
      const page = r.metadata?.pagina ? `Pág. ${r.metadata.pagina}` : "";
      const article = r.metadata?.articulo || "";
      const tipo = r.metadata?.tipo || "";

      const parts = [doc, tipo, section, article, page].filter(Boolean);
      const header = `[${parts.join(" | ")}]`;

      return `### Fragmento ${i + 1} (similitud: ${(r.similarity * 100).toFixed(1)}%)\n${header}\n${r.contenido}`;
    })
    .join("\n\n---\n\n");

  return {
    context,
    embedding,
    cached: false,
    docIds: selected.map((r) => r.id),
    topSimilarity: selected[0]?.similarity,
    retrievalMs: Date.now() - tRag,
  };
}
