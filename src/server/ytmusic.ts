export type MusicFilter = "songs" | "videos" | "playlists";

export type MusicSearchItem = {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
  thumbnail: string;
  type: "song" | "video" | "playlist";
  url: string;
};

export type MusicSearchResponse = {
  query: string;
  filter: MusicFilter;
  source: "ytmusic" | "youtube" | "none";
  items: MusicSearchItem[];
  error: string | null;
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 120;
const searchCache = new Map<string, { payload: MusicSearchResponse; fetchedAt: number }>();

const YTMUSIC_FILTER_PARAMS: Record<MusicFilter, string> = {
  songs: "EgWKAQIIAWoKEAkQBRAKEAMQBA==",
  videos: "EgWKAQIQAWoKEAkQBRAKEAMQBA==",
  playlists: "EgWKAQIoAWoKEAkQBRAKEAMQBA==",
};

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{6,20}$/;
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function sanitizeId(raw: unknown, isPlaylist = false): string {
  if (typeof raw !== "string") return "";
  const id = raw.trim();
  return (isPlaylist ? PLAYLIST_ID_RE : VIDEO_ID_RE).test(id) ? id : "";
}

function getRunsText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const obj = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof obj.simpleText === "string") return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (typeof r?.text === "string" ? r.text : ""))
      .join("")
      .trim();
  }
  return "";
}

function pickBestThumbnail(node: unknown, fallbackVideoId?: string): string {
  const thumbObj = node as {
    musicThumbnailRenderer?: {
      thumbnail?: { thumbnails?: Array<{ url?: string; width?: number }> };
    };
    thumbnails?: Array<{ url?: string; width?: number }>;
  } | null;

  const list =
    thumbObj?.musicThumbnailRenderer?.thumbnail?.thumbnails || thumbObj?.thumbnails || [];

  const valid = list.filter(
    (t): t is { url: string; width?: number } =>
      typeof t?.url === "string" && (t.url.startsWith("https://") || t.url.startsWith("//")),
  );

  if (valid.length > 0) {
    const best = valid[valid.length - 1]!;
    return best.url.startsWith("//") ? `https:${best.url}` : best.url;
  }

  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(fallbackVideoId)}/hqdefault.jpg`;
  }
  return "";
}

function collectByKey(
  root: unknown,
  targetKey: string,
  out: Array<Record<string, unknown>> = [],
  depth = 0,
): Array<Record<string, unknown>> {
  if (!root || typeof root !== "object" || depth > 24 || out.length >= 60) return out;
  if (Array.isArray(root)) {
    for (const item of root) {
      collectByKey(item, targetKey, out, depth + 1);
    }
    return out;
  }
  const rec = root as Record<string, unknown>;
  if (targetKey in rec && rec[targetKey] && typeof rec[targetKey] === "object") {
    out.push(rec[targetKey] as Record<string, unknown>);
  }
  for (const val of Object.values(rec)) {
    if (val && typeof val === "object") {
      collectByKey(val, targetKey, out, depth + 1);
    }
  }
  return out;
}

function parseDurationFromParts(parts: string[]): string {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]?.trim() || "";
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(p)) {
      return p;
    }
  }
  return "";
}

function parseYtMusicResponse(data: unknown, filter: MusicFilter): MusicSearchItem[] {
  const renderers = collectByKey(data, "musicResponsiveListItemRenderer");
  const seen = new Set<string>();
  const items: MusicSearchItem[] = [];

  for (const renderer of renderers) {
    if (items.length >= 20) break;

    const flexColumns = Array.isArray(renderer.flexColumns)
      ? (renderer.flexColumns as Array<{
          musicResponsiveListItemFlexColumnRenderer?: {
            text?: {
              runs?: Array<{ text?: string; navigationEndpoint?: Record<string, unknown> }>;
            };
          };
        }>)
      : [];

    const firstColText = flexColumns[0]?.musicResponsiveListItemFlexColumnRenderer?.text;
    const secondColText = flexColumns[1]?.musicResponsiveListItemFlexColumnRenderer?.text;
    const title = getRunsText(firstColText);
    if (!title) continue;

    // Extract videoId or playlistId from playlistItemData, overlay, or navigationEndpoint
    const itemData = renderer.playlistItemData as { videoId?: unknown } | undefined;
    const navEndpoint = renderer.navigationEndpoint as
      | {
          watchEndpoint?: { videoId?: unknown };
          browseEndpoint?: { browseId?: unknown };
        }
      | undefined;
    const titleEndpoint = firstColText?.runs?.[0]?.navigationEndpoint as
      | {
          watchEndpoint?: { videoId?: unknown };
          browseEndpoint?: { browseId?: unknown };
        }
      | undefined;
    const overlayPlay = (
      renderer.overlay as
        | {
            musicItemThumbnailOverlayRenderer?: {
              content?: {
                musicPlayButtonRenderer?: {
                  playNavigationEndpoint?: {
                    watchEndpoint?: { videoId?: unknown };
                    watchPlaylistEndpoint?: { playlistId?: unknown };
                  };
                };
              };
            };
          }
        | undefined
    )?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint;

    const rawPlaylistId =
      overlayPlay?.watchPlaylistEndpoint?.playlistId ||
      (typeof navEndpoint?.browseEndpoint?.browseId === "string" &&
      navEndpoint.browseEndpoint.browseId.startsWith("VL")
        ? navEndpoint.browseEndpoint.browseId.slice(2)
        : "");

    const rawVideoId =
      itemData?.videoId ||
      overlayPlay?.watchEndpoint?.videoId ||
      titleEndpoint?.watchEndpoint?.videoId ||
      navEndpoint?.watchEndpoint?.videoId;

    const isPlaylist = filter === "playlists";
    const id = isPlaylist ? sanitizeId(rawPlaylistId, true) : sanitizeId(rawVideoId, false);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const rawMeta = getRunsText(secondColText);
    const metaParts = rawMeta
      .split("•")
      .map((p) => p.trim())
      .filter(Boolean);

    // Drop leading type words like "Song", "Video", "Playlist"
    const cleanedParts = metaParts.filter(
      (p) => !/^(song|video|playlist|single|ep|album|artist)$/i.test(p),
    );
    const duration = parseDurationFromParts(cleanedParts);
    const nonDurationParts = cleanedParts.filter((p) => p !== duration);

    const artist = nonDurationParts[0] || (isPlaylist ? "YouTube Music Playlist" : "YouTube Music");
    const album =
      !isPlaylist && nonDurationParts[1] && !/\bviews?\b/i.test(nonDurationParts[1])
        ? nonDurationParts[1]
        : "";

    const thumbnail = pickBestThumbnail(renderer.thumbnail, isPlaylist ? undefined : id);
    const url = isPlaylist
      ? `https://music.youtube.com/playlist?list=${encodeURIComponent(id)}`
      : `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`;

    items.push({
      id,
      title,
      artist,
      album,
      duration,
      thumbnail,
      type: isPlaylist ? "playlist" : filter === "videos" ? "video" : "song",
      url,
    });
  }

  return items;
}

