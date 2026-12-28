export type ServerPlaylistItem = {
  id: string;
  title: string;
  duration: string;
  thumbnail: string;
  channelTitle?: string;
  position?: number;
};

export type ServerPlaylistDetails = {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  itemCount: number;
  thumbnail: string;
};

export type ServerPlaylistResponse = {
  playlist: ServerPlaylistDetails | null;
  items: ServerPlaylistItem[];
  error: string | null;
};

export type ServerVideoDetailsResponse = {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  duration: string;
  thumbnail: string;
  success: boolean;
};

const PLAYLIST_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const playlistCache = new Map<
  string,
  {
    payload: ServerPlaylistResponse;
    fetchedAt: number;
  }
>();

function getYouTubeApiKey(): string {
  return process.env.YOUTUBE_API_KEY || process.env.GOOGLE_API_KEY || "";
}

function parseIsoDuration(iso: string): string {
  const match = /^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return "";
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractTextFromRuns(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const obj = node as { simpleText?: string; runs?: Array<{ text?: string }> };
  if (typeof obj.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs.map((r) => r?.text ?? "").join("");
  }
  return "";
}

function extractBalancedJson(source: string, startBraceIndex: number): string | null {
  if (startBraceIndex < 0 || source[startBraceIndex] !== "{") return null;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startBraceIndex; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        return source.slice(startBraceIndex, i + 1);
      }
    }
  }
  return null;
}

function parseYtInitialDataFromHtml(html: string): Record<string, unknown> | null {
  const markers = ["var ytInitialData = ", 'window["ytInitialData"] = ', "ytInitialData = "];

  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const braceIdx = html.indexOf("{", idx + marker.length);
    if (braceIdx === -1) continue;
    const jsonText = extractBalancedJson(html, braceIdx);
    if (!jsonText) continue;
    try {
      return JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
      // try next marker
    }
  }
  return null;
}

function collectObjectsByKey(
  root: unknown,
  targetKey: string,
  out: Array<Record<string, unknown>> = [],
  depth = 0,
): Array<Record<string, unknown>> {
  if (!root || typeof root !== "object" || depth > 28) return out;
  if (Array.isArray(root)) {
    for (const item of root) {
      collectObjectsByKey(item, targetKey, out, depth + 1);
    }
    return out;
  }

  const record = root as Record<string, unknown>;
  if (targetKey in record && record[targetKey] && typeof record[targetKey] === "object") {
    out.push(record[targetKey] as Record<string, unknown>);
  }
  for (const val of Object.values(record)) {
    if (val && typeof val === "object") {
      collectObjectsByKey(val, targetKey, out, depth + 1);
    }
  }
  return out;
}

function parseYouTubeHtmlPlaylist(
  html: string,
  playlistId: string,
): {
  playlist: ServerPlaylistDetails | null;
  items: ServerPlaylistItem[];
} {
  const data = parseYtInitialDataFromHtml(html);
  if (!data) {
    return { playlist: null, items: [] };
  }

  let renderers = collectObjectsByKey(data, "playlistVideoRenderer");
  if (renderers.length === 0) {
    renderers = collectObjectsByKey(data, "playlistPanelVideoRenderer");
  }
  const seen = new Set<string>();
  const items: ServerPlaylistItem[] = [];

  for (const renderer of renderers) {
    const videoId = typeof renderer.videoId === "string" ? renderer.videoId.trim() : "";
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const title = extractTextFromRuns(renderer.title).trim() || "Untitled lecture";
    if (title === "[Private video]" || title === "[Deleted video]") continue;

    const duration = extractTextFromRuns(renderer.lengthText).trim();
    const channelTitle = extractTextFromRuns(renderer.shortBylineText).trim() || undefined;
    const thumbList = (renderer.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)
      ?.thumbnails;
    const bestThumb =
      thumbList?.[thumbList.length - 1]?.url ||
      thumbList?.[0]?.url ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    items.push({
      id: videoId,
      title,
      duration,
      thumbnail: bestThumb,
      channelTitle,
      position: items.length,
    });
  }

  const metadata = collectObjectsByKey(data, "playlistMetadataRenderer")[0];
  const header = collectObjectsByKey(data, "playlistHeaderRenderer")[0];

  const metaTitle =
    (typeof metadata?.title === "string" ? metadata.title : "") ||
    extractTextFromRuns(header?.title) ||
    "Course Playlist";

  const metaDescription =
    (typeof metadata?.description === "string" ? metadata.description : "") ||
    extractTextFromRuns(header?.descriptionText) ||
    "";

  const channelTitle = extractTextFromRuns(header?.ownerText) || items[0]?.channelTitle || "";

  let itemCount = items.length;
  const numVideosText = extractTextFromRuns(header?.numVideosText);
  const countMatch = /([\d,]+)/.exec(numVideosText);
  if (countMatch?.[1]) {
    const parsedCount = Number(countMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsedCount) && parsedCount > itemCount) {
      itemCount = parsedCount;
    }
  }

  const playlist: ServerPlaylistDetails | null =
    items.length > 0 || metaTitle !== "Course Playlist"
      ? {
          id: playlistId,
          title: metaTitle,
          description: metaDescription,
          channelTitle,
          itemCount,
          thumbnail: items[0]?.thumbnail || "",
        }
      : null;

  return { playlist, items };
}

