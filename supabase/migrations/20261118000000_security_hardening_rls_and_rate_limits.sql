-- Migration: 20261118000000_security_hardening_rls_and_rate_limits.sql
-- Comprehensive Security Hardening:
-- 1. Fix 'admin' vs 'owner' role mismatch across RLS policies
-- 2. Harden admin_audit_log immutability (service_role insert only; owner select only)
-- 3. Tighten column-level security on drive_connections & spotify_connections (no client read/write of tokens)
-- 4. Fix focus_playlists anonymous leak & playlist_cache open write policy
-- 5. Create error_logs table with strict RLS (only owner reads/manages)
-- 6. Fix shares RLS privilege escalation, unverified email matching, & opaque share_token_hash
-- 7. Harden shares_activity INSERT check
-- 8. Fix storage.objects SQL LIKE wildcard vulnerability
-- 9. Add persistent rate_limits table + check_rate_limit + atomic reserve_ai_quota RPCs

-- ============================================================================
-- 1. FIX ADMIN -> OWNER ROLE MISMATCH IN RLS POLICIES
-- ============================================================================

DROP POLICY IF EXISTS "Admins can view all email logs" ON public.email_log;
CREATE POLICY "Owner can view all email logs" ON public.email_log
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "Admins can view all ai usage" ON public.ai_usage;
CREATE POLICY "Owner can view all ai usage" ON public.ai_usage
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'owner'));

DROP POLICY IF EXISTS "Admins can manage system feature flags" ON public.system_feature_flags;
CREATE POLICY "Owner can manage system feature flags" ON public.system_feature_flags
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT public.has_role(auth.uid(), 'owner');
$$;

-- ============================================================================
-- 2. IMMUTABLE ADMIN AUDIT LOG (NO CLIENT INSERT/UPDATE/DELETE)
-- ============================================================================

DROP POLICY IF EXISTS "authenticated can insert audit log" ON public.admin_audit_log;
REVOKE INSERT, UPDATE, DELETE ON public.admin_audit_log FROM authenticated, anon, PUBLIC;
GRANT SELECT ON public.admin_audit_log TO authenticated;
GRANT ALL ON public.admin_audit_log TO service_role;

-- Prevent accidental client mutations of user_roles as well (server service_role manages roles)
DROP POLICY IF EXISTS "Owner can manage user roles" ON public.user_roles;
REVOKE INSERT, UPDATE, DELETE ON public.user_roles FROM authenticated, anon, PUBLIC;
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

-- ============================================================================
-- 3. DRIVE_CONNECTIONS & SPOTIFY_CONNECTIONS TOKEN COLUMN ISOLATION
-- ============================================================================

-- Drive connections: browser cannot read, insert, or update encrypted_refresh_token
REVOKE SELECT, INSERT, UPDATE ON public.drive_connections FROM authenticated, anon, PUBLIC;
GRANT SELECT (user_id, scope, folder_id, folder_name, folder_web_link, account_email, storage_limit, storage_usage, connected_at, updated_at)
  ON public.drive_connections TO authenticated;
GRANT DELETE ON public.drive_connections TO authenticated;
GRANT ALL ON public.drive_connections TO service_role;

DROP POLICY IF EXISTS "own drive connection" ON public.drive_connections;
CREATE POLICY "own drive connection select" ON public.drive_connections
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "own drive connection delete" ON public.drive_connections
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Spotify connections: browser cannot read, insert, or update encrypted tokens
REVOKE SELECT, INSERT, UPDATE ON public.spotify_connections FROM authenticated, anon, PUBLIC;
GRANT SELECT (user_id, spotify_user_id, display_name, product, connected_at, updated_at)
  ON public.spotify_connections TO authenticated;
GRANT DELETE ON public.spotify_connections TO authenticated;
GRANT ALL ON public.spotify_connections TO service_role;

DROP POLICY IF EXISTS "Users can view their own spotify connection metadata" ON public.spotify_connections;
CREATE POLICY "Users can view own spotify connection metadata"
  ON public.spotify_connections
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete own spotify connection"
  ON public.spotify_connections
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id);

