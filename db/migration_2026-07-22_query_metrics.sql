-- Métricas por consulta (2026-07-22)
-- Registra el comportamiento del asistente en uso real para poder evaluar el sistema
-- en producción sin depender de sesiones de laboratorio. No guarda datos personales:
-- solo la consulta, qué se recuperó y cuánto tardó.

CREATE TABLE IF NOT EXISTS public.query_metrics (
  id             bigserial PRIMARY KEY,
  created_at     timestamptz NOT NULL DEFAULT now(),
  canal          text,            -- 'chatbot' | 'instructor' (avatar) | 'telegram'
  modelo         text,            -- gemma4:12b | qwen3:14b | ...
  consulta       text,            -- pregunta del estudiante (sin datos de contacto)
  cache_hit      boolean NOT NULL DEFAULT false,
  doc_ids        integer[],       -- fragmentos entregados como contexto
  top_similarity numeric(6,4),    -- similitud del mejor fragmento
  retrieval_ms   integer,         -- tiempo de la etapa de recuperación
  ttft_ms        integer,         -- tiempo hasta la primera palabra generada
  total_ms       integer,         -- tiempo total de la generación
  respuesta_chars integer,        -- extensión de la respuesta
  sin_contexto   boolean NOT NULL DEFAULT false  -- no se recuperó ningún fragmento
);

CREATE INDEX IF NOT EXISTS query_metrics_created_idx ON public.query_metrics (created_at DESC);
CREATE INDEX IF NOT EXISTS query_metrics_canal_idx   ON public.query_metrics (canal);