function parseYouTubeRssFeed(xml: string): {
  playlistTitle?: string;
  channelTitle?: string;
  items: ServerPlaylistItem[];
} {
  const items: ServerPlaylistItem[] = [];

  const feedTitleMatch = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(xml);
  const playlistTitle = feedTitleMatch ? decodeXmlEntities(feedTitleMatch[1].trim()) : undefined;

  const authorMatch =
    /<author>[\s\S]*?<name>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/name>[\s\S]*?<\/author>/i.exec(
      xml,
    );
  const channelTitle = authorMatch ? decodeXmlEntities(authorMatch[1].trim()) : undefined;

  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let entryMatch: RegExpExecArray | null;
  let position = 0;

  while ((entryMatch = entryRegex.exec(xml)) !== null) {
    const entryXml = entryMatch[1];
    const idMatch = /<yt:videoId>(.*?)<\/yt:videoId>/i.exec(entryXml);
    const videoId = idMatch ? idMatch[1].trim() : "";
    if (!videoId) continue;

    const titleMatch = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(entryXml);
    const title = titleMatch ? decodeXmlEntities(titleMatch[1].trim()) : "Untitled video";

    const entryAuthorMatch =
      /<author>[\s\S]*?<name>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/name>[\s\S]*?<\/author>/i.exec(
        entryXml,
      );
    const itemChannel = entryAuthorMatch
      ? decodeXmlEntities(entryAuthorMatch[1].trim())
      : channelTitle;

    const thumbMatch = /<media:thumbnail[^>]*url=["'](.*?)["']/i.exec(entryXml);
    const thumbUrl = thumbMatch
      ? thumbMatch[1].trim()
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    items.push({
      id: videoId,
      title,
      thumbnail: thumbUrl,
      duration: "",
      channelTitle: itemChannel,
      position: position++,
    });
  }

  return { playlistTitle, channelTitle, items };
}

function normalizePlaylistIdInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("list=") || trimmed.startsWith("http") || trimmed.includes("youtube.")) {
    try {
      const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
      const list = parsed.searchParams.get("list")?.trim();
      if (list) return list.split("&")[0] || list;
    } catch {
      const match = /[?&]list=([^&#]+)/.exec(trimmed);
      if (match?.[1]) return match[1].trim();
    }
  }
  return trimmed.split("&")[0] || trimmed;
}

export async function fetchYouTubePlaylistServer(
  rawPlaylistId: string,
  fetchAll = true,
): Promise<ServerPlaylistResponse> {
  const playlistId = normalizePlaylistIdInput(rawPlaylistId);
  if (!playlistId || !/^[\w-]{4,128}$/.test(playlistId)) {
    return {
      playlist: null,
      items: [],
      error: "A valid YouTube playlist ID is required.",
    };
  }

  const cacheKey = `${playlistId}:${fetchAll ? "all" : "head"}`;
  const cached = playlistCache.get(cacheKey);
  if (
    cached &&
    cached.payload.items.length > 0 &&
    Date.now() - cached.fetchedAt < PLAYLIST_CACHE_TTL_MS
  ) {
    return cached.payload;
  }

  const key = getYouTubeApiKey();
  let playlistMeta: ServerPlaylistDetails | null = null;
  let apiErrorMessage: string | null = null;

  // Tier 1: Official YouTube Data API v3 (if key has YouTube Data API enabled)
  if (key) {
    try {
      const plUrl = new URL("https://www.googleapis.com/youtube/v3/playlists");
      plUrl.searchParams.set("part", "snippet,contentDetails");
      plUrl.searchParams.set("id", playlistId);
      plUrl.searchParams.set("key", key);

      const plRes = await fetch(plUrl);
      if (plRes.ok) {
        const plJson = (await plRes.json()) as {
          items?: Array<{
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              thumbnails?: Record<string, { url?: string }>;
            };
            contentDetails?: { itemCount?: number };
          }>;
        };

        const pItem = plJson.items?.[0];
        if (pItem?.snippet) {
          const thumbs = pItem.snippet.thumbnails || {};
          const bestThumb =
            thumbs["maxres"]?.url ||
            thumbs["standard"]?.url ||
            thumbs["high"]?.url ||
            thumbs["medium"]?.url ||
            thumbs["default"]?.url ||
            "";

          playlistMeta = {
            id: playlistId,
            title: pItem.snippet.title ?? "Course Playlist",
            description: pItem.snippet.description ?? "",
            channelTitle: pItem.snippet.channelTitle ?? "",
            itemCount: pItem.contentDetails?.itemCount ?? 0,
            thumbnail: bestThumb,
          };
        }
      } else {
        const errBody = (await plRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        apiErrorMessage = errBody?.error?.message || null;
      }

      const rawItems: ServerPlaylistItem[] = [];
      let pageToken: string | undefined;
      let pageCount = 0;
      const maxPages = fetchAll ? 20 : 1;

      while (pageCount < maxPages) {
        pageCount++;
        const listUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
        listUrl.searchParams.set("part", "snippet,contentDetails");
        listUrl.searchParams.set("maxResults", "50");
        listUrl.searchParams.set("playlistId", playlistId);
        listUrl.searchParams.set("key", key);
        if (pageToken) listUrl.searchParams.set("pageToken", pageToken);

        const listRes = await fetch(listUrl);
        if (!listRes.ok) break;

        const listJson = (await listRes.json()) as {
          nextPageToken?: string;
          items?: Array<{
            snippet?: {
              title?: string;
              channelTitle?: string;
              position?: number;
              thumbnails?: Record<string, { url?: string }>;
            };
            contentDetails?: { videoId?: string };
          }>;
        };

        for (const item of listJson.items ?? []) {
          const videoId = item.contentDetails?.videoId ?? "";
          const title = item.snippet?.title ?? "Untitled lecture";
          if (!videoId || title === "Private video" || title === "Deleted video") continue;
          const thumbs = item.snippet?.thumbnails || {};
          const thumbUrl =
            thumbs["maxres"]?.url ||
            thumbs["standard"]?.url ||
            thumbs["high"]?.url ||
            thumbs["medium"]?.url ||
            thumbs["default"]?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

          rawItems.push({
            id: videoId,
            title,
            thumbnail: thumbUrl,
            duration: "",
            channelTitle: item.snippet?.channelTitle,
            position: item.snippet?.position ?? rawItems.length,
          });
        }

        if (listJson.nextPageToken && fetchAll) {
          pageToken = listJson.nextPageToken;
        } else {
          break;
        }
      }

      if (rawItems.length > 0) {
        const durations = new Map<string, string>();
        for (let i = 0; i < rawItems.length; i += 50) {
          const chunk = rawItems.slice(i, i + 50).map((v) => v.id);
          const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
          videosUrl.searchParams.set("part", "contentDetails");
          videosUrl.searchParams.set("id", chunk.join(","));
          videosUrl.searchParams.set("key", key);
          const videosRes = await fetch(videosUrl);
          if (videosRes.ok) {
            const videosJson = (await videosRes.json()) as {
              items?: Array<{ id?: string; contentDetails?: { duration?: string } }>;
            };
            for (const v of videosJson.items ?? []) {
              if (v.id && v.contentDetails?.duration) {
                durations.set(v.id, parseIsoDuration(v.contentDetails.duration));
              }
            }
          }
        }

        const formattedItems = rawItems.map((item, idx) => ({
          ...item,
          duration: durations.get(item.id) ?? "",
          position: item.position ?? idx,
        }));

        const finalMeta: ServerPlaylistDetails = playlistMeta
          ? {
              ...playlistMeta,
              thumbnail: playlistMeta.thumbnail || formattedItems[0]?.thumbnail || "",
              itemCount: playlistMeta.itemCount || formattedItems.length,
            }
          : {
              id: playlistId,
              title: "Course Playlist",
              description: "",
              channelTitle: formattedItems[0]?.channelTitle || "",
              itemCount: formattedItems.length,
              thumbnail: formattedItems[0]?.thumbnail || "",
            };

        const result: ServerPlaylistResponse = {
          playlist: finalMeta,
          items: formattedItems,
          error: null,
        };
        playlistCache.set(cacheKey, { payload: result, fetchedAt: Date.now() });
        return result;
      }
    } catch {
      // fall through cleanly to HTML/RSS tiers
    }
  }

  // Tier 2: YouTube Public Playlist HTML ytInitialData parser (no API key needed, returns up to 100 items with durations)
  try {
    const htmlRes = await fetch(
      `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          Cookie: "CONSENT=PENDING+987; SOCS=CAI",
        },
      },
    );

    if (htmlRes.ok) {
      const htmlText = await htmlRes.text();
      const parsed = parseYouTubeHtmlPlaylist(htmlText, playlistId);
      if (parsed.items.length > 0) {
        const result: ServerPlaylistResponse = {
          playlist: parsed.playlist || {
            id: playlistId,
            title: "Course Playlist",
            description: "",
            channelTitle: parsed.items[0]?.channelTitle || "",
            itemCount: parsed.items.length,
            thumbnail: parsed.items[0]?.thumbnail || "",
          },
          items: parsed.items,
          error: null,
        };
        playlistCache.set(cacheKey, { payload: result, fetchedAt: Date.now() });
        return result;
      }
    }
  } catch {
    // fall through to RSS tier
  }

  // Tier 3: Public YouTube Atom/RSS Feed
  try {
    const rssRes = await fetch(
      `https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; AtheneumScholar/1.0)",
          Accept: "application/atom+xml,application/xml,text/xml",
        },
      },
    );

    if (rssRes.ok) {
      const xmlText = await rssRes.text();
      const { playlistTitle, channelTitle, items: rssItems } = parseYouTubeRssFeed(xmlText);
      if (rssItems.length > 0) {
        const result: ServerPlaylistResponse = {
          playlist: {
            id: playlistId,
            title: playlistTitle || playlistMeta?.title || "Course Playlist",
            description: playlistMeta?.description || "",
            channelTitle:
              channelTitle || playlistMeta?.channelTitle || rssItems[0]?.channelTitle || "",
            itemCount: rssItems.length,
            thumbnail: rssItems[0]?.thumbnail || "",
          },
          items: rssItems,
          error: null,
        };
        playlistCache.set(cacheKey, { payload: result, fetchedAt: Date.now() });
        return result;
      }
    }
  } catch {
    // fall through to oEmbed tier
  }

  // Tier 4: YouTube oEmbed Metadata Fallback
  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/playlist?list=${playlistId}&format=json`,
    );
    if (oembedRes.ok) {
      const oembedData = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      return {
        playlist: {
          id: playlistId,
          title: oembedData.title || "YouTube Playlist",
          description: "",
          channelTitle: oembedData.author_name || "",
          itemCount: 0,
          thumbnail: oembedData.thumbnail_url || "",
        },
        items: [],
        error:
          apiErrorMessage ||
          "Unable to index individual videos for this playlist (it may be unlisted or private). Direct video playback is still supported.",
      };
    }
  } catch {
    // ignore
  }

  return {
    playlist: {
      id: playlistId,
      title: "YouTube Playlist",
      description: "",
      channelTitle: "",
      itemCount: 0,
      thumbnail: "",
    },
    items: [],
    error:
      apiErrorMessage ||
      "Could not load video playlist items from YouTube. Please verify the playlist link is public.",
  };
}

export async function fetchYouTubeVideoServer(
  rawVideoId: string,
): Promise<ServerVideoDetailsResponse> {
  const videoId = rawVideoId.trim();
  if (!videoId || !/^[\w-]{6,32}$/.test(videoId)) {
    return {
      id: videoId,
      title: "YouTube Video",
      description: "",
      channelTitle: "",
      duration: "",
      thumbnail: "",
      success: false,
    };
  }

  const key = getYouTubeApiKey();
  if (key) {
    try {
      const url = new URL("https://www.googleapis.com/youtube/v3/videos");
      url.searchParams.set("part", "snippet,contentDetails");
      url.searchParams.set("id", videoId);
      url.searchParams.set("key", key);
      const res = await fetch(url);
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              thumbnails?: Record<string, { url?: string }>;
            };
            contentDetails?: { duration?: string };
          }>;
        };
        const item = json.items?.[0];
        if (item?.snippet) {
          const thumbs = item.snippet.thumbnails || {};
          const thumbUrl =
            thumbs["maxres"]?.url ||
            thumbs["standard"]?.url ||
            thumbs["high"]?.url ||
            thumbs["medium"]?.url ||
            thumbs["default"]?.url ||
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
          return {
            id: videoId,
            title: item.snippet.title ?? "YouTube Video",
            description: item.snippet.description ?? "",
            channelTitle: item.snippet.channelTitle ?? "",
            duration: item.contentDetails?.duration
              ? parseIsoDuration(item.contentDetails.duration)
              : "",
            thumbnail: thumbUrl,
            success: true,
          };
        }
      }
    } catch {
      // fall through
    }
  }

  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
    );
    if (oembedRes.ok) {
      const oembedData = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      return {
        id: videoId,
        title: oembedData.title || "YouTube Video",
        description: "",
        channelTitle: oembedData.author_name || "",
        duration: "",
        thumbnail: oembedData.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        success: true,
      };
    }
  } catch {
    // ignore
  }

  return {
    id: videoId,
    title: "YouTube Video",
    description: "",
    channelTitle: "",
    duration: "",
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    success: false,
  };
}