-- ============================================================================
-- 4. FOCUS_PLAYLISTS & PLAYLIST_CACHE HARDENING
-- ============================================================================

DROP POLICY IF EXISTS "Users can manage their own focus playlists" ON public.focus_playlists;
CREATE POLICY "Users manage strictly their own focus playlists"
  ON public.focus_playlists
  FOR ALL TO authenticated
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "authenticated insert playlist_cache" ON public.playlist_cache;
DROP POLICY IF EXISTS "authenticated update playlist_cache" ON public.playlist_cache;
REVOKE INSERT, UPDATE, DELETE ON public.playlist_cache FROM authenticated, anon, PUBLIC;
GRANT SELECT ON public.playlist_cache TO authenticated;
GRANT ALL ON public.playlist_cache TO service_role;

-- ============================================================================
-- 5. ERROR LOGS TABLE & STRICT RLS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.error_logs (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  error_message text NOT NULL,
  error_code text,
  severity text NOT NULL DEFAULT 'error' CHECK (severity IN ('critical', 'error', 'warning', 'info')),
  component_or_url text,
  status text NOT NULL DEFAULT 'unresolved' CHECK (status IN ('unresolved', 'investigating', 'resolved')),
  timestamp timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_error_logs_timestamp ON public.error_logs(timestamp DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.error_logs TO authenticated;
GRANT ALL ON public.error_logs TO service_role;

ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated insert own error logs" ON public.error_logs;
CREATE POLICY "authenticated insert own error logs" ON public.error_logs
  FOR INSERT TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = auth.uid());

DROP POLICY IF EXISTS "owner manage error logs" ON public.error_logs;
CREATE POLICY "owner manage error logs" ON public.error_logs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'owner'))
  WITH CHECK (public.has_role(auth.uid(), 'owner'));

-- ============================================================================
-- 6. HARDEN SHARES, CAN_ACCESS & CRYPTOGRAPHIC SHARE LINKS
-- ============================================================================

ALTER TABLE public.shares
  ADD COLUMN IF NOT EXISTS share_token_hash text UNIQUE,
  ADD COLUMN IF NOT EXISTS token_prefix text;

