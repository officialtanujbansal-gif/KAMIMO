import { createServerFn } from "@tanstack/react-start";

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

function parseIsoDuration(iso: string): string {
  const match = /^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!match) return "";
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

const DEFAULT_YOUTUBE_API_KEY = "AIzaSyA9YqGAIg1EUDV0DCvbM_9WURG8oWvjqqA";

function getYouTubeApiKey(): string {
  return (
    process.env["YOUTUBE_API_KEY"] ||
    process.env["GOOGLE_API_KEY"] ||
    process.env["VITE_YOUTUBE_API_KEY"] ||
    process.env["VITE_GOOGLE_API_KEY"] ||
    process.env["GEMINI_API_KEY"] ||
    DEFAULT_YOUTUBE_API_KEY
  );
}

/**
 * Parses YouTube's public RSS/Atom XML feed for a playlist.
 * Returns playlist metadata and extracted video items without requiring an API key.
 */
function parseYouTubeRssFeed(
  xml: string,
  playlistId: string,
): {
  playlistTitle?: string;
  channelTitle?: string;
  items: PlaylistItem[];
} {
  const items: PlaylistItem[] = [];

  // Extract feed title
  const feedTitleMatch = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(xml);
  const playlistTitle = feedTitleMatch ? feedTitleMatch[1].trim() : undefined;

  // Extract feed author/channel
  const authorMatch =
    /<author>[\s\S]*?<name>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/name>[\s\S]*?<\/author>/i.exec(
      xml,
    );
  const channelTitle = authorMatch ? authorMatch[1].trim() : undefined;

  // Match all <entry> tags
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let entryMatch: RegExpExecArray | null;
  let position = 0;

  while ((entryMatch = entryRegex.exec(xml)) !== null) {
    const entryXml = entryMatch[1];

    // Extract videoId
    const idMatch = /<yt:videoId>(.*?)<\/yt:videoId>/i.exec(entryXml);
    const videoId = idMatch ? idMatch[1].trim() : "";
    if (!videoId) continue;

    // Extract title
    const titleMatch = /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i.exec(entryXml);
    const title = titleMatch ? titleMatch[1].trim() : "Untitled video";

    // Extract author/channel
    const entryAuthorMatch =
      /<author>[\s\S]*?<name>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/name>[\s\S]*?<\/author>/i.exec(
        entryXml,
      );
    const itemChannel = entryAuthorMatch ? entryAuthorMatch[1].trim() : channelTitle;

    // Extract thumbnail
    const thumbMatch = /<media:thumbnail[^>]*url=["'](.*?)["']/i.exec(entryXml);
    const thumbUrl = thumbMatch
      ? thumbMatch[1].trim()
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    items.push({
      id: videoId,
      title: title
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'"),
      thumbnail: thumbUrl,
      duration: "",
      channelTitle: itemChannel,
      position: position++,
    });
  }

  return { playlistTitle, channelTitle, items };
}

/** Fetches full playlist metadata and all video items using YouTube Data API with RSS and oEmbed fallbacks. */
export const fetchPlaylistItems = createServerFn({ method: "POST" })
  .inputValidator((data: { playlistId: string; fetchAll?: boolean }) => {
    const cleanId = (data?.playlistId || "").trim();
    if (!cleanId || !/^[\w-]{4,64}$/.test(cleanId)) {
      throw new Error("A valid YouTube playlist id is required.");
    }
    return { playlistId: cleanId, fetchAll: data.fetchAll ?? true };
  })
  .handler(async ({ data }): Promise<PlaylistResponse> => {
    const key = getYouTubeApiKey();
    const playlistId = data.playlistId;

    let playlistMeta: PlaylistDetails | null = null;
    const allRawItems: Array<{
      id: string;
      title: string;
      thumbnail: string;
      channelTitle?: string;
      position?: number;
    }> = [];

    let apiErrorMessage: string | null = null;

    // ==========================================
    // Tier 1: YouTube Data API v3 (if key available)
    // ==========================================
    if (key) {
      // 1. Fetch Playlist details (Title, Thumbnail, Channel, ItemCount)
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
              `https://i.ytimg.com/vi/${playlistId}/hqdefault.jpg`;

            playlistMeta = {
              id: playlistId,
              title: pItem.snippet.title ?? "Playlist",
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
          apiErrorMessage =
            errBody?.error?.message || `YouTube API responded with HTTP ${plRes.status}`;
          console.warn("[YouTube API Error] Playlists:", apiErrorMessage);
        }
      } catch (err) {
        console.warn("[YouTube API] Playlist metadata fetch note:", err);
      }

      // 2. Fetch full playlist items with pagination (up to 30 pages = 1500 items max)
      try {
        let pageToken: string | undefined = undefined;
        let pageCount = 0;
        const maxPages = data.fetchAll ? 30 : 1;

        while (pageCount < maxPages) {
          pageCount++;
          const listUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
          listUrl.searchParams.set("part", "snippet,contentDetails");
          listUrl.searchParams.set("maxResults", "50");
          listUrl.searchParams.set("playlistId", playlistId);
          listUrl.searchParams.set("key", key);
          if (pageToken) {
            listUrl.searchParams.set("pageToken", pageToken);
          }

          const listRes = await fetch(listUrl);
          if (!listRes.ok) {
            const errBody = (await listRes.json().catch(() => null)) as {
              error?: { message?: string };
            } | null;
            if (!apiErrorMessage && errBody?.error?.message) {
              apiErrorMessage = errBody.error.message;
            }
            break;
          }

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

          const pageItems = (listJson.items ?? [])
            .map((item) => {
              const thumbs = item.snippet?.thumbnails || {};
              const thumbUrl =
                thumbs["maxres"]?.url ||
                thumbs["standard"]?.url ||
                thumbs["high"]?.url ||
                thumbs["medium"]?.url ||
                thumbs["default"]?.url ||
                "";

              return {
                id: item.contentDetails?.videoId ?? "",
                title: item.snippet?.title ?? "Untitled video",
                thumbnail: thumbUrl,
                channelTitle: item.snippet?.channelTitle,
                position: item.snippet?.position,
              };
            })
            .filter(
              (item) => item.id && item.title !== "Private video" && item.title !== "Deleted video",
            );

          allRawItems.push(...pageItems);

          if (listJson.nextPageToken && data.fetchAll) {
            pageToken = listJson.nextPageToken;
          } else {
            break;
          }
        }
      } catch (err) {
        console.warn("[YouTube API] Playlist items fetch note:", err);
      }

      // 3. Batch fetch duration for retrieved items (50 at a time)
      const durations = new Map<string, string>();
      if (allRawItems.length > 0) {
        const videoIds = allRawItems.map((v) => v.id);
        const chunkSize = 50;

        for (let i = 0; i < videoIds.length; i += chunkSize) {
          const chunk = videoIds.slice(i, i + chunkSize);
          try {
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
          } catch (chunkErr) {
            console.warn("[YouTube API] Batch durations note:", chunkErr);
          }
        }

        const formattedItems: PlaylistItem[] = allRawItems.map((v, index) => ({
          id: v.id,
          title: v.title,
          thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
          duration: durations.get(v.id) ?? "",
          channelTitle: v.channelTitle,
          position: v.position ?? index,
        }));

        if (playlistMeta && !playlistMeta.thumbnail && formattedItems[0]) {
          playlistMeta.thumbnail = formattedItems[0].thumbnail;
        }

        return {
          playlist: playlistMeta || {
            id: playlistId,
            title: "Course Playlist",
            description: "",
            channelTitle: formattedItems[0]?.channelTitle || "",
            itemCount: formattedItems.length,
            thumbnail:
              formattedItems[0]?.thumbnail ||
              `https://i.ytimg.com/vi/${formattedItems[0]?.id}/hqdefault.jpg`,
          },
          items: formattedItems,
          error: null,
        };
      }
    }

    // ==========================================
    // Tier 2: Public YouTube RSS / Atom Feed Fallback
    // ==========================================
    try {
      const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`;
      const rssRes = await fetch(rssUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; AtheneumScholar/1.0)",
          Accept: "application/atom+xml,application/xml,text/xml",
        },
      });

      if (rssRes.ok) {
        const xmlText = await rssRes.text();
        const {
          playlistTitle,
          channelTitle,
          items: rssItems,
        } = parseYouTubeRssFeed(xmlText, playlistId);

        if (rssItems.length > 0) {
          const fallbackMeta: PlaylistDetails = {
            id: playlistId,
            title: playlistTitle || playlistMeta?.title || "Course Playlist",
            description: "",
            channelTitle:
              channelTitle || playlistMeta?.channelTitle || rssItems[0]?.channelTitle || "",
            itemCount: rssItems.length,
            thumbnail:
              rssItems[0]?.thumbnail || `https://i.ytimg.com/vi/${rssItems[0]?.id}/hqdefault.jpg`,
          };

          return {
            playlist: fallbackMeta,
            items: rssItems,
            error: null,
          };
        }
      }
    } catch {
      // Graceful fallback to oEmbed tier
    }

    // ==========================================
    // Tier 3: oEmbed Basic Metadata Fallback
    // ==========================================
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

        const fallbackPlaylist: PlaylistDetails = {
          id: playlistId,
          title: oembedData.title || "YouTube Playlist",
          description: "",
          channelTitle: oembedData.author_name || "",
          itemCount: 0,
          thumbnail:
            oembedData.thumbnail_url ||
            `https://i.ytimg.com/vi/playlist_${playlistId}/hqdefault.jpg`,
        };

        return {
          playlist: fallbackPlaylist,
          items: [],
          error:
            apiErrorMessage ||
            "Unable to index individual videos for this playlist (it may be unlisted or restricted). Direct video streaming is fully supported in the player.",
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
        thumbnail: `https://i.ytimg.com/vi/${playlistId}/hqdefault.jpg`,
      },
      items: [],
      error:
        apiErrorMessage ||
        "Could not load video playlist items from YouTube. Please check the link or stream directly.",
    };
  });

