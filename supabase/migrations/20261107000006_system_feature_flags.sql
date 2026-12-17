-- Migration: System Feature Flags
-- Enables platform owner/admin to enable or disable features globally without code changes.
-- Enforced both server-side (in Edge/Express functions) and client-side (in UI components).

CREATE TABLE IF NOT EXISTS public.system_feature_flags (
    flag_key TEXT PRIMARY KEY,
    enabled BOOLEAN NOT NULL DEFAULT true,
    label TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL DEFAULT 'general',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.system_feature_flags ENABLE ROW LEVEL SECURITY;

-- Read policy: Anyone authenticated or anonymous can read feature flags so UI can adapt
CREATE POLICY "Anyone can read system feature flags"
ON public.system_feature_flags
FOR SELECT
USING (true);

-- Write policies: Only admin can insert, update, or delete
CREATE POLICY "Admins can manage system feature flags"
ON public.system_feature_flags
FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Helper function to check if a feature flag is enabled
CREATE OR REPLACE FUNCTION public.is_feature_enabled(check_key TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT enabled FROM public.system_feature_flags WHERE flag_key = check_key LIMIT 1),
        true
    );
$$;

-- Seed default flags
INSERT INTO public.system_feature_flags (flag_key, enabled, label, description, category)
VALUES
    ('ai_tutor', true, 'AthenAI Study Tutor', 'AI-powered study tutor grounded in personal notes and study materials', 'ai'),
    ('quiz_flashcards', true, 'AI Quizzes & Flashcards', 'Generates 10-question practice quizzes and spaced-repetition flashcards', 'ai'),
    ('music_player', true, 'Ambient Study Music Player', 'Lofi, binaural, and focus soundscape player', 'audio'),
    ('google_drive', true, 'Google Drive Cloud Storage', 'Direct cloud vault integration for study files and lecture recordings', 'storage'),
    ('shared_library', true, 'Shared Community Library', 'Public study packs, sharing materials, and collaborative libraries', 'community'),
    ('email_notifications', true, 'Automated Email Delivery', 'Study digests, unfinished material reminders, and new content notices', 'notifications')
ON CONFLICT (flag_key) DO UPDATE
SET label = EXCLUDED.label,
    description = EXCLUDED.description,
    category = EXCLUDED.category;
