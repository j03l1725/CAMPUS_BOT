-- ============================================================
-- CampusBot-UTI — Schema PostgreSQL self-hosted (reemplaza Supabase)
-- Postgres + pgvector. SIN RLS / roles de Supabase: el acceso lo controla
-- la app (service-role implícito) y el login admin usa la tabla admin_users.
-- Se ejecuta automáticamente al inicializar el contenedor de la base.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ------------------------------------------------------------
-- Trigger genérico de updated_at
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- 1. RAG — documentos + embeddings (pgvector)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.campus_docs (
  id         bigserial PRIMARY KEY,
  contenido  text NOT NULL,
  metadata   jsonb,
  embedding  vector(1024)
);

CREATE INDEX IF NOT EXISTS campus_docs_embedding_idx
  ON public.campus_docs USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE OR REPLACE FUNCTION public.match_campus_docs (
  query_embedding vector(1024),
  match_threshold float,
  match_count     int
)
RETURNS TABLE (id bigint, contenido text, metadata jsonb, similarity float)
LANGUAGE sql STABLE AS $$
  SELECT campus_docs.id,
         campus_docs.contenido,
         campus_docs.metadata,
         1 - (campus_docs.embedding <=> query_embedding) AS similarity
  FROM campus_docs
  WHERE 1 - (campus_docs.embedding <=> query_embedding) > match_threshold
  ORDER BY campus_docs.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- ============================================================
-- 2. Panel admin — sesiones de chat (prospectos / lead scoring)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id               bigserial PRIMARY KEY,
  session_id       text UNIQUE NOT NULL,
  nombre           text,
  email            text,
  telefono         text,
  carrera_interes  text,
  universidad_origen text,
  score            int DEFAULT 0,
  score_breakdown  jsonb DEFAULT '{}'::jsonb,
  lead_temperature text DEFAULT 'info' CHECK (lead_temperature IN ('hot','warm','cold','info')),
  messages         jsonb DEFAULT '[]'::jsonb,
  message_count    int DEFAULT 0,
  intents_detected jsonb DEFAULT '[]'::jsonb,
  platform         text DEFAULT 'web',
  contact_status   text DEFAULT 'new' CHECK (contact_status IN ('new','contacted','in_process','converted','lost')),
  admin_notes      text,
  contacted_by     text,
  contacted_at     timestamptz,
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_sessions_score_idx ON public.chat_sessions (score DESC);
CREATE INDEX IF NOT EXISTS chat_sessions_temperature_idx ON public.chat_sessions (lead_temperature);
CREATE INDEX IF NOT EXISTS chat_sessions_status_idx ON public.chat_sessions (contact_status);
CREATE INDEX IF NOT EXISTS chat_sessions_created_idx ON public.chat_sessions (created_at DESC);

DROP TRIGGER IF EXISTS chat_sessions_updated_at ON public.chat_sessions;
CREATE TRIGGER chat_sessions_updated_at BEFORE UPDATE ON public.chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.get_admin_stats()
RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object(
    'total_sessions', (SELECT count(*) FROM chat_sessions),
    'hot_leads',      (SELECT count(*) FROM chat_sessions WHERE lead_temperature = 'hot'),
    'warm_leads',     (SELECT count(*) FROM chat_sessions WHERE lead_temperature = 'warm'),
    'cold_leads',     (SELECT count(*) FROM chat_sessions WHERE lead_temperature = 'cold'),
    'info_only',      (SELECT count(*) FROM chat_sessions WHERE lead_temperature = 'info'),
    'new_count',      (SELECT count(*) FROM chat_sessions WHERE contact_status = 'new'),
    'contacted_count',(SELECT count(*) FROM chat_sessions WHERE contact_status = 'contacted'),
    'converted_count',(SELECT count(*) FROM chat_sessions WHERE contact_status = 'converted'),
    'avg_score',      (SELECT coalesce(round(avg(score)), 0) FROM chat_sessions),
    'today_sessions', (SELECT count(*) FROM chat_sessions WHERE created_at >= current_date),
    'week_sessions',  (SELECT count(*) FROM chat_sessions WHERE created_at >= current_date - interval '7 days'),
    'with_contact_data', (SELECT count(*) FROM chat_sessions WHERE (email IS NOT NULL OR telefono IS NOT NULL))
  );
$$;

-- ============================================================
-- 3. Leads del formulario (web)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.user_leads (
  id                 bigserial PRIMARY KEY,
  session_id         text UNIQUE NOT NULL,
  platform           text DEFAULT 'web',
  nombre             text,
  email              text,
  telefono           text,
  carrera_interes    text,
  universidad_origen text,
  accepted_privacy   boolean DEFAULT false,
  created_at         timestamptz DEFAULT now(),
  updated_at         timestamptz DEFAULT now()
);

