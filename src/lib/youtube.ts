export type ParsedYouTube = {
  kind: "video" | "playlist";
  videoId: string | null;
  playlistId: string | null;
};

/**
 * Parses any YouTube URL, short link, embed, mobile link, or raw ID.
 * Returns null when the input cannot be resolved to any YouTube entity.
 */
export function parseYouTubeUrl(raw: string): ParsedYouTube | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. Direct Playlist ID (e.g. PL..., OLAK..., UU..., FL..., RD...)
  if (/^(PL|OLAK|UU|FL|RD|CL|TL)[a-zA-Z0-9_-]{10,128}$/.test(trimmed)) {
    return { kind: "playlist", videoId: null, playlistId: trimmed };
  }

  // 2. Direct 11-character Video ID (e.g. dQw4w9WgXcQ)
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { kind: "video", videoId: trimmed, playlistId: null };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, "");
  const isYouTube =
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "youtu.be";

  if (!isYouTube) return null;

  const rawPlaylistId = url.searchParams.get("list")?.trim() || null;
  const playlistId = rawPlaylistId ? rawPlaylistId.split("&")[0] || null : null;
  let videoId = url.searchParams.get("v")?.trim() || null;

  if (!videoId) {
    if (host === "youtu.be") {
      videoId = url.pathname.split("/").filter(Boolean)[0] ?? null;
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      // Handles /embed/ID, /shorts/ID, /live/ID, /v/ID
      const idx = parts.findIndex((p) => ["embed", "shorts", "live", "v"].includes(p));
      if (idx >= 0 && parts[idx + 1]) {
        videoId = (parts[idx + 1] === "videoseries" ? null : parts[idx + 1]) ?? null;
      }
    }
  }

  // Clean up IDs
  if (videoId && videoId.includes("&")) {
    videoId = videoId.split("&")[0] ?? videoId;
  }

  const isCuratedPlaylist =
    Boolean(playlistId) && /^(PL|OLAK|UU|FL|CL|TL)[a-zA-Z0-9_-]{6,128}$/.test(playlistId!);

  if (playlistId && (!videoId || isCuratedPlaylist || url.pathname.includes("/playlist"))) {
    return { kind: "playlist", videoId, playlistId };
  }
  if (videoId) {
    return { kind: "video", videoId, playlistId };
  }
  if (playlistId) {
    return { kind: "playlist", videoId: null, playlistId };
  }
  return null;
}

export function isGoogleDriveUrl(raw: string): boolean {
  try {
    const url = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    const host = url.hostname.replace(/^www\./, "");
    return host === "drive.google.com" || host === "docs.google.com";
  } catch {
    return false;
  }
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function youtubeThumbnail(videoId: string): string {
  if (!videoId) return "";
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export type YouTubeMetadata = {
  kind: "video" | "playlist";
  id: string;
  title: string;
  channelTitle?: string | undefined;
  thumbnail: string;
  duration?: string | undefined;
};

/**
 * Auto-detects and fetches YouTube title and metadata for any video or playlist URL.
 * Uses the server endpoint for playlists (returning real video thumbnails and titles) and oEmbed fallback.
 */
export async function fetchYouTubeMetadata(rawUrl: string): Promise<YouTubeMetadata | null> {
  const parsed = parseYouTubeUrl(rawUrl);
  if (!parsed) return null;

  const isPlaylist = parsed.kind === "playlist" || (Boolean(parsed.playlistId) && !parsed.videoId);
  const targetId = isPlaylist ? (parsed.playlistId as string) : (parsed.videoId as string);

  if (isPlaylist) {
    try {
      const apiRes = await fetch(
        `/api/youtube/playlist?list=${encodeURIComponent(targetId)}&all=0`,
      );
      if (apiRes.ok) {
        const json = (await apiRes.json()) as {
          playlist?: { title?: string; channelTitle?: string; thumbnail?: string } | null;
          items?: Array<{ thumbnail?: string; channelTitle?: string }>;
        };
        if (json.playlist?.title || json.items?.[0]) {
          return {
            kind: "playlist",
            id: targetId,
            title: json.playlist?.title || "YouTube Playlist",
            channelTitle: json.playlist?.channelTitle || json.items?.[0]?.channelTitle || undefined,
            thumbnail: json.playlist?.thumbnail || json.items?.[0]?.thumbnail || "",
          };
        }
      }
    } catch {
      // fall through to oEmbed
    }
  }

  try {
    const oembedUrl = isPlaylist
      ? `https://www.youtube.com/oembed?url=https://www.youtube.com/playlist?list=${encodeURIComponent(targetId)}&format=json`
      : `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(targetId)}&format=json`;

    const res = await fetch(oembedUrl);
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      return {
        kind: isPlaylist ? "playlist" : "video",
        id: targetId,
        title: data.title || (isPlaylist ? "YouTube Playlist" : "YouTube Video"),
        channelTitle: data.author_name || undefined,
        thumbnail:
          data.thumbnail_url ||
          (isPlaylist ? "" : `https://i.ytimg.com/vi/${targetId}/hqdefault.jpg`),
      };
    }
  } catch {
    // ignore
  }

  return {
    kind: isPlaylist ? "playlist" : "video",
    id: targetId,
    title: isPlaylist ? "YouTube Playlist" : "YouTube Video",
    thumbnail: isPlaylist ? "" : `https://i.ytimg.com/vi/${targetId}/hqdefault.jpg`,
  };
}

let apiPromise: Promise<void> | null = null;

/**
 * Loads the YouTube IFrame Player API reliably with polling & safety timeout.
 */
export function loadYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();

  // If already available, resolve immediately
  if (window.YT && window.YT.Player) {
    return Promise.resolve();
  }

  if (apiPromise) return apiPromise;

  apiPromise = new Promise<void>((resolve) => {
    let resolved = false;

    const finalize = () => {
      if (!resolved) {
        resolved = true;
        resolve();
      }
    };

    // 1. Hook into window.onYouTubeIframeAPIReady
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      finalize();
    };

    // 2. Inject script if not present
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => finalize(); // Fallback on load error
      document.head.appendChild(script);
    }

    // 3. Safety interval in case callback was missed or YT became ready
    const interval = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(interval);
        finalize();
      }
    }, 100);

    // 4. Hard safety timeout (4 seconds)
    setTimeout(() => {
      clearInterval(interval);
      finalize();
    }, 4000);
  });

  return apiPromise;
}
