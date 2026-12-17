-- 20261109000003_focus_music_player.sql
-- Focus Music Player: Playlists, Spotify server connections, and music settings

-- 1. Focus Playlists table (per-user study soundtracks)
CREATE TABLE IF NOT EXISTS public.focus_playlists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  name text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('youtube', 'spotify', 'soundcloud', 'ambient')),
  url text NOT NULL,
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Index for quick lookups
CREATE INDEX IF NOT EXISTS idx_focus_playlists_user ON public.focus_playlists (user_id);

-- Enable RLS
ALTER TABLE public.focus_playlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own focus playlists"
  ON public.focus_playlists
  FOR ALL
  USING (auth.uid()::text = user_id OR user_id = 'guest' OR user_id = 'anonymous')
  WITH CHECK (auth.uid()::text = user_id OR user_id = 'guest' OR user_id = 'anonymous');

-- 2. Spotify Connections (tokens stored server-side only)
CREATE TABLE IF NOT EXISTS public.spotify_connections (
  user_id text PRIMARY KEY,
  encrypted_access_token text,
  encrypted_refresh_token text,
  expires_at timestamptz,
  spotify_user_id text,
  display_name text,
  product text DEFAULT 'free', -- 'premium' or 'free'
  connected_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.spotify_connections ENABLE ROW LEVEL SECURITY;

-- Allow user to view connection metadata only (client-side never reads encrypted tokens)
CREATE POLICY "Users can view their own spotify connection metadata"
  ON public.spotify_connections
  FOR SELECT
  USING (auth.uid()::text = user_id);

-- Allow server / service role full access
CREATE POLICY "Service role can manage spotify connections"
  ON public.spotify_connections
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 3. Extend profiles table with music preferences if columns do not exist
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS music_player_enabled boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS music_volume integer DEFAULT 65,
  ADD COLUMN IF NOT EXISTS default_focus_playlist_id text,
  ADD COLUMN IF NOT EXISTS youtube_connector_url text,
  ADD COLUMN IF NOT EXISTS soundcloud_connector_url text,
  ADD COLUMN IF NOT EXISTS spotify_connector_url text,
  ADD COLUMN IF NOT EXISTS focus_sound_preset text DEFAULT 'rain';
