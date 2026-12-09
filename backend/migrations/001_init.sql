-- ==============================================================================
-- FocusTrack - Initial PostgreSQL Schema for Supabase
-- Run this script in Supabase Dashboard -> SQL Editor (or via psql).
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- Utility trigger function: auto-update `updated_at`
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. User Profiles (1:1 with Supabase auth.users)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    timezone TEXT NOT NULL DEFAULT 'Africa/Luanda',
    week_starts_on SMALLINT NOT NULL DEFAULT 1 CHECK (week_starts_on IN (0, 1)), -- 0 = Sunday, 1 = Monday
    pomodoro_focus_minutes SMALLINT NOT NULL DEFAULT 25 CHECK (pomodoro_focus_minutes BETWEEN 1 AND 180),
    pomodoro_short_break_minutes SMALLINT NOT NULL DEFAULT 5 CHECK (pomodoro_short_break_minutes BETWEEN 1 AND 60),
    pomodoro_long_break_minutes SMALLINT NOT NULL DEFAULT 15 CHECK (pomodoro_long_break_minutes BETWEEN 1 AND 90),
    pomodoro_cycles_before_long_break SMALLINT NOT NULL DEFAULT 4 CHECK (pomodoro_cycles_before_long_break BETWEEN 1 AND 12),
    sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_profiles_updated_at
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- Auto-create profile when a user signs up via Supabase Auth (Google OAuth)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.user_profiles (id, email, full_name)
    VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name')
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 2. Google Calendar Connections (Encrypted refresh token & dedicated calendar)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.google_calendar_connections (
    user_id UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    encrypted_refresh_token TEXT NOT NULL,
    calendar_id TEXT,
    calendar_name TEXT NOT NULL DEFAULT 'Estudos',
    sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    last_error TEXT,
    connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_google_calendar_connections_updated_at
    BEFORE UPDATE ON public.google_calendar_connections
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Study Tracks (Frentes de Estudo: Projetos da 42 & Matérias Contínuas)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_tracks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    track_type TEXT NOT NULL CHECK (track_type IN ('project', 'subject')),
    color TEXT NOT NULL DEFAULT '#3B82F6' CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    weekly_goal_minutes INTEGER NOT NULL DEFAULT 0 CHECK (weekly_goal_minutes >= 0),
    archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_study_tracks_user_archived
    ON public.study_tracks (user_id, archived);

CREATE TRIGGER trg_study_tracks_updated_at
    BEFORE UPDATE ON public.study_tracks
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Topics (Tópicos / Assuntos dentro de uma Frente)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    track_id UUID NOT NULL,
    title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    source_url TEXT,
    estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes > 0),
    difficulty TEXT NOT NULL DEFAULT 'unset' CHECK (difficulty IN ('unset', 'easy', 'medium', 'hard')),
    status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
    notes TEXT,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, user_id),
    FOREIGN KEY (track_id, user_id)
        REFERENCES public.study_tracks (id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_topics_user_track
    ON public.topics (user_id, track_id);

CREATE INDEX IF NOT EXISTS idx_topics_user_status
    ON public.topics (user_id, status);

CREATE INDEX IF NOT EXISTS idx_topics_user_difficulty
    ON public.topics (user_id, difficulty);

CREATE TRIGGER trg_topics_updated_at
    BEFORE UPDATE ON public.topics
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. Study Sessions (Sessões Agendadas - suporta cruzar a meia-noite em UTC)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    title TEXT,
    notes TEXT,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled')),
    sync_to_google_calendar BOOLEAN NOT NULL DEFAULT TRUE,
    google_event_id TEXT,
    google_sync_status TEXT NOT NULL DEFAULT 'pending' CHECK (google_sync_status IN ('disabled', 'pending', 'synced', 'error')),
    google_sync_error TEXT,
    google_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, user_id),
    CONSTRAINT chk_study_sessions_end_matches_duration
        CHECK (end_at = start_at + (duration_minutes * INTERVAL '1 minute'))
);

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_time
    ON public.study_sessions (user_id, start_at, end_at);

CREATE INDEX IF NOT EXISTS idx_study_sessions_user_sync
    ON public.study_sessions (user_id, google_sync_status);

CREATE TRIGGER trg_study_sessions_updated_at
    BEFORE UPDATE ON public.study_sessions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. Session Topics (Distribuição do tempo planejado entre 1..N tópicos)
--    Regra de negócio garantida no domínio/use case:
--    1 tópico = 100% da duração; 2+ tópicos = SUM(allocated_minutes) == duration_minutes
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.session_topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    session_id UUID NOT NULL,
    topic_id UUID NOT NULL,
    allocated_minutes INTEGER NOT NULL CHECK (allocated_minutes > 0),
    position SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (session_id, topic_id),
    FOREIGN KEY (session_id, user_id)
        REFERENCES public.study_sessions (id, user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (topic_id, user_id)
        REFERENCES public.topics (id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_session_topics_session
    ON public.session_topics (session_id, position);

CREATE INDEX IF NOT EXISTS idx_session_topics_topic
    ON public.session_topics (topic_id);

-- ------------------------------------------------------------------------------
-- 7. Pomodoro Logs (Tempo líquido focado + timer ativo resiliente a refresh)
--    session_id NULL = Sessão Rápida iniciada na hora sem agendamento prévio
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pomodoro_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    session_id UUID,
    topic_id UUID NOT NULL,
    planned_focus_minutes SMALLINT NOT NULL CHECK (planned_focus_minutes BETWEEN 1 AND 180),
    actual_focus_minutes INTEGER NOT NULL DEFAULT 0 CHECK (actual_focus_minutes >= 0),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    target_end_at TIMESTAMPTZ NOT NULL,
    paused_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    accumulated_pause_seconds INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_pause_seconds >= 0),
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused', 'completed', 'interrupted', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (session_id, user_id)
        REFERENCES public.study_sessions (id, user_id)
        ON DELETE SET NULL,
    FOREIGN KEY (topic_id, user_id)
        REFERENCES public.topics (id, user_id)
        ON DELETE CASCADE
);

-- At most 1 running or paused Pomodoro per user at any moment
CREATE UNIQUE INDEX IF NOT EXISTS idx_pomodoro_one_active_per_user
    ON public.pomodoro_logs (user_id)
    WHERE status IN ('running', 'paused');

CREATE INDEX IF NOT EXISTS idx_pomodoro_logs_user_started
    ON public.pomodoro_logs (user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_pomodoro_logs_user_topic_status
    ON public.pomodoro_logs (user_id, topic_id, status);

CREATE TRIGGER trg_pomodoro_logs_updated_at
    BEFORE UPDATE ON public.pomodoro_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- Row Level Security (Supabase best practice: protect PostgREST exposure)
-- Note: Direct backend Postgres connection as service/postgres role bypasses RLS
-- and enforces user_id scoping in application queries.
-- ------------------------------------------------------------------------------
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pomodoro_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own profile"
    ON public.user_profiles
    FOR ALL
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- `google_calendar_connections` intentionally has NO client RLS policy so
-- encrypted refresh tokens are never exposed via Supabase PostgREST/Data API.
-- Only the Python backend (connecting via DATABASE_URL) reads/writes it.

CREATE POLICY "Users can manage own study tracks"
    ON public.study_tracks
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage own topics"
    ON public.topics
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage own study sessions"
    ON public.study_sessions
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage own session topics"
    ON public.session_topics
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage own pomodoro logs"
    ON public.pomodoro_logs
    FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