function parseStandardYouTubeSearch(data: unknown, filter: MusicFilter): MusicSearchItem[] {
  const seen = new Set<string>();
  const items: MusicSearchItem[] = [];

  if (filter === "playlists") {
    const renderers = collectByKey(data, "playlistRenderer");
    for (const r of renderers) {
      if (items.length >= 20) break;
      const id = sanitizeId(r.playlistId, true);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const title = getRunsText(r.title);
      if (!title) continue;
      const artist = getRunsText(r.shortBylineText) || "YouTube Playlist";
      const thumbNode = (r.thumbnails as unknown[] | undefined)?.[0];
      items.push({
        id,
        title,
        artist,
        album: "",
        duration: typeof r.videoCount === "string" ? `${r.videoCount} tracks` : "",
        thumbnail: pickBestThumbnail(thumbNode),
        type: "playlist",
        url: `https://music.youtube.com/playlist?list=${encodeURIComponent(id)}`,
      });
    }
    return items;
  }

  const renderers = collectByKey(data, "videoRenderer");
  for (const r of renderers) {
    if (items.length >= 20) break;
    const id = sanitizeId(r.videoId, false);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const title = getRunsText(r.title);
    if (!title) continue;
    const artist = getRunsText(r.ownerText) || getRunsText(r.shortBylineText) || "YouTube";
    const duration = getRunsText(r.lengthText);
    const thumbnail = pickBestThumbnail(r.thumbnail, id);

    items.push({
      id,
      title,
      artist,
      album: "",
      duration,
      thumbnail,
      type: filter === "videos" ? "video" : "song",
      url: `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`,
    });
  }

  return items;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function searchYouTubeMusicServer(
  rawQuery: string,
  rawFilter?: string,
): Promise<MusicSearchResponse> {
  const query = rawQuery.trim().slice(0, 120);
  const filter: MusicFilter =
    rawFilter === "videos" ? "videos" : rawFilter === "playlists" ? "playlists" : "songs";

  if (!query) {
    return {
      query: "",
      filter,
      source: "none",
      items: [],
      error: "Please enter a song, artist, or playlist to search.",
    };
  }

  const cacheKey = `${filter}:${query.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.payload.items.length > 0 && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.payload;
  }

  const remember = (payload: MusicSearchResponse) => {
    if (payload.items.length > 0) {
      if (searchCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = searchCache.keys().next().value;
        if (oldestKey) searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, { payload, fetchedAt: Date.now() });
    }
    return payload;
  };

  // Tier 1: YouTube Music InnerTube API (WEB_REMIX — same public API approach as SimpMusic)
  try {
    const ytMusicData = await fetchJsonWithTimeout(
      "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Origin: "https://music.youtube.com",
          Referer: "https://music.youtube.com/",
          "X-YouTube-Client-Name": "67",
          "X-YouTube-Client-Version": "1.20241218.01.00",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB_REMIX",
              clientVersion: "1.20241218.01.00",
              hl: "en",
              gl: "US",
            },
          },
          query,
          params: YTMUSIC_FILTER_PARAMS[filter],
        }),
      },
    );

    if (ytMusicData) {
      const items = parseYtMusicResponse(ytMusicData, filter);
      if (items.length > 0) {
        return remember({ query, filter, source: "ytmusic", items, error: null });
      }
    }
  } catch {
    // Fall through cleanly to standard YouTube InnerTube search
  }

  // Tier 2: Standard YouTube InnerTube search fallback
  try {
    const searchQuery =
      filter === "songs" && !/\b(music|song|audio|lofi|instrumental|ost)\b/i.test(query)
        ? `${query} official audio`
        : query;

    const ytData = await fetchJsonWithTimeout(
      "https://www.youtube.com/youtubei/v1/search?prettyPrint=false",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Origin: "https://www.youtube.com",
          Referer: "https://www.youtube.com/",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB",
              clientVersion: "2.20241218.01.00",
              hl: "en",
              gl: "US",
            },
          },
          query: searchQuery,
          params: filter === "playlists" ? "EgIQAw==" : "EgIQAQ==",
        }),
      },
    );

    if (ytData) {
      const items = parseStandardYouTubeSearch(ytData, filter);
      if (items.length > 0) {
        return remember({ query, filter, source: "youtube", items, error: null });
      }
    }
  } catch {
    // Fall through to error payload
  }

  return {
    query,
    filter,
    source: "none",
    items: [],
    error:
      "Could not reach YouTube Music right now. Try a preset stream or open YouTube Music directly.",
  };
}

// =============================================================================
// SimpMusic-style YouTube Music InnerTube `next` (Up Next + Lyrics) & LRCLIB
// Mirrors maxrave-dev/simpmusic `kotlinYtmusicScraper` WEB_REMIX architecture.
// =============================================================================

export type SyncedLyricLine = {
  timeMs: number;
  text: string;
};

export type MusicLyricsPayload = {
  source: "ytmusic" | "lrclib" | "none";
  plain: string;
  synced: SyncedLyricLine[];
};

export type MusicTrackDetailsResponse = {
  videoId: string;
  upNext: MusicSearchItem[];
  lyrics: MusicLyricsPayload;
  error: string | null;
};

const BROWSE_ID_RE = /^[A-Za-z0-9_-]{6,80}$/;
const detailsCache = new Map<string, { payload: MusicTrackDetailsResponse; fetchedAt: number }>();

function getYtMusicHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
    Origin: "https://music.youtube.com",
    Referer: "https://music.youtube.com/",
    "X-YouTube-Client-Name": "67",
    "X-YouTube-Client-Version": "1.20241218.01.00",
  };
}

function getYtMusicContext() {
  return {
    client: {
      clientName: "WEB_REMIX",
      clientVersion: "1.20241218.01.00",
      hl: "en",
      gl: "US",
    },
  };
}

function parseUpNextFromNextResponse(data: unknown, currentVideoId: string): MusicSearchItem[] {
  const renderers = collectByKey(data, "playlistPanelVideoRenderer");
  const seen = new Set<string>([currentVideoId]);
  const items: MusicSearchItem[] = [];

  for (const r of renderers) {
    if (items.length >= 16) break;
    const id = sanitizeId(r.videoId, false);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const title = getRunsText(r.title);
    if (!title) continue;

    const rawByline = getRunsText(r.longBylineText) || getRunsText(r.shortBylineText);
    const bylineParts = rawByline
      .split("•")
      .map((p) => p.trim())
      .filter(Boolean);
    const artist = bylineParts[0] || "YouTube Music";
    const album = bylineParts[1] && !/\bviews?\b/i.test(bylineParts[1]) ? bylineParts[1] : "";
    const duration = getRunsText(r.lengthText);
    const thumbnail = pickBestThumbnail(r.thumbnail, id);

    items.push({
      id,
      title,
      artist,
      album,
      duration,
      thumbnail,
      type: "song",
      url: `https://music.youtube.com/watch?v=${encodeURIComponent(id)}`,
    });
  }

  return items;
}

