-- Migration to track current playlist index and video ID for playlist materials
ALTER TABLE public.materials
  ADD COLUMN IF NOT EXISTS playlist_index integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS playlist_video_id text DEFAULT NULL;
