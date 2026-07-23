/* ============================================================
   CampusBot — Embeddings RAG (LOCAL, bge-m3 vía Ollama)
   Reemplaza a Gemini gemini-embedding-001 (768) por bge-m3 (1024),
   multilingüe y mejor en español. Debe coincidir con el modelo que
   usa el ingestor (misma dimensión y modelo).
   ============================================================ */

const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434";
const EMBED_MODEL = process.env.OLLAMA_EMBED_MODEL || "bge-m3";
// Mantiene bge-m3 residente: ocupa solo 1,16 GB y se usa en cada consulta.
const KEEP_ALIVE = process.env.OLLAMA_KEEP_ALIVE || "30m";
export const EMBEDDING_DIMS = 1024;

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function generateEmbedding(
  text: string,
  retries = 3
): Promise<number[]> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${OLLAMA_BASE_URL}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: EMBED_MODEL, input: text, keep_alive: KEEP_ALIVE }),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });

      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Embedding (Ollama) error: ${res.status} ${err.slice(0, 200)}`);
      }

      const data = (await res.json()) as { embeddings?: number[][] };
      const emb = data?.embeddings?.[0];
      if (!emb || emb.length === 0) {
        throw new Error("Embedding (Ollama): respuesta vacía");
      }
      return emb;
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error("Embedding: max retries reached");
}