function extractLyricsBrowseId(data: unknown): string {
  const tabs = collectByKey(data, "tabRenderer");
  for (const tab of tabs) {
    const title = typeof tab.title === "string" ? tab.title.trim() : "";
    if (!/^lyrics$/i.test(title)) continue;
    const browseId = (tab.endpoint as { browseEndpoint?: { browseId?: unknown } } | undefined)
      ?.browseEndpoint?.browseId;
    if (typeof browseId === "string" && BROWSE_ID_RE.test(browseId.trim())) {
      return browseId.trim();
    }
  }
  return "";
}

function extractYtMusicLyricsText(data: unknown): string {
  const shelves = collectByKey(data, "musicDescriptionShelfRenderer");
  for (const shelf of shelves) {
    const text = getRunsText(shelf.description);
    if (text && text.length >= 12) {
      return text;
    }
  }
  return "";
}

function parseLrcLines(lrc: string): SyncedLyricLine[] {
  const out: SyncedLyricLine[] = [];
  const lineRe = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
  for (const raw of lrc.split(/\r?\n/)) {
    const match = lineRe.exec(raw.trim());
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const frac = match[3] ? match[3].padEnd(3, "0").slice(0, 3) : "000";
    const timeMs = mins * 60_000 + secs * 1000 + Number(frac);
    const text = (match[4] || "").trim();
    if (text) out.push({ timeMs, text });
  }
  return out.slice(0, 400);
}