CREATE INDEX IF NOT EXISTS shares_token_hash_idx ON public.shares(share_token_hash) WHERE share_token_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION public.can_access(
  p_user_id uuid,
  p_resource_type text,
  p_resource_id uuid,
  p_action text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_is_owner boolean := false;
  v_user_email text;
  v_email_verified boolean := false;
  v_has_blocked boolean := false;
  v_allowed boolean := false;
  v_subject_id uuid;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Check direct resource ownership
  IF p_resource_type = 'subject' THEN
    SELECT EXISTS (SELECT 1 FROM public.subjects WHERE id = p_resource_id AND user_id = p_user_id) INTO v_is_owner;
    IF v_is_owner THEN RETURN true; END IF;
  ELSIF p_resource_type = 'document' THEN
    SELECT EXISTS (SELECT 1 FROM public.documents WHERE id = p_resource_id AND user_id = p_user_id) INTO v_is_owner;
    IF v_is_owner THEN RETURN true; END IF;

    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND user_id = p_user_id) INTO v_is_owner;
      IF v_is_owner THEN RETURN true; END IF;
    END IF;
  ELSIF p_resource_type = 'material' THEN
    SELECT EXISTS (SELECT 1 FROM public.materials WHERE id = p_resource_id AND user_id = p_user_id) INTO v_is_owner;
    IF v_is_owner THEN RETURN true; END IF;

    SELECT subject_id INTO v_subject_id FROM public.materials WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND user_id = p_user_id) INTO v_is_owner;
      IF v_is_owner THEN RETURN true; END IF;
    END IF;
  END IF;

  -- Only match grantee_email when email is verified in auth.users
  SELECT email, (email_confirmed_at IS NOT NULL)
    INTO v_user_email, v_email_verified
  FROM auth.users WHERE id = p_user_id;

  -- 2. DENY WINS CHECK:
  -- Any active non-revoked block record immediately denies access
  IF p_resource_type = 'subject' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'subject'
        AND resource_id = p_resource_id
        AND is_blocked = true
        AND revoked_at IS NULL
        AND (
          grantee_id = p_user_id
          OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
        )
    ) INTO v_has_blocked;
    IF v_has_blocked THEN RETURN false; END IF;

  ELSIF p_resource_type = 'document' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'document'
        AND resource_id = p_resource_id
        AND is_blocked = true
        AND revoked_at IS NULL
        AND (
          grantee_id = p_user_id
          OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
        )
    ) INTO v_has_blocked;
    IF v_has_blocked THEN RETURN false; END IF;

    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.shares
        WHERE resource_type = 'subject'
          AND resource_id = v_subject_id
          AND is_blocked = true
          AND revoked_at IS NULL
          AND (
            grantee_id = p_user_id
            OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
          )
      ) INTO v_has_blocked;
      IF v_has_blocked THEN RETURN false; END IF;
    END IF;

  ELSIF p_resource_type = 'material' THEN
    SELECT subject_id INTO v_subject_id FROM public.materials WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.shares
        WHERE resource_type = 'subject'
          AND resource_id = v_subject_id
          AND is_blocked = true
          AND revoked_at IS NULL
          AND (
            grantee_id = p_user_id
            OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
          )
      ) INTO v_has_blocked;
      IF v_has_blocked THEN RETURN false; END IF;
    END IF;
  END IF;

  -- 3. PERMISSION CHECK:
  IF p_resource_type = 'subject' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'subject'
        AND resource_id = p_resource_id
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
        AND (
          grantee_id = p_user_id
          OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
        )
        AND is_blocked = false
        AND (
          (p_action = 'view' AND (can_view = true OR role IN ('viewer', 'commenter', 'editor'))) OR
          (p_action = 'comment' AND (can_comment = true OR role IN ('commenter', 'editor'))) OR
          (p_action = 'edit' AND (can_edit = true OR role = 'editor')) OR
          (p_action = 'reshare' AND can_reshare = true) OR
          (p_action = 'download' AND (can_download = true OR role = 'editor'))
        )
    ) INTO v_allowed;
    RETURN v_allowed;

  ELSIF p_resource_type = 'document' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'document'
        AND resource_id = p_resource_id
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
        AND (
          grantee_id = p_user_id
          OR (v_email_verified AND v_user_email IS NOT NULL AND grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email))
        )
        AND is_blocked = false
        AND (
          (p_action = 'view' AND (can_view = true OR role IN ('viewer', 'commenter', 'editor'))) OR
          (p_action = 'comment' AND (can_comment = true OR role IN ('commenter', 'editor'))) OR
          (p_action = 'edit' AND (can_edit = true OR role = 'editor')) OR
          (p_action = 'reshare' AND can_reshare = true) OR
          (p_action = 'download' AND (can_download = true OR role = 'editor'))
        )
    ) INTO v_allowed;
    IF v_allowed THEN RETURN true; END IF;

    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT public.can_access(p_user_id, 'subject', v_subject_id, p_action) INTO v_allowed;
      RETURN v_allowed;
    END IF;

    RETURN false;

  ELSIF p_resource_type = 'material' THEN
    SELECT subject_id INTO v_subject_id FROM public.materials WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT public.can_access(p_user_id, 'subject', v_subject_id, p_action) INTO v_allowed;
      RETURN v_allowed;
    END IF;

    RETURN false;
  END IF;

  RETURN false;
END;
$$;

