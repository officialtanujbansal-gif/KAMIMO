-- Migration: 20261109000000_user_material_state_and_shares.sql
-- Part A: Personal Data Separation (user_material_state)
-- Part B: Secure Sharing of Subjects & Documents (shares, shares_activity, can_access security definer function, RLS)

-- ============================================================================
-- PART A: USER MATERIAL STATE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_material_state (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  watched boolean NOT NULL DEFAULT false,
  progress_seconds integer NOT NULL DEFAULT 0,
  duration_seconds integer NOT NULL DEFAULT 0,
  playlist_index integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, material_id)
);

CREATE INDEX IF NOT EXISTS user_material_state_material_idx ON public.user_material_state(material_id);
CREATE INDEX IF NOT EXISTS user_material_state_user_idx ON public.user_material_state(user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_material_state TO authenticated;
GRANT ALL ON public.user_material_state TO service_role;

ALTER TABLE public.user_material_state ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_material_state' AND policyname = 'own user_material_state'
  ) THEN
    CREATE POLICY "own user_material_state" ON public.user_material_state
      FOR ALL TO authenticated
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Data Migration: Copy existing watched, progress_seconds, duration_seconds, notes from materials into user_material_state
INSERT INTO public.user_material_state (user_id, material_id, watched, progress_seconds, duration_seconds, playlist_index, notes, updated_at)
SELECT 
  m.user_id,
  m.id,
  COALESCE(m.watched, false),
  COALESCE(m.progress_seconds, 0),
  COALESCE(m.duration_seconds, 0),
  0,
  COALESCE(m.notes, ''),
  COALESCE(m.updated_at, now())
FROM public.materials m
ON CONFLICT (user_id, material_id) DO NOTHING;

-- ============================================================================
-- PART B: SHARES AND ACCESS CONTROL
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  resource_type text NOT NULL CHECK (resource_type IN ('subject', 'document')),
  resource_id uuid NOT NULL,
  grantee_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  grantee_email text,
  role text NOT NULL CHECK (role IN ('viewer', 'commenter', 'editor')),
  can_view boolean NOT NULL DEFAULT true,
  can_comment boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_reshare boolean NOT NULL DEFAULT false,
  can_download boolean NOT NULL DEFAULT false,
  is_blocked boolean NOT NULL DEFAULT false,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shares_resource_idx ON public.shares(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS shares_owner_idx ON public.shares(owner_id);
CREATE INDEX IF NOT EXISTS shares_grantee_id_idx ON public.shares(grantee_id);
CREATE INDEX IF NOT EXISTS shares_grantee_email_idx ON public.shares(grantee_email);

-- Audit/Activity table for logging who opened/interacted with shared resources
CREATE TABLE IF NOT EXISTS public.shares_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  share_id uuid REFERENCES public.shares(id) ON DELETE CASCADE,
  resource_type text NOT NULL,
  resource_id uuid NOT NULL,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text,
  action text NOT NULL CHECK (action IN ('view', 'comment', 'edit', 'download', 'invite_sent', 'invite_accepted', 'access_revoked', 'permission_changed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shares_activity_resource_idx ON public.shares_activity(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS shares_activity_created_at_idx ON public.shares_activity(created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.shares TO authenticated;
GRANT ALL ON public.shares TO service_role;
GRANT SELECT, INSERT ON public.shares_activity TO authenticated;
GRANT ALL ON public.shares_activity TO service_role;

ALTER TABLE public.shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shares_activity ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECURITY DEFINER FUNCTION: can_access(user, resource_type, resource_id, action)
-- Action: 'view' | 'comment' | 'edit' | 'download' | 'reshare'
-- Deny wins: if any active share row for this user has is_blocked = true, DENY.
-- ============================================================================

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

    -- Also check if user owns the parent subject of this document
    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND user_id = p_user_id) INTO v_is_owner;
      IF v_is_owner THEN RETURN true; END IF;
    END IF;
  ELSIF p_resource_type = 'material' THEN
    SELECT EXISTS (SELECT 1 FROM public.materials WHERE id = p_resource_id AND user_id = p_user_id) INTO v_is_owner;
    IF v_is_owner THEN RETURN true; END IF;

    -- Also check if user owns the parent subject
    SELECT subject_id INTO v_subject_id FROM public.materials WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (SELECT 1 FROM public.subjects WHERE id = v_subject_id AND user_id = p_user_id) INTO v_is_owner;
      IF v_is_owner THEN RETURN true; END IF;
    END IF;
  END IF;

  -- Fetch user email from auth.users or profiles
  SELECT email INTO v_user_email FROM auth.users WHERE id = p_user_id;

  -- 2. DENY WINS CHECK:
  -- Check if user is blocked on the direct resource or its parent subject
  IF p_resource_type = 'subject' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'subject'
        AND resource_id = p_resource_id
        AND is_blocked = true
        AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
    ) INTO v_has_blocked;
    IF v_has_blocked THEN RETURN false; END IF;

  ELSIF p_resource_type = 'document' THEN
    -- Check block on document itself
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'document'
        AND resource_id = p_resource_id
        AND is_blocked = true
        AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
    ) INTO v_has_blocked;
    IF v_has_blocked THEN RETURN false; END IF;

    -- Check block on parent subject
    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.shares
        WHERE resource_type = 'subject'
          AND resource_id = v_subject_id
          AND is_blocked = true
          AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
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
          AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
      ) INTO v_has_blocked;
      IF v_has_blocked THEN RETURN false; END IF;
    END IF;
  END IF;

  -- 3. PERMISSION CHECK:
  -- Target check depending on action
  -- Direct share or parent subject share (sharing a subject automatically includes its materials and documents)
  IF p_resource_type = 'subject' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'subject'
        AND resource_id = p_resource_id
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
        AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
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
    -- Check document share
    SELECT EXISTS (
      SELECT 1 FROM public.shares
      WHERE resource_type = 'document'
        AND resource_id = p_resource_id
        AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())
        AND (grantee_id = p_user_id OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(v_user_email)))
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

    -- Fallback: check parent subject share
    SELECT subject_id INTO v_subject_id FROM public.documents WHERE id = p_resource_id;
    IF v_subject_id IS NOT NULL THEN
      SELECT public.can_access(p_user_id, 'subject', v_subject_id, p_action) INTO v_allowed;
      RETURN v_allowed;
    END IF;

    RETURN false;

  ELSIF p_resource_type = 'material' THEN
    -- Materials inherit access from their parent subject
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