function cleanTrackTitleForLyrics(raw: string): string {
  return raw
    .replace(/\s*\([^)]*(official|video|audio|lyrics?|hd|4k|mv|live|remix|version)[^)]*\)/gi, "")
    .replace(/\s*\[[^\]]*(official|video|audio|lyrics?|hd|4k|mv|live|remix|version)[^\]]*\]/gi, "")
    .trim()
    .slice(0, 120);
}

async function fetchLrclibLyrics(rawTitle: string, rawArtist: string): Promise<MusicLyricsPayload> {
  const trackName = cleanTrackTitleForLyrics(rawTitle);
  const artistName =
    rawArtist
      .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
      ?.trim()
      .slice(0, 80) || "";
  if (!trackName) return { source: "none", plain: "", synced: [] };

  const params = new URLSearchParams({ track_name: trackName });
  if (artistName && !/^youtube(\s+music)?$/i.test(artistName)) {
    params.set("artist_name", artistName);
  }

  try {
    const exact = (await fetchJsonWithTimeout(
      `https://lrclib.net/api/get?${params.toString()}`,
      {
        method: "GET",
        headers: {
          "User-Agent": "AtheneumStudyRoom/1.0 (SimpMusic-compatible YT Music client)",
          Accept: "application/json",
        },
      },
      6000,
    )) as { plainLyrics?: unknown; syncedLyrics?: unknown; instrumental?: boolean } | null;

    if (exact && !exact.instrumental) {
      const synced =
        typeof exact.syncedLyrics === "string" ? parseLrcLines(exact.syncedLyrics) : [];
      const plain = typeof exact.plainLyrics === "string" ? exact.plainLyrics.trim() : "";
      if (synced.length > 0 || plain) {
        return { source: "lrclib", plain, synced };
      }
    }

    const searchRes = (await fetchJsonWithTimeout(
      `https://lrclib.net/api/search?q=${encodeURIComponent(`${trackName} ${artistName}`.trim())}`,
      {
        method: "GET",
        headers: {
          "User-Agent": "AtheneumStudyRoom/1.0 (SimpMusic-compatible YT Music client)",
          Accept: "application/json",
        },
      },
      6000,
    )) as Array<{ plainLyrics?: unknown; syncedLyrics?: unknown; instrumental?: boolean }> | null;

    if (Array.isArray(searchRes)) {
      const hit = searchRes.find(
        (entry) =>
          !entry.instrumental &&
          ((typeof entry.syncedLyrics === "string" && entry.syncedLyrics.trim().length > 20) ||
            (typeof entry.plainLyrics === "string" && entry.plainLyrics.trim().length > 20)),
      );
      if (hit) {
        const synced = typeof hit.syncedLyrics === "string" ? parseLrcLines(hit.syncedLyrics) : [];
        const plain = typeof hit.plainLyrics === "string" ? hit.plainLyrics.trim() : "";
        if (synced.length > 0 || plain) {
          return { source: "lrclib", plain, synced };
        }
      }
    }
  } catch {
    // Cleanly report no lyrics available
  }

  return { source: "none", plain: "", synced: [] };
}

