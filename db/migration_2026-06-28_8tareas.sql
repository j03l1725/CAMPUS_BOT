-- Migración 2026-06-28: la evaluación pasa de 4 a 8 tareas (T1..T8).
-- Amplía el CHECK de evaluation_tasks.tarea_id. Idempotente.
BEGIN;

ALTER TABLE public.evaluation_tasks
  DROP CONSTRAINT IF EXISTS evaluation_tasks_tarea_id_check;

ALTER TABLE public.evaluation_tasks
  ADD CONSTRAINT evaluation_tasks_tarea_id_check
  CHECK (tarea_id IN ('T1','T2','T3','T4','T5','T6','T7','T8'));

COMMIT;