-- Function to claim pending shares when a user signs up or signs in
CREATE OR REPLACE FUNCTION public.claim_pending_shares()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NEW.email IS NOT NULL THEN
    UPDATE public.shares
    SET grantee_id = NEW.id
    WHERE grantee_id IS NULL
      AND lower(grantee_email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_claim_pending_shares ON auth.users;
CREATE TRIGGER tr_claim_pending_shares
  AFTER INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.claim_pending_shares();

-- ============================================================================
-- RLS POLICIES FOR SHARES & SHARES_ACTIVITY
-- ============================================================================

DO $$ BEGIN
  -- Shares: Owners can do all, Grantees can view shares where they are the recipient
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shares' AND policyname = 'owners manage shares'
  ) THEN
    CREATE POLICY "owners manage shares" ON public.shares
      FOR ALL TO authenticated
      USING (
        auth.uid() = owner_id 
        OR (can_reshare = true AND (grantee_id = auth.uid() OR lower(grantee_email) = lower(auth.jwt()->>'email')))
      )
      WITH CHECK (
        auth.uid() = owner_id 
        OR (can_reshare = true AND (grantee_id = auth.uid() OR lower(grantee_email) = lower(auth.jwt()->>'email')))
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shares' AND policyname = 'grantees view shares'
  ) THEN
    CREATE POLICY "grantees view shares" ON public.shares
      FOR SELECT TO authenticated
      USING (
        grantee_id = auth.uid() 
        OR (grantee_email IS NOT NULL AND lower(grantee_email) = lower(auth.jwt()->>'email'))
      );
  END IF;

  -- Activity: viewable by resource owner and the actor
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shares_activity' AND policyname = 'view activity'
  ) THEN
    CREATE POLICY "view activity" ON public.shares_activity
      FOR SELECT TO authenticated
      USING (
        actor_id = auth.uid()
        OR public.can_access(auth.uid(), resource_type, resource_id, 'view') = true
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'shares_activity' AND policyname = 'insert activity'
  ) THEN
    CREATE POLICY "insert activity" ON public.shares_activity
      FOR INSERT TO authenticated
      WITH CHECK (
        actor_id = auth.uid()
        OR public.can_access(auth.uid(), resource_type, resource_id, 'view') = true
      );
  END IF;
END $$;

-- ============================================================================
-- UPDATE RLS POLICIES ON SUBJECTS, MATERIALS, DOCUMENTS TO SUPPORT SECURE SHARING
-- ============================================================================

-- Subjects: Allow select if user is owner OR can_access('view')
DROP POLICY IF EXISTS "own subjects" ON public.subjects;
CREATE POLICY "own subjects" ON public.subjects
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'subject', id, 'view') = true
  );

CREATE POLICY "own subjects insert" ON public.subjects
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "own subjects update" ON public.subjects
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'subject', id, 'edit') = true
  )
  WITH CHECK (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'subject', id, 'edit') = true
  );

CREATE POLICY "own subjects delete" ON public.subjects
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- Materials: Allow select if user owns material OR can_access('view')
DROP POLICY IF EXISTS "own materials" ON public.materials;
CREATE POLICY "own materials select" ON public.materials
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'material', id, 'view') = true
  );

CREATE POLICY "own materials insert" ON public.materials
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'subject', subject_id, 'edit') = true
  );

CREATE POLICY "own materials update" ON public.materials
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'material', id, 'edit') = true
  )
  WITH CHECK (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'material', id, 'edit') = true
  );

CREATE POLICY "own materials delete" ON public.materials
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'subject', subject_id, 'edit') = true
  );

-- Documents: Allow select if user owns document OR can_access('view')
DROP POLICY IF EXISTS "own documents" ON public.documents;
CREATE POLICY "own documents select" ON public.documents
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'document', id, 'view') = true
  );

CREATE POLICY "own documents insert" ON public.documents
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid() 
    OR (subject_id IS NOT NULL AND public.can_access(auth.uid(), 'subject', subject_id, 'edit') = true)
  );

CREATE POLICY "own documents update" ON public.documents
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'document', id, 'edit') = true
  )
  WITH CHECK (
    user_id = auth.uid() 
    OR public.can_access(auth.uid(), 'document', id, 'edit') = true
  );

CREATE POLICY "own documents delete" ON public.documents
  FOR DELETE TO authenticated
  USING (
    user_id = auth.uid() 
    OR (subject_id IS NOT NULL AND public.can_access(auth.uid(), 'subject', subject_id, 'edit') = true)
  );

-- Storage bucket RLS: allow download if owner OR has can_access(uid, 'document', doc_id, 'download')
-- Note: document files are stored with prefix "<user_id>/<doc_id>/filename" or "<doc_id>"
DROP POLICY IF EXISTS "own document files select" ON storage.objects;
CREATE POLICY "shared document files select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents' AND (
      auth.uid()::text = (storage.foldername(name))[1]
      OR EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.storage_path LIKE '%' || name || '%'
          AND public.can_access(auth.uid(), 'document', d.id, 'download') = true
      )
    )
  );
