-- Migration: Email Delivery, Email Log, and 10-Minute Batching Notification Queue

-- 1. Alter notification_settings to track last reminder timestamps and unsubscribe tokens
ALTER TABLE public.notification_settings
  ADD COLUMN IF NOT EXISTS last_watch_reminder_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_new_material_digest_at timestamptz,
  ADD COLUMN IF NOT EXISTS unsubscribe_token text DEFAULT md5(random()::text || clock_timestamp()::text);

-- Ensure all existing rows have an unsubscribe token
UPDATE public.notification_settings
SET unsubscribe_token = md5(user_id::text || clock_timestamp()::text)
WHERE unsubscribe_token IS NULL;

-- 2. Email Logs table
CREATE TABLE IF NOT EXISTS public.email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  email_type text NOT NULL, -- 'test', 'watch_reminder', 'new_material'
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'sent', -- 'sent', 'simulated', 'failed'
  provider_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_message text,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own email logs" ON public.email_log
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own email logs" ON public.email_log
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_email_log_user_sent ON public.email_log(user_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_log_type ON public.email_log(email_type);

-- 3. Notification Queue for 10-minute batching of new materials added by account
CREATE TABLE IF NOT EXISTS public.material_notification_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  material_id uuid NOT NULL REFERENCES public.materials(id) ON DELETE CASCADE,
  material_title text NOT NULL,
  material_kind text NOT NULL,
  subject_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed boolean NOT NULL DEFAULT false,
  processed_at timestamptz
);

ALTER TABLE public.material_notification_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own notification queue" ON public.material_notification_queue
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_mat_queue_unprocessed ON public.material_notification_queue(user_id, processed, created_at);