/** Fetches single video metadata (title, channel, duration, thumbnail) with oEmbed fallback */
export const fetchVideoDetails = createServerFn({ method: "POST" })
  .inputValidator((data: { videoId: string }) => {
    const cleanId = (data?.videoId || "").trim();
    if (!cleanId || !/^[\w-]{6,32}$/.test(cleanId)) {
      throw new Error("A valid YouTube video ID is required.");
    }
    return { videoId: cleanId };
  })
  .handler(async ({ data }): Promise<VideoDetailsResponse> => {
    const key = getYouTubeApiKey();
    const videoId = data.videoId;

    // 1. Try YouTube Data API v3 if key exists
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
      } catch (err) {
        console.warn("[YouTube Video API] fetch note:", err);
      }
    }

    // 2. Try oEmbed fallback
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

    // 3. Static fallback
    return {
      id: videoId,
      title: "YouTube Video",
      description: "",
      channelTitle: "",
      duration: "",
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      success: false,
    };
  });

/**
 * Robust client-safe wrapper for fetching playlist data.
 * Guarantees that a valid PlaylistResponse is always returned (never undefined or null)
 * to satisfy TanStack Query runtime invariants.
 */
export async function getPlaylistItems(
  playlistId: string | null | undefined,
  fetchAll: boolean = true,
): Promise<PlaylistResponse> {
  const cleanId = (playlistId || "").trim();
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
      thumbnail: `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
    },
    items: [],
    error: null,
  };

  try {
    const res = await fetchPlaylistItems({ data: { playlistId: cleanId, fetchAll } });
    if (res && (res.playlist !== undefined || Array.isArray(res.items))) {
      // If server successfully fetched items, return immediately
      if (Array.isArray(res.items) && res.items.length > 0) {
        return {
          playlist: res.playlist ?? fallback.playlist,
          items: res.items,
          error: null,
        };
      }
      // If server returned 0 items but had a specific error/playlist
      if (res.error || res.playlist) {
        fallback.error = res.error;
        if (res.playlist) fallback.playlist = res.playlist;
      }
    }
  } catch (err) {
    console.warn(`[Playlist] ServerFn note for ${cleanId}:`, err);
    fallback.error = "Connection to server playlist service failed. Attempting direct sync…";
  }

  // Client-side Direct YouTube Data API v3 fallback if browser has direct connectivity
  try {
    const clientKey = DEFAULT_YOUTUBE_API_KEY;

    // 1. Optionally get playlist metadata
    let directMeta: PlaylistDetails | null = null;
    try {
      const plUrl = new URL("https://www.googleapis.com/youtube/v3/playlists");
      plUrl.searchParams.set("part", "snippet,contentDetails");
      plUrl.searchParams.set("id", cleanId);
      plUrl.searchParams.set("key", clientKey);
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
        const p0 = plJson.items?.[0];
        if (p0?.snippet) {
          const thumbs = p0.snippet.thumbnails || {};
          directMeta = {
            id: cleanId,
            title: p0.snippet.title ?? fallback.playlist?.title ?? "Course Playlist",
            description: p0.snippet.description ?? "",
            channelTitle: p0.snippet.channelTitle ?? "",
            itemCount: p0.contentDetails?.itemCount ?? 0,
            thumbnail:
              thumbs["maxres"]?.url ||
              thumbs["standard"]?.url ||
              thumbs["high"]?.url ||
              thumbs["medium"]?.url ||
              thumbs["default"]?.url ||
              `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
          };
        }
      }
    } catch {
      // ignore metadata error
    }

    // 2. Fetch all playlist items across pages (up to 30 pages = 1500 items max)
    const directItems: PlaylistItem[] = [];
    let pageToken: string | undefined = undefined;
    let pageCount = 0;

    while (pageCount < 30) {
      pageCount++;
      const directUrl = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
      directUrl.searchParams.set("part", "snippet,contentDetails");
      directUrl.searchParams.set("maxResults", "50");
      directUrl.searchParams.set("playlistId", cleanId);
      directUrl.searchParams.set("key", clientKey);
      if (pageToken) {
        directUrl.searchParams.set("pageToken", pageToken);
      }

      const directRes = await fetch(directUrl);
      if (!directRes.ok) break;

      const directJson = (await directRes.json()) as {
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

      const pageItems = (directJson.items ?? [])
        .map((item, idx) => {
          const thumbs = item.snippet?.thumbnails || {};
          const thumbUrl =
            thumbs["maxres"]?.url ||
            thumbs["standard"]?.url ||
            thumbs["high"]?.url ||
            thumbs["medium"]?.url ||
            thumbs["default"]?.url ||
            `https://i.ytimg.com/vi/${item.contentDetails?.videoId}/hqdefault.jpg`;

          return {
            id: item.contentDetails?.videoId ?? "",
            title: item.snippet?.title ?? "Untitled video",
            thumbnail: thumbUrl,
            channelTitle: item.snippet?.channelTitle,
            position: item.snippet?.position ?? directItems.length + idx,
            duration: "",
          };
        })
        .filter(
          (item) => item.id && item.title !== "Private video" && item.title !== "Deleted video",
        );

      directItems.push(...pageItems);

      if (directJson.nextPageToken) {
        pageToken = directJson.nextPageToken;
      } else {
        break;
      }
    }

    if (directItems.length > 0) {
      // 3. Batch fetch duration for retrieved items (50 at a time)
      const durations = new Map<string, string>();
      const videoIds = directItems.map((v) => v.id);
      const chunkSize = 50;

      for (let i = 0; i < videoIds.length; i += chunkSize) {
        const chunk = videoIds.slice(i, i + chunkSize);
        try {
          const videosUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
          videosUrl.searchParams.set("part", "contentDetails");
          videosUrl.searchParams.set("id", chunk.join(","));
          videosUrl.searchParams.set("key", clientKey);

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
        } catch {
          // ignore duration chunk failure
        }
      }

      const formattedDirect = directItems.map((item) => ({
        ...item,
        duration: durations.get(item.id) ?? "",
      }));

      return {
        playlist: directMeta || {
          id: cleanId,
          title: fallback.playlist?.title || "Course Playlist",
          description: "",
          channelTitle: formattedDirect[0]?.channelTitle || "",
          itemCount: formattedDirect.length,
          thumbnail: formattedDirect[0]?.thumbnail || fallback.playlist!.thumbnail,
        },
        items: formattedDirect,
        error: null,
      };
    }
  } catch {
    // ignore client-side direct fetch errors
  }

  // Client-side oEmbed fallback
  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/playlist?list=${cleanId}&format=json`,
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
          thumbnail: data.thumbnail_url || fallback.playlist!.thumbnail,
        },
        items: [],
        error:
          fallback.error ||
          "Could not load video index from YouTube for this playlist (it may be unlisted or restricted). Embedded playback is still active.",
      };
    }
  } catch {
    // ignore
  }

  return fallback;
}

/**
 * Robust client-safe wrapper for fetching video details.
 * Guarantees that a valid VideoDetailsResponse is always returned.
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
    thumbnail: `https://i.ytimg.com/vi/${cleanId}/hqdefault.jpg`,
    success: false,
  };
  if (!cleanId) return fallback;

  try {
    const res = await fetchVideoDetails({ data: { videoId: cleanId } });
    if (res && res.title !== undefined) {
      return res;
    }
  } catch (err) {
    console.warn(`[VideoDetails] ServerFn note for ${cleanId}:`, err);
  }

  return fallback;
}
