import { getActiveUserId } from "@/lib/userPrivateState";

export interface FocusPlaylist {
  id: string;
  user_id: string;
  name: string;
  provider: "youtube" | "spotify" | "soundcloud" | "ambient";
  url: string;
  is_default: boolean;
  created_at: string;
}

export interface SpotifyConnectionStatus {
  connected: boolean;
  spotifyUserId?: string | null;
  displayName?: string | null;
  product?: "premium" | "free" | null;
  connectedAt?: string | null;
}

export interface MusicPlayerPreferences {
  enabled: boolean;
  volume: number;
  defaultPlaylistId?: string | null;
  youtubeUrl?: string | null;
  soundcloudUrl?: string | null;
  spotifyUrl?: string | null;
  ambientPreset: "rain" | "library" | "white_noise";
}

const DEFAULT_PRESET_PLAYLISTS: Omit<FocusPlaylist, "id" | "user_id" | "created_at">[] = [
  {
    name: "Lofi Study Beats (Official)",
    provider: "youtube",
    url: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
    is_default: true,
  },
  {
    name: "Deep Academic Flow (SoundCloud)",
    provider: "soundcloud",
    url: "https://soundcloud.com/chilledcow/sets/lofi-hip-hop-radio-beats-to",
    is_default: false,
  },
  {
    name: "Classical Focus (Spotify)",
    provider: "spotify",
    url: "https://open.spotify.com/playlist/0vvXsWCC9xrXsKd4FyS8kM",
    is_default: false,
  },
  {
    name: "Gentle Rainstorm & Resonance",
    provider: "ambient",
    url: "ambient://rain",
    is_default: false,
  },
  {
    name: "Old Library & Page Turns",
    provider: "ambient",
    url: "ambient://library",
    is_default: false,
  },
  {
    name: "Calm White Noise Static",
    provider: "ambient",
    url: "ambient://white_noise",
    is_default: false,
  },
];

function unwrap<T>(input: T | { data: T }): T {
  if (input && typeof input === "object" && "data" in input) {
    return (input as { data: T }).data;
  }
  return input as T;
}

function getPlaylistsKey(userId: string) {
  return `atheneum_focus_playlists_${userId}`;
}

function getPrefsKey(userId: string) {
  return `atheneum_music_prefs_${userId}`;
}

function readPlaylists(userId: string): FocusPlaylist[] {
  if (typeof window === "undefined") {
    return DEFAULT_PRESET_PLAYLISTS.map((p, idx) => ({
      ...p,
      id: `preset-${idx}`,
      user_id: userId,
      created_at: new Date().toISOString(),
    }));
  }
  try {
    const raw = localStorage.getItem(getPlaylistsKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as FocusPlaylist[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  const seeded = DEFAULT_PRESET_PLAYLISTS.map((p, idx) => ({
    ...p,
    id: `preset-${idx}`,
    user_id: userId,
    created_at: new Date().toISOString(),
  }));
  writePlaylists(userId, seeded);
  return seeded;
}

function writePlaylists(userId: string, playlists: FocusPlaylist[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(getPlaylistsKey(userId), JSON.stringify(playlists));
  } catch {
    // ignore
  }
}

export async function getFocusPlaylists(): Promise<{ playlists: FocusPlaylist[] }> {
  const userId = getActiveUserId();
  return { playlists: readPlaylists(userId) };
}

export async function saveFocusPlaylist(
  arg:
    | {
        id?: string;
        name: string;
        provider: "youtube" | "spotify" | "soundcloud" | "ambient";
        url: string;
        isDefault?: boolean;
      }
    | {
        data: {
          id?: string;
          name: string;
          provider: "youtube" | "spotify" | "soundcloud" | "ambient";
          url: string;
          isDefault?: boolean;
        };
      },
): Promise<{ playlist: FocusPlaylist }> {
  const data = unwrap(arg);
  const userId = getActiveUserId();
  if (!data.name.trim() || !data.url.trim()) {
    throw new Error("Playlist name and URL are required");
  }

  let list = readPlaylists(userId);
  if (data.isDefault) {
    list = list.map((p) => ({ ...p, is_default: false }));
  }

  const now = new Date().toISOString();
  const playlist: FocusPlaylist = {
    id: data.id && !data.id.startsWith("preset-") ? data.id : `pl_${Date.now()}`,
    user_id: userId,
    name: data.name.trim(),
    provider: data.provider,
    url: data.url.trim(),
    is_default: Boolean(data.isDefault),
    created_at: now,
  };

  const existingIdx = list.findIndex((p) => p.id === playlist.id);
  if (existingIdx >= 0) {
    list[existingIdx] = playlist;
  } else {
    list.unshift(playlist);
  }
  writePlaylists(userId, list);
  return { playlist };
}

export async function deleteFocusPlaylist(
  arg: { playlistId: string } | { data: { playlistId: string } },
) {
  const data = unwrap(arg);
  const userId = getActiveUserId();
  const list = readPlaylists(userId).filter((p) => p.id !== data.playlistId);
  writePlaylists(userId, list);
  return { success: true };
}

export async function setDefaultFocusPlaylist(
  arg: { playlistId: string } | { data: { playlistId: string } },
) {
  const data = unwrap(arg);
  const userId = getActiveUserId();
  const list = readPlaylists(userId).map((p) => ({
    ...p,
    is_default: p.id === data.playlistId,
  }));
  writePlaylists(userId, list);
  return { success: true };
}

export async function getSpotifyConnectionStatus(): Promise<SpotifyConnectionStatus> {
  return { connected: false };
}

export async function getSpotifyAuthUrl(
  _arg: { redirectUri: string } | { data: { redirectUri: string } },
) {
  return {
    url: "https://open.spotify.com",
    clientIdConfigured: false,
  };
}

export async function exchangeSpotifyCode(
  _arg: { code: string; redirectUri: string } | { data: { code: string; redirectUri: string } },
) {
  return {
    connection: {
      connected: false,
    } as SpotifyConnectionStatus,
  };
}

export async function disconnectSpotify() {
  return { success: true };
}

export async function getSpotifyWebPlaybackToken(): Promise<{
  token: string;
  product: "premium" | "free";
}> {
  throw new Error("Use the embedded Spotify player or ambient focus sounds.");
}

export async function getMusicPlayerPreferences(): Promise<MusicPlayerPreferences> {
  const userId = getActiveUserId();
  const defaults: MusicPlayerPreferences = {
    enabled: true,
    volume: 65,
    youtubeUrl: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
    soundcloudUrl: "https://soundcloud.com/chilledcow/sets/lofi-hip-hop-radio-beats-to",
    spotifyUrl: "https://open.spotify.com/playlist/0vvXsWCC9xrXsKd4FyS8kM",
    ambientPreset: "rain",
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = localStorage.getItem(getPrefsKey(userId));
    if (raw) {
      return { ...defaults, ...(JSON.parse(raw) as Partial<MusicPlayerPreferences>) };
    }
  } catch {
    // ignore
  }
  return defaults;
}

export async function updateMusicPlayerPreferences(
  arg: Partial<MusicPlayerPreferences> | { data: Partial<MusicPlayerPreferences> },
) {
  const data = unwrap(arg) || {};
  const userId = getActiveUserId();
  const current = await getMusicPlayerPreferences();
  const next = { ...current, ...data };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(getPrefsKey(userId), JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return { success: true };
}
