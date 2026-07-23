/* ============================================================
   CampusBot — Métricas por consulta
   Registra en `query_metrics` cómo se comportó cada consulta real:
   qué se recuperó, cuánto tardó y si respondió desde el caché.
   Sirve para evaluar el sistema en producción sin sesiones de laboratorio.

   No guarda datos de contacto ni identificadores del estudiante: solo el
   texto de la consulta y las medidas técnicas. Nunca bloquea la respuesta
   ni la interrumpe si la base falla.
   ============================================================ */

import { query } from "./db";

export interface QueryMetric {
  canal: string;
  modelo: string;
  consulta: string;
  cacheHit: boolean;
  docIds?: number[];
  topSimilarity?: number;
  retrievalMs?: number;
  ttftMs?: number | null;
  totalMs?: number;
  respuestaChars?: number;
  sinContexto?: boolean;
}

/** Inserta la métrica sin bloquear: los fallos se registran y se ignoran. */
export function logQueryMetric(m: QueryMetric): void {
  void query(
    `INSERT INTO query_metrics
       (canal, modelo, consulta, cache_hit, doc_ids, top_similarity,
        retrieval_ms, ttft_ms, total_ms, respuesta_chars, sin_contexto)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      m.canal,
      m.modelo,
      m.consulta.slice(0, 2000),
      m.cacheHit,
      m.docIds ?? null,
      m.topSimilarity ?? null,
      m.retrievalMs ?? null,
      m.ttftMs ?? null,
      m.totalMs ?? null,
      m.respuestaChars ?? null,
      m.sinContexto ?? false,
    ],
  ).catch((e) => {
    console.error("[metrics] no se pudo registrar la consulta:", (e as Error).message);
  });
}
