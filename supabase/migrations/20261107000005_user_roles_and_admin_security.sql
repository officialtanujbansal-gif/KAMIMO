-- Migration: User Roles and Admin Security
-- Stores user roles in a separate table (NEVER client-editable) with RLS and security definer functions.

CREATE TABLE IF NOT EXISTS public.user_roles (
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('admin', 'scholar', 'instructor')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    PRIMARY KEY (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Helper function to check role securely
CREATE OR REPLACE FUNCTION public.has_role(check_user_id UUID, required_role TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF check_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    RETURN EXISTS (
        SELECT 1 FROM public.user_roles
        WHERE user_id = check_user_id AND role = required_role
    );
END;
$$;

-- Helper function to check if current caller is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT public.has_role(auth.uid(), 'admin');
$$;

-- Read policy: users can view their own roles, admins can view all
CREATE POLICY "Users can read own roles"
ON public.user_roles
FOR SELECT
USING (
    auth.uid() = user_id
    OR public.has_role(auth.uid(), 'admin')
);

-- Write policies: only admins can insert/update/delete roles
CREATE POLICY "Admins can manage user roles"
ON public.user_roles
FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Trigger function to assign default role upon user creation
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    designated_role TEXT := 'scholar';
BEGIN
    IF NEW.email IN ('official.tanujbansal@gmail.com', 'tanujbansal2008@gmail.com') THEN
        designated_role := 'admin';
    END IF;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, designated_role)
    ON CONFLICT (user_id, role) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_assign_role ON auth.users;
CREATE TRIGGER on_auth_user_created_assign_role
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user_role();

-- Backfill existing users
INSERT INTO public.user_roles (user_id, role)
SELECT id, 
       CASE 
           WHEN email IN ('official.tanujbansal@gmail.com', 'tanujbansal2008@gmail.com') THEN 'admin'
           ELSE 'scholar'
       END
FROM auth.users
ON CONFLICT (user_id, role) DO NOTHING;

-- Extend profiles table with avatar_url and bio if not already present
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- Grant admin read access on ai_usage and email_log
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'email_log' AND policyname = 'Admins can view all email logs'
  ) THEN
    CREATE POLICY "Admins can view all email logs" ON public.email_log
      FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'ai_usage' AND policyname = 'Admins can view all ai usage'
  ) THEN
    CREATE POLICY "Admins can view all ai usage" ON public.ai_usage
      FOR SELECT TO authenticated
      USING (public.has_role(auth.uid(), 'admin'));
  END IF;
END $$;