export async function fetchSimpMusicTrackDetailsServer(
  rawVideoId: string,
  rawTitle = "",
  rawArtist = "",
): Promise<MusicTrackDetailsResponse> {
  const videoId = sanitizeId(rawVideoId, false);
  if (!videoId) {
    return {
      videoId: "",
      upNext: [],
      lyrics: { source: "none", plain: "", synced: [] },
      error: "Invalid video ID.",
    };
  }

  const cacheKey = `${videoId}:${rawTitle.trim().toLowerCase().slice(0, 60)}`;
  const cached = detailsCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.payload;
  }

  let upNext: MusicSearchItem[] = [];
  let lyrics: MusicLyricsPayload = { source: "none", plain: "", synced: [] };

  try {
    const nextData = await fetchJsonWithTimeout(
      "https://music.youtube.com/youtubei/v1/next?prettyPrint=false",
      {
        method: "POST",
        headers: getYtMusicHeaders(),
        body: JSON.stringify({
          context: getYtMusicContext(),
          videoId,
          playlistId: `RDAMVM${videoId}`,
          enablePersistentPlaylistPanel: true,
          isAudioOnly: true,
          tunerSettingValue: "AUTOMIX_SETTING_NORMAL",
        }),
      },
      9000,
    );

    if (nextData) {
      upNext = parseUpNextFromNextResponse(nextData, videoId);
      const lyricsBrowseId = extractLyricsBrowseId(nextData);

      if (lyricsBrowseId) {
        try {
          const browseData = await fetchJsonWithTimeout(
            "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false",
            {
              method: "POST",
              headers: getYtMusicHeaders(),
              body: JSON.stringify({
                context: getYtMusicContext(),
                browseId: lyricsBrowseId,
              }),
            },
            7000,
          );
          if (browseData) {
            const plain = extractYtMusicLyricsText(browseData);
            if (plain) {
              lyrics = { source: "ytmusic", plain, synced: [] };
            }
          }
        } catch {
          // Fall through to LRCLIB fallback below
        }
      }
    }
  } catch {
    // Fall through to LRCLIB lyrics fallback if title was supplied
  }

  if (lyrics.source === "none" && rawTitle.trim()) {
    lyrics = await fetchLrclibLyrics(rawTitle, rawArtist);
  }

  const payload: MusicTrackDetailsResponse = {
    videoId,
    upNext,
    lyrics,
    error: null,
  };

  if (upNext.length > 0 || lyrics.source !== "none") {
    if (detailsCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = detailsCache.keys().next().value;
      if (oldestKey) detailsCache.delete(oldestKey);
    }
    detailsCache.set(cacheKey, { payload, fetchedAt: Date.now() });
  }

  return payload;
}
