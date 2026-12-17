-- 1. Create table public.ai_usage for AI assistant rate limiting (20 questions per day per user)
CREATE TABLE IF NOT EXISTS public.ai_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT CURRENT_DATE,
  count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_usage TO authenticated;
GRANT ALL ON public.ai_usage TO service_role;

ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_usage' AND policyname = 'own ai_usage'
  ) THEN
    CREATE POLICY "own ai_usage" ON public.ai_usage
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 2. Create table public.playlist_cache to cache YouTube playlist payloads for 6 hours
CREATE TABLE IF NOT EXISTS public.playlist_cache (
  playlist_id text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.playlist_cache TO authenticated;
GRANT ALL ON public.playlist_cache TO service_role;

ALTER TABLE public.playlist_cache ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'playlist_cache' AND policyname = 'authenticated read playlist_cache'
  ) THEN
    CREATE POLICY "authenticated read playlist_cache" ON public.playlist_cache
      FOR SELECT TO authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'playlist_cache' AND policyname = 'authenticated insert playlist_cache'
  ) THEN
    CREATE POLICY "authenticated insert playlist_cache" ON public.playlist_cache
      FOR INSERT TO authenticated
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'playlist_cache' AND policyname = 'authenticated update playlist_cache'
  ) THEN
    CREATE POLICY "authenticated update playlist_cache" ON public.playlist_cache
      FOR UPDATE TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 3. Create table public.playlist_usage for playlist rate limiting (30 requests per hour per user)
CREATE TABLE IF NOT EXISTS public.playlist_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  window_hour timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, window_hour)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.playlist_usage TO authenticated;
GRANT ALL ON public.playlist_usage TO service_role;

ALTER TABLE public.playlist_usage ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'playlist_usage' AND policyname = 'own playlist_usage'
  ) THEN
    CREATE POLICY "own playlist_usage" ON public.playlist_usage
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 4. Create private "documents" storage bucket (idempotent, 25MB limit, allowed types)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
    'text/plain',
    'text/markdown'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 26214400,
  allowed_mime_types = EXCLUDED.allowed_mime_types;
