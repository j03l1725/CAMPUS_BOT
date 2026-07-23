-- ============================================================
-- Migración 2026-06-22 — Rediseño de la evaluación a diseño INTRA-SUJETO
-- (tareas cronometradas + SUS + TAM corto). Reemplaza el A/B entre-grupos.
--
-- ⚠️ NO se aplica automáticamente. Revisar y aplicar manualmente sobre la BD
--    (producción VIVA). No hay datos reales de evaluación todavía, así que es seguro.
--    Aplicar con: psql ... -f db/migration_2026-06-22_intrasujeto.sql
-- ============================================================

BEGIN;

-- 1. Participante: orden contrabalanceado; grupo deja de ser obligatorio.
ALTER TABLE public.evaluation_participants
  ADD COLUMN IF NOT EXISTS orden_contrabalance text
    CHECK (orden_contrabalance IN ('O1','O2') OR orden_contrabalance IS NULL);

ALTER TABLE public.evaluation_participants ALTER COLUMN grupo DROP NOT NULL;

-- Nuevos estados del flujo intra-sujeto (se mantienen los viejos por compatibilidad).
ALTER TABLE public.evaluation_participants DROP CONSTRAINT IF EXISTS evaluation_participants_estado_check;
ALTER TABLE public.evaluation_participants ADD CONSTRAINT evaluation_participants_estado_check
  CHECK (estado IN ('registrado','tareas','sus','tam','completado','abandonado','intervencion','test'));

-- 2. Tareas cronometradas (4 por participante).
CREATE TABLE IF NOT EXISTS public.evaluation_tasks (
  id              bigserial PRIMARY KEY,
  participant_id  text NOT NULL REFERENCES public.evaluation_participants(participant_id) ON DELETE CASCADE,
  tarea_id        text NOT NULL CHECK (tarea_id IN ('T1','T2','T3','T4')),
  canal           text NOT NULL CHECK (canal IN ('pdf','campusbot')),
  tiempo_seg      numeric(7,2),   -- tiempo hasta entregar la respuesta
  respuesta       text,
  acierto         boolean,        -- corregido (auto/admin): 1/0
  corregido_por   text,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now(),
  UNIQUE (participant_id, tarea_id)
);
CREATE INDEX IF NOT EXISTS eval_tasks_participant_idx ON public.evaluation_tasks (participant_id);
CREATE INDEX IF NOT EXISTS eval_tasks_canal_idx ON public.evaluation_tasks (canal);

DROP TRIGGER IF EXISTS eval_tasks_updated_at ON public.evaluation_tasks;
CREATE TRIGGER eval_tasks_updated_at BEFORE UPDATE ON public.evaluation_tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. SUS (10 ítems por participante) — valores crudos + puntaje 0-100.
CREATE TABLE IF NOT EXISTS public.evaluation_sus (
  id              bigserial PRIMARY KEY,
  participant_id  text UNIQUE NOT NULL REFERENCES public.evaluation_participants(participant_id) ON DELETE CASCADE,
  s1 int, s2 int, s3 int, s4 int, s5 int, s6 int, s7 int, s8 int, s9 int, s10 int,
  puntaje         numeric(5,2),   -- 0-100
  created_at      timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS eval_sus_participant_idx ON public.evaluation_sus (participant_id);

-- 4. Resultados: preferencia directa (PR1-PR3) + SUS consolidado.
--    El TAM corto reutiliza columnas existentes: up1-up3, iuf1-iuf3, sg1-sg3.
ALTER TABLE public.evaluation_results ALTER COLUMN grupo DROP NOT NULL;
ALTER TABLE public.evaluation_results
  ADD COLUMN IF NOT EXISTS pref_rapidez   text CHECK (pref_rapidez   IN ('pdf','campusbot','igual') OR pref_rapidez   IS NULL),
  ADD COLUMN IF NOT EXISTS pref_seguridad text CHECK (pref_seguridad IN ('pdf','campusbot','igual') OR pref_seguridad IS NULL),
  ADD COLUMN IF NOT EXISTS pref_futuro    text CHECK (pref_futuro    IN ('pdf','campusbot','igual') OR pref_futuro    IS NULL),
  ADD COLUMN IF NOT EXISTS sus_score      numeric(5,2);

COMMIT;
