export type PlaylistItem = {
  id: string;
  title: string;
  duration: string;
  thumbnail: string;
  channelTitle?: string;
  position?: number;
};

export type PlaylistDetails = {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  itemCount: number;
  thumbnail: string;
};

export type PlaylistResponse = {
  playlist: PlaylistDetails | null;
  items: PlaylistItem[];
  error: string | null;
};

export type VideoDetailsResponse = {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  duration: string;
  thumbnail: string;
  success: boolean;
};

/** Hourly quota limit for fresh YouTube playlist fetches per user */
export const PLAYLIST_HOURLY_RATE_LIMIT = 30;

/** Time-to-live for cached playlist payloads in hours */
export const PLAYLIST_CACHE_TTL_HOURS = 6;

const PLAYLIST_FETCH_TIMEOUT_MS = 12_000;

async function fetchWithTimeout(
  url: string,
  timeoutMs = PLAYLIST_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Fetches full YouTube playlist metadata and video queue via the Express `/api/youtube/playlist` endpoint,
 * with a clean oEmbed metadata fallback if offline/blocked.
 * Guarantees a valid PlaylistResponse (never undefined or null) for TanStack Query invariants.
 */
export async function getPlaylistItems(
  playlistId: string | null | undefined,
  fetchAll: boolean = true,
): Promise<PlaylistResponse> {
  let cleanId = (playlistId || "").trim();
  if (cleanId && (cleanId.includes("list=") || cleanId.startsWith("http"))) {
    try {
      const parsed = new URL(cleanId.startsWith("http") ? cleanId : `https://${cleanId}`);
      const list = parsed.searchParams.get("list")?.trim();
      if (list) cleanId = list.split("&")[0] || list;
    } catch {
      const match = /[?&]list=([^&#]+)/.exec(cleanId);
      if (match?.[1]) cleanId = match[1].trim();
    }
  }
  if (!cleanId) {
    return {
      playlist: null,
      items: [],
      error: null,
    };
  }

  const fallback: PlaylistResponse = {
    playlist: {
      id: cleanId,
      title: "Course Playlist",
      description: "",
      channelTitle: "",
      itemCount: 0,
      thumbnail: "",
    },
    items: [],
    error: null,
  };

  try {
    const res = await fetchWithTimeout(
      `/api/youtube/playlist?list=${encodeURIComponent(cleanId)}&all=${fetchAll ? "1" : "0"}`,
    );
    if (res.ok) {
      const data = (await res.json()) as PlaylistResponse;
      if (data && (data.playlist !== undefined || Array.isArray(data.items))) {
        return {
          playlist: data.playlist ?? fallback.playlist,
          items: Array.isArray(data.items) ? data.items : [],
          error: data.error ?? null,
        };
      }
    }
  } catch (err) {
    console.warn(`[Playlist] API fetch note for ${cleanId}:`, err);
  }

  // Client-side oEmbed fallback (requires no secrets or API keys)
  try {
    const oembedRes = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/playlist?list=${encodeURIComponent(cleanId)}&format=json`,
    );
    if (oembedRes.ok) {
      const data = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        playlist: {
          id: cleanId,
          title: data.title || fallback.playlist?.title || "Course Playlist",
          description: "",
          channelTitle: data.author_name || "",
          itemCount: 0,
          thumbnail: data.thumbnail_url || "",
        },
        items: [],
        error:
          "Could not load video index from YouTube for this playlist (it may be unlisted or restricted). Embedded playback is still active.",
      };
    }
  } catch {
    // ignore
  }

  return fallback;
}

/**
 * Fetches single video metadata via `/api/youtube/video`, with client oEmbed fallback.
 * Guarantees a valid VideoDetailsResponse is always returned.
 */
export async function getVideoDetails(
  videoId: string | null | undefined,
): Promise<VideoDetailsResponse> {
  const cleanId = (videoId || "").trim();
  const fallback: VideoDetailsResponse = {
    id: cleanId,
    title: "YouTube Video",
    description: "",
    channelTitle: "",
    duration: "",
    thumbnail: cleanId ? `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg` : "",
    success: false,
  };
  if (!cleanId) return fallback;

  try {
    const res = await fetchWithTimeout(`/api/youtube/video?v=${encodeURIComponent(cleanId)}`);
    if (res.ok) {
      const data = (await res.json()) as VideoDetailsResponse;
      if (data && data.title !== undefined) {
        return data;
      }
    }
  } catch (err) {
    console.warn(`[VideoDetails] API fetch note for ${cleanId}:`, err);
  }

  try {
    const oembedRes = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(cleanId)}&format=json`,
    );
    if (oembedRes.ok) {
      const oembedData = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        id: cleanId,
        title: oembedData.title || "YouTube Video",
        description: "",
        channelTitle: oembedData.author_name || "",
        duration: "",
        thumbnail: oembedData.thumbnail_url || `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
        success: true,
      };
    }
  } catch {
    // ignore
  }

  return fallback;
}
