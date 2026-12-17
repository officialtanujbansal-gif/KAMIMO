-- Migration: 20261109000002_owner_admin_panel.sql
-- Enforces:
-- 1. user_roles (user_id, role) with role values 'owner' | 'user'.
-- 2. Unique partial index: exactly one owner can exist.
-- 3. Security definer function has_role(uid, 'owner') and is_owner(uid).
-- 4. Immutable admin_audit_log table (who, what, target, metadata, time).
-- 5. RLS policies allowing owner to query all overview stats, users, content, shares, logs.

-- Clean up any obsolete check constraint if present and enforce 'owner' | 'user'
ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_check CHECK (role IN ('owner', 'user'));

-- Ensure unique partial index so that AT MOST ONE row has role = 'owner'
DROP INDEX IF EXISTS idx_single_owner;
CREATE UNIQUE INDEX idx_single_owner ON public.user_roles (role) WHERE (role = 'owner');

-- Ensure admin_audit_log table exists and is immutable (no update or delete)
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON public.admin_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_actor ON public.admin_audit_log(actor_id);

GRANT SELECT, INSERT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Helper security definer function has_role
CREATE OR REPLACE FUNCTION public.has_role(check_user_id uuid, required_role text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF check_user_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = check_user_id AND role = required_role
  );
END;
$$;

-- Helper security definer function is_owner
CREATE OR REPLACE FUNCTION public.is_owner(check_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF check_user_id IS NULL THEN
    RETURN false;
  END IF;

  RETURN public.has_role(check_user_id, 'owner');
END;
$$;

-- Immutable audit log policies: only owner can read; insert is permitted for audit functions
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_audit_log' AND policyname = 'owner can view audit log'
  ) THEN
    CREATE POLICY "owner can view audit log" ON public.admin_audit_log
      FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'owner'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_audit_log' AND policyname = 'authenticated can insert audit log'
  ) THEN
    CREATE POLICY "authenticated can insert audit log" ON public.admin_audit_log
      FOR INSERT TO authenticated
      WITH CHECK (public.has_role(auth.uid(), 'owner'));
  END IF;
END $$;

-- Update user_roles RLS policies
DROP POLICY IF EXISTS "Users can read own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage user roles" ON public.user_roles;

CREATE POLICY "Users can read own roles" ON public.user_roles
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'owner'));

CREATE POLICY "Owner can manage user roles" ON public.user_roles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

-- System settings table for global limits, maintenance banner, allowed file types
CREATE TABLE IF NOT EXISTS public.admin_system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

GRANT SELECT ON public.admin_system_settings TO authenticated, anon;
GRANT ALL ON public.admin_system_settings TO service_role;

ALTER TABLE public.admin_system_settings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_system_settings' AND policyname = 'anyone can read system settings'
  ) THEN
    CREATE POLICY "anyone can read system settings" ON public.admin_system_settings
      FOR SELECT USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admin_system_settings' AND policyname = 'owner can update system settings'
  ) THEN
    CREATE POLICY "owner can update system settings" ON public.admin_system_settings
      FOR ALL TO authenticated
      USING (public.has_role(auth.uid(), 'owner'))
      WITH CHECK (public.has_role(auth.uid(), 'owner'));
  END IF;
END $$;

-- Insert initial default system settings
INSERT INTO public.admin_system_settings (key, value)
VALUES
  ('ai_daily_limit', '{"free": 10, "pro": 100, "team": 500}'::jsonb),
  ('maintenance_banner', '{"enabled": false, "message": "Atheneum is undergoing brief scheduled maintenance. All study materials and notes are safe."}'::jsonb),
  ('allowed_uploads', '{"maxSizeBytes": 26214400, "allowedExtensions": ["pdf", "docx", "doc", "pptx", "ppt", "xlsx", "xls", "csv", "tsv", "txt", "md", "png", "jpg", "jpeg", "webp"]}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Account suspension flag on profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspended_reason text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS suspended_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'team'));
