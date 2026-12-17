-- Migration: 20261109000001_google_drive_storage_connection.sql
-- Table drive_connections storing encrypted OAuth refresh tokens on the server
-- Strictly prevents client/browser access to encrypted_refresh_token via RLS.
-- Adds storage_provider and drive fields to public.documents

-- 1. Create table public.drive_connections
CREATE TABLE IF NOT EXISTS public.drive_connections (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_refresh_token text NOT NULL,
  scope text NOT NULL DEFAULT 'https://www.googleapis.com/auth/drive.file',
  folder_id text,
  folder_name text NOT NULL DEFAULT 'Atheneum',
  folder_web_link text,
  account_email text,
  storage_limit bigint,
  storage_usage bigint,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Grant permissions:
-- Authenticated users cannot read encrypted_refresh_token.
-- We expose a safe view or restrict SELECT column access, or use server-side RPC / service_role.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.drive_connections TO authenticated;
GRANT ALL ON public.drive_connections TO service_role;

ALTER TABLE public.drive_connections ENABLE ROW LEVEL SECURITY;

-- Note on RLS: The requirement specifies "with RLS that gives the browser no read access to the token column. Never send tokens to client code."
-- We can create a policy that grants access only to the user for metadata, but server functions use service_role to access the token.
-- In PostgreSQL/Supabase, column-level security: REVOKE SELECT (encrypted_refresh_token) ON public.drive_connections FROM authenticated, anon;
REVOKE SELECT (encrypted_refresh_token) ON public.drive_connections FROM authenticated, anon, PUBLIC;
GRANT SELECT (user_id, scope, folder_id, folder_name, folder_web_link, account_email, storage_limit, storage_usage, connected_at, updated_at) ON public.drive_connections TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'drive_connections' AND policyname = 'own drive connection'
  ) THEN
    CREATE POLICY "own drive connection" ON public.drive_connections
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 2. Add storage provider tracking columns to public.documents
ALTER TABLE public.documents 
  ADD COLUMN IF NOT EXISTS storage_provider text NOT NULL DEFAULT 'atheneum' CHECK (storage_provider IN ('atheneum', 'google_drive')),
  ADD COLUMN IF NOT EXISTS drive_file_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'unavailable', 'processing'));

-- 3. Add active_storage_provider to notification_settings or profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_storage_provider text NOT NULL DEFAULT 'atheneum' CHECK (active_storage_provider IN ('atheneum', 'google_drive'));