-- Claim pending shares ONLY when user email is confirmed/verified
CREATE OR REPLACE FUNCTION public.claim_pending_shares()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.email_confirmed_at IS NOT NULL THEN
    UPDATE public.shares
    SET grantee_id = NEW.id
    WHERE grantee_id IS NULL
      AND lower(grantee_email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;

-- Fix overly permissive shares RLS policies:
-- Only owner_id manages rows (resharing grantees cannot update/delete owner rows or unblock themselves).
DROP POLICY IF EXISTS "owners manage shares" ON public.shares;
CREATE POLICY "owners manage shares" ON public.shares
  FOR ALL TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "grantees view shares" ON public.shares;
CREATE POLICY "grantees view shares" ON public.shares
  FOR SELECT TO authenticated
  USING (
    revoked_at IS NULL
    AND is_blocked = false
    AND (expires_at IS NULL OR expires_at > now())
    AND (
      grantee_id = auth.uid()
      OR (
        grantee_email IS NOT NULL
        AND lower(grantee_email) = lower(auth.jwt()->>'email')
        AND COALESCE((auth.jwt()->>'email_verified')::boolean, false) = true
      )
    )
  );

-- Fix shares_activity INSERT policy (must be both actor AND permitted viewer)
DROP POLICY IF EXISTS "insert activity" ON public.shares_activity;
CREATE POLICY "insert activity" ON public.shares_activity
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_id = auth.uid()
    AND public.can_access(auth.uid(), resource_type, resource_id, 'view') = true
  );

-- ============================================================================
-- 7. FIX STORAGE BUCKET RLS SQL WILDCARD BUG
-- ============================================================================

DROP POLICY IF EXISTS "shared document files select" ON storage.objects;
CREATE POLICY "shared document files select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents' AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.documents d
        WHERE (
          d.storage_path = name
          OR d.storage_path = 'storage:' || name
          OR d.storage_path = 'documents/' || name
        )
        AND public.can_access(auth.uid(), 'document', d.id, 'download') = true
      )
    )
  );

DROP POLICY IF EXISTS "own document files insert" ON storage.objects;
CREATE POLICY "own document files insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "own document files delete" ON storage.objects;
CREATE POLICY "own document files delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'documents'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- ============================================================================
-- 8. PERSISTENT RATE LIMITING & ATOMIC AI QUOTA RESERVATION
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rate_limits (
  rate_key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 1,
  window_start timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limits FROM authenticated, anon, PUBLIC;
GRANT ALL ON public.rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
) RETURNS TABLE(allowed boolean, current_count integer, retry_after_seconds integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_row public.rate_limits%ROWTYPE;
  v_elapsed numeric;
BEGIN
  INSERT INTO public.rate_limits (rate_key, count, window_start)
  VALUES (p_key, 1, v_now)
  ON CONFLICT (rate_key) DO NOTHING;

  SELECT * INTO v_row FROM public.rate_limits WHERE rate_key = p_key FOR UPDATE;
  v_elapsed := EXTRACT(EPOCH FROM (v_now - v_row.window_start));

  IF v_elapsed >= p_window_seconds THEN
    UPDATE public.rate_limits
    SET count = 1, window_start = v_now
    WHERE rate_key = p_key;
    RETURN QUERY SELECT true, 1, 0;
  ELSIF v_row.count >= p_limit THEN
    RETURN QUERY SELECT false, v_row.count, GREATEST(1, CEIL(p_window_seconds - v_elapsed)::integer);
  ELSE
    UPDATE public.rate_limits
    SET count = v_row.count + 1
    WHERE rate_key = p_key;
    RETURN QUERY SELECT true, v_row.count + 1, 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, integer, integer) FROM authenticated, anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;

-- Atomic AI quota reservation prevents concurrent TOCTOU race conditions
CREATE OR REPLACE FUNCTION public.reserve_ai_quota(
  p_user_id uuid,
  p_day date,
  p_daily_limit integer
) RETURNS TABLE(allowed boolean, new_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  INSERT INTO public.ai_usage (user_id, day, count, created_at, updated_at)
  VALUES (p_user_id, p_day, 0, now(), now())
  ON CONFLICT (user_id, day) DO NOTHING;

  SELECT count INTO v_count
  FROM public.ai_usage
  WHERE user_id = p_user_id AND day = p_day
  FOR UPDATE;

  IF v_count >= p_daily_limit THEN
    RETURN QUERY SELECT false, v_count;
  ELSE
    UPDATE public.ai_usage
    SET count = v_count + 1, updated_at = now()
    WHERE user_id = p_user_id AND day = p_day;
    RETURN QUERY SELECT true, v_count + 1;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_quota(uuid, date, integer) FROM authenticated, anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_ai_quota(uuid, date, integer) TO service_role;