DROP TRIGGER IF EXISTS user_leads_updated_at ON public.user_leads;
CREATE TRIGGER user_leads_updated_at BEFORE UPDATE ON public.user_leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 4. Conversaciones de Telegram
-- ============================================================
CREATE TABLE IF NOT EXISTS public.telegram_conversations (
  id            bigserial PRIMARY KEY,
  chat_id       bigint UNIQUE NOT NULL,
  messages      jsonb DEFAULT '[]'::jsonb,
  message_count int DEFAULT 0,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

DROP TRIGGER IF EXISTS telegram_conv_updated_at ON public.telegram_conversations;
CREATE TRIGGER telegram_conv_updated_at BEFORE UPDATE ON public.telegram_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 5. Evaluación — participantes (Grupos A / B)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.evaluation_participants (
  id                      bigserial PRIMARY KEY,
  participant_id          text UNIQUE NOT NULL,
  grupo                   text NOT NULL CHECK (grupo IN ('A','B')),
  nombres                 text NOT NULL,
  cedula                  text NOT NULL UNIQUE,
  correo                  text NOT NULL,
  edad                    int CHECK (edad BETWEEN 16 AND 80),
  carrera_actual          text NOT NULL,
  semestre                int CHECK (semestre BETWEEN 1 AND 12),
  universidad_origen      text DEFAULT 'UTI',
  ha_homologado_antes     boolean NOT NULL,
  consentimiento_firmado  boolean NOT NULL DEFAULT false,
  autoriza_logs           boolean NOT NULL DEFAULT false,
  canal_b                 text CHECK (canal_b IN ('web','telegram','avatar') OR canal_b IS NULL),
  chatbot_session_id      text,
  estado                  text NOT NULL DEFAULT 'registrado'
      CHECK (estado IN ('registrado','intervencion','test','tam','completado','abandonado')),
  registrado_at           timestamptz DEFAULT now(),
  intervencion_inicio_at  timestamptz,
  intervencion_fin_at     timestamptz,
  test_inicio_at          timestamptz,
  test_fin_at             timestamptz,
  tam_fin_at              timestamptz,
  created_at              timestamptz DEFAULT now(),
  updated_at              timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS participants_grupo_idx ON public.evaluation_participants (grupo);
CREATE INDEX IF NOT EXISTS participants_estado_idx ON public.evaluation_participants (estado);
CREATE INDEX IF NOT EXISTS participants_carrera_idx ON public.evaluation_participants (carrera_actual);

DROP TRIGGER IF EXISTS participants_updated_at ON public.evaluation_participants;
CREATE TRIGGER participants_updated_at BEFORE UPDATE ON public.evaluation_participants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 6. Evaluación — respuestas al test TC-H (20 items por participante)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.evaluation_test_responses (
  id                    bigserial PRIMARY KEY,
  participant_id        text NOT NULL REFERENCES public.evaluation_participants(participant_id) ON DELETE CASCADE,
  item_number           int NOT NULL CHECK (item_number BETWEEN 1 AND 20),
  dimension             text NOT NULL CHECK (dimension IN ('D1','D2','D3','D4','D5')),
  tipo                  text NOT NULL CHECK (tipo IN ('MC','VF','SITUACIONAL','ORDENAMIENTO')),
  respuesta             text,
  respuesta_parts       jsonb,
  puntaje               numeric(3,1),
  corregido_auto        boolean DEFAULT false,
  corregido_por_1       text,
  puntaje_eval_1        numeric(3,1),
  corregido_por_2       text,
  puntaje_eval_2        numeric(3,1),
  comentario_correccion text,
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now(),
  UNIQUE (participant_id, item_number)
);

CREATE INDEX IF NOT EXISTS test_resp_participant_idx ON public.evaluation_test_responses (participant_id);

DROP TRIGGER IF EXISTS test_resp_updated_at ON public.evaluation_test_responses;
CREATE TRIGGER test_resp_updated_at BEFORE UPDATE ON public.evaluation_test_responses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 7. Evaluación — resultados consolidados + TAM
-- ============================================================
CREATE TABLE IF NOT EXISTS public.evaluation_results (
  id              bigserial PRIMARY KEY,
  participant_id  text UNIQUE NOT NULL REFERENCES public.evaluation_participants(participant_id) ON DELETE CASCADE,
  grupo           text NOT NULL CHECK (grupo IN ('A','B')),
  test_score      numeric(5,2),
  test_precision  numeric(5,2),
  time_minutes    numeric(5,2),
  num_consultas   int,
  tarea_completada boolean,
  up1 numeric(3,1), up2 numeric(3,1), up3 numeric(3,1),
  up4 numeric(3,1), up5 numeric(3,1), up6 numeric(3,1),
  fup1 numeric(3,1), fup2 numeric(3,1), fup3 numeric(3,1),
  fup4 numeric(3,1), fup5 numeric(3,1),
  iuf1 numeric(3,1), iuf2 numeric(3,1), iuf3 numeric(3,1),
  sg1 numeric(3,1), sg2 numeric(3,1), sg3 numeric(3,1),
  open_response   text,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS eval_grupo_idx ON public.evaluation_results (grupo);

DROP TRIGGER IF EXISTS eval_results_updated_at ON public.evaluation_results;
CREATE TRIGGER eval_results_updated_at BEFORE UPDATE ON public.evaluation_results
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- 8. Evaluación — notas del facilitador
-- ============================================================
CREATE TABLE IF NOT EXISTS public.evaluation_facilitator_notes (
  id                bigserial PRIMARY KEY,
  participant_id    text NOT NULL REFERENCES public.evaluation_participants(participant_id) ON DELETE CASCADE,
  facilitador       text NOT NULL,
  incidente_tecnico text,
  nivel_frustracion int CHECK (nivel_frustracion BETWEEN 1 AND 5),
  notas_cualitativas text,
  created_at        timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS facilitator_notes_participant_idx ON public.evaluation_facilitator_notes (participant_id);

-- ============================================================
-- 9. Usuarios admin (login del panel /homologacion-registros)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.admin_users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz DEFAULT now()
);
