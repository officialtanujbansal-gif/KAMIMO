import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, Disc3, Pause, Play, SkipForward } from "lucide-react";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { soundscapes } from "@/lib/ambientSoundscapes";
import { parseYouTubeUrl } from "@/lib/youtube";
import { FocusMusicModal } from "@/components/FocusMusicModal";
import { KamimoMiniPlayerCard } from "@/components/KamimoMiniPlayerCard";
import {
  AMBIENT_TRACKS,
  FALLBACK_TRACKS,
  formatPlaybackTime,
  GlobalMusicContext,
  parseDurationToMs,
  type AmbientId,
  type GlobalMusicContextValue,
  type MusicFilter,
  type MusicModalTab,
  type MusicTrack,
  type PlayerVisualMode,
  type RepeatMode,
  type TrackLyricsState,
} from "@/lib/musicContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const MUSIC_VOLUME_KEY = "atheneum_music_volume_v1";
const MUSIC_SHUFFLE_KEY = "atheneum_music_shuffle_v1";
const MUSIC_REPEAT_KEY = "atheneum_music_repeat_v1";
const MUSIC_LIKED_KEY = "atheneum_music_liked_v1";
const MUSIC_VISUAL_KEY = "atheneum_music_visual_v1";

function readStoredNumber(key: string, fallback: number): number {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? Number(raw) : Number.NaN;
    return Number.isFinite(num) && num >= 0 && num <= 1 ? num : fallback;
  } catch {
    return fallback;
  }
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function readStoredRepeat(): RepeatMode {
  if (typeof window === "undefined") return "off";
  try {
    const raw = localStorage.getItem(MUSIC_REPEAT_KEY);
    if (raw === "all" || raw === "one" || raw === "off") return raw;
  } catch {
    // ignore
  }
  return "off";
}

function readStoredVisualMode(): PlayerVisualMode {
  if (typeof window === "undefined") return "art";
  try {
    const raw = localStorage.getItem(MUSIC_VISUAL_KEY);
    if (raw === "video" || raw === "art") return raw;
  } catch {
    // ignore
  }
  return "art";
}

function readStoredLikedTracks(): MusicTrack[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(MUSIC_LIKED_KEY);
    const parsed = raw ? (JSON.parse(raw) as MusicTrack[]) : [];
    return Array.isArray(parsed) ? parsed.filter((t) => Boolean(t?.id && t?.title)) : [];
  } catch {
    return [];
  }
}

function getEmbedOriginParam(): string {
  if (typeof window === "undefined") return "";
  return `&origin=${encodeURIComponent(window.location.origin)}`;
}

function buildEmbedUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const yt = parseYouTubeUrl(trimmed);
  if (yt?.videoId) {
    return `https://www.youtube.com/embed/${encodeURIComponent(yt.videoId)}?autoplay=1&rel=0&enablejsapi=1${getEmbedOriginParam()}`;
  }
  if (yt?.playlistId) {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(yt.playlistId)}&autoplay=1&rel=0&enablejsapi=1${getEmbedOriginParam()}`;
  }
  if (trimmed.includes("open.spotify.com/")) {
    const clean = trimmed.split("?")[0]!;
    return clean.includes("/embed/")
      ? clean
      : clean.replace("open.spotify.com/", "open.spotify.com/embed/");
  }
  if (trimmed.includes("soundcloud.com/")) {
    return `https://w.soundcloud.com/player/?url=${encodeURIComponent(trimmed)}&color=%23fa243c&auto_play=true`;
  }
  return null;
}

function trackToEmbedUrl(track: MusicTrack): string {
  if (track.type === "playlist") {
    return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(track.id)}&autoplay=1&rel=0&enablejsapi=1${getEmbedOriginParam()}`;
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(track.id)}?autoplay=1&rel=0&enablejsapi=1${getEmbedOriginParam()}`;
}

export function GlobalMusicProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [miniExpanded, setMiniExpanded] = useState(true);
  const [pillPinned, setPillPinned] = useState(false);
  const [tab, setTab] = useState<MusicModalTab>("ytmusic");
  const [activeAmbient, setActiveAmbient] = useState<Set<AmbientId>>(new Set());
  const [volume, setVolume] = useState<number>(() => readStoredNumber(MUSIC_VOLUME_KEY, 0.55));
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState<boolean>(() =>
    readStoredBoolean(MUSIC_SHUFFLE_KEY, false),
  );
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(() => readStoredRepeat());
  const [likedTracks, setLikedTracks] = useState<MusicTrack[]>(() => readStoredLikedTracks());
  const [playerVisualMode, setPlayerVisualModeState] = useState<PlayerVisualMode>(() =>
    readStoredVisualMode(),
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<MusicFilter>("songs");
  const [results, setResults] = useState<MusicTrack[]>(FALLBACK_TRACKS);
  const [sourceLabel, setSourceLabel] = useState<"ytmusic" | "youtube" | "curated">("curated");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearchedOnce, setHasSearchedOnce] = useState(false);
  const [activeTrack, setActiveTrack] = useState<MusicTrack | null>(null);
  const [queue, setQueue] = useState<MusicTrack[]>(FALLBACK_TRACKS);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState("");
  const [isPaused, setIsPaused] = useState(false);

  const [dockPanel, setDockPanel] = useState<"none" | "upnext" | "lyrics">("none");
  const [upNextTracks, setUpNextTracks] = useState<MusicTrack[]>([]);
  const [lyricsData, setLyricsData] = useState<TrackLyricsState>({
    source: "none",
    plain: "",
    synced: [],
  });
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsRetrySeq, setDetailsRetrySeq] = useState(0);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [playbackTimeMs, setPlaybackTimeMs] = useState(0);
  const [reportedDurationMs, setReportedDurationMs] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const lastSearchRef = useRef<{ q: string; filter: MusicFilter }>({
    q: "lofi study beats",
    filter: "songs",
  });
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const recentPlayedIdsRef = useRef<string[]>([]);
  const trackSessionSeqRef = useRef<number>(0);
  const endedHandledSeqRef = useRef<number>(-1);
  const activeTrackRef = useRef<MusicTrack | null>(null);
  const queueRef = useRef<MusicTrack[]>(FALLBACK_TRACKS);
  const upNextRef = useRef<MusicTrack[]>([]);
  const autoPlayNextRef = useRef<boolean>(true);
  const shuffleRef = useRef<boolean>(shuffle);
  const repeatModeRef = useRef<RepeatMode>(repeatMode);
  const volumeRef = useRef<number>(volume);
  const mutedRef = useRef<boolean>(muted);
  const playbackTimeMsRef = useRef<number>(playbackTimeMs);
  const baseDocTitleRef = useRef<string | null>(null);

  activeTrackRef.current = activeTrack;
  queueRef.current = queue;
  upNextRef.current = upNextTracks;
  autoPlayNextRef.current = autoPlayNext;
  shuffleRef.current = shuffle;
  repeatModeRef.current = repeatMode;
  volumeRef.current = volume;
  mutedRef.current = muted;
  playbackTimeMsRef.current = playbackTimeMs;

  const playerEmbedUrl = useMemo(() => {
    if (activeTrack) return trackToEmbedUrl(activeTrack);
    return activeStreamUrl;
  }, [activeTrack, activeStreamUrl]);

  const isYouTubeEmbed = Boolean(playerEmbedUrl && playerEmbedUrl.includes("youtube.com/embed/"));
  const hasAudio = activeAmbient.size > 0 || Boolean(playerEmbedUrl);
  const isPlaying = activeAmbient.size > 0 || (Boolean(playerEmbedUrl) && !isPaused);

  const durationMs = useMemo(() => {
    if (reportedDurationMs > 0) return reportedDurationMs;
    return parseDurationToMs(activeTrack?.duration);
  }, [reportedDurationMs, activeTrack?.duration]);

  const activeQueueIndex = useMemo(() => {
    if (!activeTrack) return -1;
    return queue.findIndex((t) => t.id === activeTrack.id && t.type === activeTrack.type);
  }, [activeTrack, queue]);

  const postYouTubeCommand = useCallback((func: string, args: unknown[] = []) => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    } catch {
      // ignore cross-origin postMessage errors
    }
  }, []);

  const setPlayerVisualMode = useCallback((next: PlayerVisualMode) => {
    setPlayerVisualModeState(next);
    try {
      localStorage.setItem(MUSIC_VISUAL_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUSIC_SHUFFLE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode = prev === "off" ? "all" : prev === "all" ? "one" : "off";
      try {
        localStorage.setItem(MUSIC_REPEAT_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const isTrackLiked = useCallback(
    (trackId: string) => likedTracks.some((t) => t.id === trackId),
    [likedTracks],
  );

  const toggleLikeTrack = useCallback((track: MusicTrack) => {
    setLikedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const next = exists ? prev.filter((t) => t.id !== track.id) : [track, ...prev];
      try {
        localStorage.setItem(MUSIC_LIKED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const runSearch = useCallback(
    async (q: string, nextFilter: MusicFilter) => {
      if (nextFilter === "liked") {
        setResults(likedTracks);
        setQueue(likedTracks.length > 0 ? likedTracks : FALLBACK_TRACKS);
        setSourceLabel("curated");
        setSearchError(null);
        setIsSearching(false);
        return;
      }

      const trimmed = q.trim();
      if (!trimmed) return;
      lastSearchRef.current = { q: trimmed, filter: nextFilter };

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let timedOut = false;
      const timeoutId = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 15_000);

      setIsSearching(true);
      setSearchError(null);
      setHasSearchedOnce(true);

      try {
        const url = `/api/music/search?q=${encodeURIComponent(trimmed)}&filter=${encodeURIComponent(nextFilter)}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) {
          throw new Error(`Search failed (HTTP ${res.status})`);
        }
        const data = (await res.json()) as {
          source?: "ytmusic" | "youtube" | "none";
          items?: MusicTrack[];
          error?: string | null;
        };

        if (controller.signal.aborted) return;

        if (Array.isArray(data.items) && data.items.length > 0) {
          setResults(data.items);
          setQueue(data.items);
          setSourceLabel(data.source === "youtube" ? "youtube" : "ytmusic");
          setSearchError(null);
        } else {
          setSearchError(data.error || "No tracks found for that search.");
        }
      } catch (err) {
        if (timedOut) {
          setSearchError(
            "Music search timed out after 15 seconds. Retry or pick a featured station.",
          );
        } else if ((err as { name?: string })?.name === "AbortError") {
          return;
        } else {
          setSearchError(
            "Unable to search YouTube Music right now. Retry or try a featured study station.",
          );
        }
      } finally {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted || timedOut) {
          setIsSearching(false);
        }
      }
    },
    [likedTracks],
  );

  const retrySearch = useCallback(() => {
    void runSearch(lastSearchRef.current.q, lastSearchRef.current.filter);
  }, [runSearch]);

  const retryTrackDetails = useCallback(() => {
    setDetailsRetrySeq((n) => n + 1);
  }, []);

  useEffect(() => {
    if (filter === "liked") {
      setResults(likedTracks);
    }
  }, [filter, likedTracks]);

  // Reflect live playback status in the browser tab title cleanly
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!activeTrack) {
      if (baseDocTitleRef.current) {
        document.title = baseDocTitleRef.current;
        baseDocTitleRef.current = null;
      }
      return;
    }
    const cur = document.title;
    if (!cur.startsWith("▶ ") && !cur.startsWith("⏸ ")) {
      baseDocTitleRef.current = cur;
    }
    document.title = `${isPaused ? "⏸" : "▶"} ${activeTrack.title} · KAMIMO Player`;
  }, [activeTrack, isPaused]);

  // Auto-load live YouTube Music study songs the first time the panel opens
  useEffect(() => {
    if (open && !hasSearchedOnce) {
      void runSearch("lofi study beats", "songs");
    }
  }, [open, hasSearchedOnce, runSearch]);

  // Fetch SimpMusic Up Next queue & Lyrics when a song/video plays
  useEffect(() => {
    detailsAbortRef.current?.abort();
    if (!activeTrack || activeTrack.type === "playlist") {
      setUpNextTracks([]);
      setLyricsData({ source: "none", plain: "", synced: [] });
      setIsLoadingDetails(false);
      setDetailsError(null);
      return;
    }

    const controller = new AbortController();
    detailsAbortRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12_000);

    setIsLoadingDetails(true);
    setDetailsError(null);
    setUpNextTracks([]);
    setLyricsData({ source: "none", plain: "", synced: [] });

    const params = new URLSearchParams({
      v: activeTrack.id,
      title: activeTrack.title,
      artist: activeTrack.artist,
    });

    fetch(`/api/music/track-details?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Track details failed (HTTP ${res.status})`);
        }
        return res.json();
      })
      .then((data: { upNext?: MusicTrack[]; lyrics?: TrackLyricsState }) => {
        if (controller.signal.aborted) return;
        setUpNextTracks(Array.isArray(data.upNext) ? data.upNext : []);
        if (data.lyrics) {
          setLyricsData({
            source: data.lyrics.source || "none",
            plain: typeof data.lyrics.plain === "string" ? data.lyrics.plain : "",
            synced: Array.isArray(data.lyrics.synced) ? data.lyrics.synced : [],
          });
        }
      })
      .catch((err) => {
        if (timedOut) {
          setDetailsError("Timed out loading Up Next & lyrics.");
          return;
        }
        if ((err as { name?: string })?.name === "AbortError") return;
        setDetailsError("Could not load Up Next & lyrics.");
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!controller.signal.aborted || timedOut) {
          setIsLoadingDetails(false);
        }
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [activeTrack, detailsRetrySeq]);

  // Clean up pending fetches only when provider truly unmounts (app exit)
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      detailsAbortRef.current?.abort();
    };
  }, []);

  const notifyIframeListening = useCallback(() => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        JSON.stringify({ event: "listening", id: "kamimo-music-player", channel: "widget" }),
        "*",
      );
      win.postMessage(
        JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }),
        "*",
      );
      const ytVol = Math.round(Math.max(0, Math.min(1, volumeRef.current)) * 100);
      win.postMessage(JSON.stringify({ event: "command", func: "setVolume", args: [ytVol] }), "*");
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: mutedRef.current ? "mute" : "unMute",
          args: [],
        }),
        "*",
      );
    } catch {
      // ignore cross-origin postMessage errors
    }
  }, []);

  // Poll widget handshake briefly whenever a YouTube embed URL changes so time, duration, volume & end events stream reliably
  useEffect(() => {
    if (!playerEmbedUrl || !isYouTubeEmbed) {
      setPlaybackTimeMs(0);
      setReportedDurationMs(0);
      return;
    }
    trackSessionSeqRef.current += 1;
    setPlaybackTimeMs(0);
    setReportedDurationMs(0);
    const t1 = window.setTimeout(notifyIframeListening, 350);
    const t2 = window.setTimeout(notifyIframeListening, 1100);
    const t3 = window.setTimeout(notifyIframeListening, 2400);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [playerEmbedUrl, isYouTubeEmbed, notifyIframeListening]);

  const playTrack = useCallback((track: MusicTrack, list?: MusicTrack[]) => {
    if (list && list.length > 0) {
      setQueue(list);
    }
    recentPlayedIdsRef.current = [
      track.id,
      ...recentPlayedIdsRef.current.filter((id) => id !== track.id),
    ].slice(0, 15);
    setPlaybackTimeMs(0);
    setReportedDurationMs(0);
    setActiveStreamUrl(null);
    setActiveTrack(track);
    setIsPaused(false);
  }, []);

  const seekToMs = useCallback(
    (ms: number) => {
      if (!isYouTubeEmbed) return;
      const clampedMs = Math.max(0, ms);
      setPlaybackTimeMs(clampedMs);
      setIsPaused(false);
      postYouTubeCommand("seekTo", [clampedMs / 1000, true]);
      postYouTubeCommand("playVideo", []);
    },
    [isYouTubeEmbed, postYouTubeCommand],
  );

  const seekByMs = useCallback(
    (deltaMs: number) => {
      const target = Math.max(0, playbackTimeMsRef.current + deltaMs);
      const bounded = durationMs > 0 ? Math.min(durationMs, target) : target;
      seekToMs(bounded);
    },
    [durationMs, seekToMs],
  );

  const advanceAfterEnded = useCallback(() => {
    const seq = trackSessionSeqRef.current;
    if (endedHandledSeqRef.current === seq) return;
    endedHandledSeqRef.current = seq;

    const current = activeTrackRef.current;
    const mode = repeatModeRef.current;

    if (mode === "one" && current) {
      endedHandledSeqRef.current = -1;
      setPlaybackTimeMs(0);
      setIsPaused(false);
      postYouTubeCommand("seekTo", [0, true]);
      postYouTubeCommand("playVideo", []);
      return;
    }

    if (!autoPlayNextRef.current && mode === "off") return;

    const currentUpNext = upNextRef.current;
    const currentQueue = queueRef.current;

    if (shuffleRef.current) {
      const pool = (currentQueue.length > 1 ? currentQueue : currentUpNext).filter(
        (t) => t.id !== current?.id,
      );
      if (pool.length > 0) {
        const picked = pool[Math.floor(Math.random() * pool.length)]!;
        playTrack(picked);
        toast.info(`Shuffled Next: ${picked.title}`);
        return;
      }
    }

    if (currentUpNext.length > 0) {
      const recent = new Set(recentPlayedIdsRef.current);
      const nextFromRadio =
        currentUpNext.find((t) => t.id !== current?.id && !recent.has(t.id)) ||
        currentUpNext.find((t) => t.id !== current?.id) ||
        currentUpNext[0];

      if (nextFromRadio) {
        const remaining = currentUpNext.filter((t) => t.id !== nextFromRadio.id);
        playTrack(nextFromRadio, [nextFromRadio, ...remaining]);
        toast.info(`Up Next: ${nextFromRadio.title}`);
        return;
      }
    }

    if (current && currentQueue.length > 0) {
      const idx = currentQueue.findIndex((t) => t.id === current.id && t.type === current.type);
      const nextIdx = idx + 1;
      if (nextIdx < currentQueue.length) {
        const nextQueued = currentQueue[nextIdx]!;
        playTrack(nextQueued);
        toast.info(`Up Next: ${nextQueued.title}`);
      } else if (mode === "all") {
        const wrapped = currentQueue[0]!;
        if (wrapped.id === current.id) {
          endedHandledSeqRef.current = -1;
          seekToMs(0);
        } else {
          playTrack(wrapped);
          toast.info(`Up Next: ${wrapped.title}`);
        }
      }
    }
  }, [playTrack, postYouTubeCommand, seekToMs]);

  // Listen to YouTube IFrame API messages exclusively from our music player iframe
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onMessage = (event: MessageEvent) => {
      if (
        !event.origin.startsWith("https://www.youtube.com") &&
        !event.origin.startsWith("https://www.youtube-nocookie.com")
      ) {
        return;
      }
      const win = iframeRef.current?.contentWindow;
      if (!win || event.source !== win) return;
      if (typeof event.data !== "string") return;

      let parsed: {
        event?: string;
        info?: number | { currentTime?: number; duration?: number; playerState?: number };
      } | null = null;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!parsed) return;

      if (parsed.event === "infoDelivery" && parsed.info && typeof parsed.info === "object") {
        if (
          typeof parsed.info.currentTime === "number" &&
          Number.isFinite(parsed.info.currentTime)
        ) {
          setPlaybackTimeMs(Math.max(0, Math.round(parsed.info.currentTime * 1000)));
        }
        if (
          typeof parsed.info.duration === "number" &&
          Number.isFinite(parsed.info.duration) &&
          parsed.info.duration > 0
        ) {
          setReportedDurationMs(Math.round(parsed.info.duration * 1000));
        }
        if (typeof parsed.info.playerState === "number") {
          if (parsed.info.playerState === 0) {
            setIsPaused(true);
            advanceAfterEnded();
          } else if (parsed.info.playerState === 1) {
            setIsPaused(false);
          } else if (parsed.info.playerState === 2) {
            setIsPaused(true);
          }
        }
      } else if (parsed.event === "onStateChange" && typeof parsed.info === "number") {
        if (parsed.info === 0) {
          setIsPaused(true);
          advanceAfterEnded();
        } else if (parsed.info === 1) {
          setIsPaused(false);
        } else if (parsed.info === 2) {
          setIsPaused(true);
        }
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [advanceAfterEnded]);

  const playQuickDefault = useCallback(() => {
    const first = activeTrack || queue[0] || FALLBACK_TRACKS[0]!;
    playTrack(first);
  }, [activeTrack, queue, playTrack]);

  const stepTrack = useCallback(
    (delta: number) => {
      if (delta > 0 && shuffle) {
        const pool = [...queue, ...upNextTracks].filter((t) => t.id !== activeTrack?.id);
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)]!;
          playTrack(picked);
          return;
        }
      }

      if (
        delta > 0 &&
        upNextTracks.length > 0 &&
        (!queue.length || activeQueueIndex === queue.length - 1 || queue.length === 1)
      ) {
        const recent = new Set(recentPlayedIdsRef.current);
        const nextRadio =
          upNextTracks.find((t) => t.id !== activeTrack?.id && !recent.has(t.id)) ||
          upNextTracks.find((t) => t.id !== activeTrack?.id) ||
          upNextTracks[0];
        if (nextRadio) {
          const remaining = upNextTracks.filter((t) => t.id !== nextRadio.id);
          playTrack(nextRadio, [nextRadio, ...remaining]);
          return;
        }
      }
      if (queue.length === 0) return;
      const baseIdx = activeQueueIndex >= 0 ? activeQueueIndex : 0;
      const nextIdx = (baseIdx + delta + queue.length) % queue.length;
      const next = queue[nextIdx];
      if (next) {
        playTrack(next);
      }
    },
    [queue, activeQueueIndex, upNextTracks, activeTrack, playTrack, shuffle],
  );

  const togglePlayPause = useCallback(() => {
    if (!playerEmbedUrl) {
      playQuickDefault();
      return;
    }
    if (!isYouTubeEmbed) {
      setOpen(true);
      return;
    }
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    postYouTubeCommand(nextPaused ? "pauseVideo" : "playVideo", []);
  }, [playerEmbedUrl, isYouTubeEmbed, isPaused, playQuickDefault, postYouTubeCommand]);

  const selectStreamPreset = useCallback((embedUrl: string | null) => {
    setActiveTrack(null);
    setPlaybackTimeMs(0);
    setReportedDurationMs(0);
    if (embedUrl && embedUrl.includes("youtube.com/embed/") && !embedUrl.includes("origin=")) {
      setActiveStreamUrl(`${embedUrl}${getEmbedOriginParam()}`);
    } else {
      setActiveStreamUrl(embedUrl);
    }
    setIsPaused(false);
  }, []);

  const submitCustomStream = useCallback((raw: string): boolean => {
    const embed = buildEmbedUrl(raw);
    if (!embed) {
      toast.error("Paste a valid YouTube, Spotify, or SoundCloud link.");
      return false;
    }
    setActiveTrack(null);
    setPlaybackTimeMs(0);
    setReportedDurationMs(0);
    setActiveStreamUrl(embed);
    setCustomUrl("");
    setIsPaused(false);
    toast.success("Loaded study stream");
    return true;
  }, []);

  const toggleAmbient = useCallback(
    (track: (typeof AMBIENT_TRACKS)[number]) => {
      const nowOn = track.toggle(volume);
      setActiveAmbient((prev) => {
        const next = new Set(prev);
        if (nowOn) next.add(track.id);
        else next.delete(track.id);
        return next;
      });
    },
    [volume],
  );

  const setMasterVolume = useCallback(
    (vals: number[]) => {
      const next = Math.max(0, Math.min(1, vals[0] ?? 0.5));
      setVolume(next);
      try {
        localStorage.setItem(MUSIC_VOLUME_KEY, String(next));
      } catch {
        // ignore
      }
      soundscapes.setMasterVolume(next);
      postYouTubeCommand("setVolume", [Math.round(next * 100)]);
      if (muted && next > 0) {
        setMuted(false);
        soundscapes.setMuted(false);
        postYouTubeCommand("unMute", []);
      } else if (!muted && next === 0) {
        postYouTubeCommand("mute", []);
      }
    },
    [muted, postYouTubeCommand],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundscapes.setMuted(next);
      postYouTubeCommand(next ? "mute" : "unMute", []);
      return next;
    });
  }, [postYouTubeCommand]);

  const stopAll = useCallback(() => {
    soundscapes.stopAll();
    setActiveAmbient(new Set());
    setActiveTrack(null);
    setActiveStreamUrl(null);
    setPlaybackTimeMs(0);
    setReportedDurationMs(0);
    setMiniExpanded(true);
    setPillPinned(false);
    setIsPaused(false);
    toast.info("KAMIMO Player stopped");
  }, []);

  const pinAsPill = useCallback(() => {
    setPillPinned(true);
    setMiniExpanded(false);
    setOpen(false);
  }, []);

  const toggleCornerPopup = useCallback(() => {
    setOpen(false);
    if (!pillPinned && !hasAudio) {
      setPillPinned(true);
      setMiniExpanded(true);
      return;
    }
    setMiniExpanded((prev) => {
      const next = !prev;
      if (!next && !hasAudio) {
        setPillPinned(false);
      }
      return next;
    });
  }, [pillPinned, hasAudio]);

  const openMusic = useCallback((initialTab?: MusicModalTab) => {
    if (initialTab) {
      setTab(initialTab);
    } else if (activeTrackRef.current) {
      setTab("nowplaying");
    }
    setOpen(true);
  }, []);

  // Wire browser Media Session controls (OS media keys / lock-screen controls)
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    if (!activeTrack && !hasAudio) {
      ms.metadata = null;
      ms.playbackState = "none";
      return;
    }
    if (activeTrack && typeof MediaMetadata !== "undefined") {
      ms.metadata = new MediaMetadata({
        title: activeTrack.title,
        artist: activeTrack.artist || "KAMIMO Player",
        album: activeTrack.album || "KAMIMO Player",
        artwork: activeTrack.thumbnail
          ? [{ src: activeTrack.thumbnail, sizes: "480x360", type: "image/jpeg" }]
          : [],
      });
    }
    ms.playbackState = isPlaying ? "playing" : "paused";

    try {
      ms.setActionHandler("play", () => {
        if (isPaused) togglePlayPause();
      });
      ms.setActionHandler("pause", () => {
        if (!isPaused) togglePlayPause();
      });
      ms.setActionHandler("previoustrack", () => stepTrack(-1));
      ms.setActionHandler("nexttrack", () => stepTrack(1));
      ms.setActionHandler("seekbackward", () => seekByMs(-10000));
      ms.setActionHandler("seekforward", () => seekByMs(10000));
      ms.setActionHandler("seekto", (details) => {
        if (typeof details.seekTime === "number") {
          seekToMs(details.seekTime * 1000);
        }
      });
    } catch {
      // ignore unsupported MediaSession action errors
    }

    if (durationMs > 0 && typeof ms.setPositionState === "function") {
      try {
        ms.setPositionState({
          duration: durationMs / 1000,
          playbackRate: 1,
          position: Math.min(durationMs / 1000, playbackTimeMs / 1000),
        });
      } catch {
        // ignore invalid position state
      }
    }
  }, [
    activeTrack,
    hasAudio,
    isPlaying,
    isPaused,
    durationMs,
    playbackTimeMs,
    togglePlayPause,
    stepTrack,
    seekByMs,
    seekToMs,
  ]);

  const value = useMemo<GlobalMusicContextValue>(
    () => ({
      open,
      setOpen,
      openMusic,
      miniExpanded,
      setMiniExpanded,
      pinAsPill,
      toggleCornerPopup,
      tab,
      setTab,
      activeAmbient,
      volume,
      muted,
      shuffle,
      toggleShuffle,
      repeatMode,
      cycleRepeatMode,
      likedTracks,
      isTrackLiked,
      toggleLikeTrack,
      playerVisualMode,
      setPlayerVisualMode,
      searchQuery,
      setSearchQuery,
      filter,
      setFilter,
      results,
      sourceLabel,
      isSearching,
      searchError,
      activeTrack,
      queue,
      setQueue,
      activeStreamUrl,
      customUrl,
      setCustomUrl,
      dockPanel,
      setDockPanel,
      upNextTracks,
      lyricsData,
      isLoadingDetails,
      detailsError,
      playerEmbedUrl,
      isYouTubeEmbed,
      isPaused,
      hasAudio,
      isPlaying,
      autoPlayNext,
      setAutoPlayNext,
      playbackTimeMs,
      durationMs,
      seekToMs,
      seekByMs,
      runSearch,
      retrySearch,
      retryTrackDetails,
      playTrack,
      playQuickDefault,
      stepTrack,
      togglePlayPause,
      selectStreamPreset,
      submitCustomStream,
      toggleAmbient,
      setMasterVolume,
      toggleMute,
      stopAll,
    }),
    [
      open,
      openMusic,
      miniExpanded,
      pinAsPill,
      toggleCornerPopup,
      tab,
      activeAmbient,
      volume,
      muted,
      shuffle,
      toggleShuffle,
      repeatMode,
      cycleRepeatMode,
      likedTracks,
      isTrackLiked,
      toggleLikeTrack,
      playerVisualMode,
      setPlayerVisualMode,
      searchQuery,
      filter,
      results,
      sourceLabel,
      isSearching,
      searchError,
      activeTrack,
      queue,
      activeStreamUrl,
      customUrl,
      dockPanel,
      upNextTracks,
      lyricsData,
      isLoadingDetails,
      detailsError,
      playerEmbedUrl,
      isYouTubeEmbed,
      isPaused,
      hasAudio,
      isPlaying,
      autoPlayNext,
      playbackTimeMs,
      durationMs,
      seekToMs,
      seekByMs,
      runSearch,
      retrySearch,
      retryTrackDetails,
      playTrack,
      playQuickDefault,
      stepTrack,
      togglePlayPause,
      selectStreamPreset,
      submitCustomStream,
      toggleAmbient,
      setMasterVolume,
      toggleMute,
      stopAll,
    ],
  );

  return (
    <GlobalMusicContext.Provider value={value}>
      {children}

      {/* Always-mounted modal & single persistent audio iframe so music plays uninterrupted across EVERY route until stopped */}
      <FocusMusicModal iframeRef={iframeRef} onIframeLoad={notifyIframeListening} />

      {/* KAMIMO Player Floating Card Popup OR Compact Small Pill with `<` Expand Button */}
      {!open && (hasAudio || pillPinned) && (
        <div className="fixed bottom-3 left-3 sm:bottom-4 sm:left-4 z-40">
          {miniExpanded ? (
            <KamimoMiniPlayerCard
              variant="popup"
              onMakePill={pinAsPill}
              onClose={() => {
                setPillPinned(false);
                if (hasAudio) stopAll();
              }}
            />
          ) : (
            <div
              role="region"
              aria-label="KAMIMO Player compact pill"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-[#1c1c1e]/92 p-1.5 text-white shadow-[0_14px_38px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-2xl saturate-150"
            >
              <ActionTooltip label="Open KAMIMO Player window">
                <button
                  type="button"
                  onClick={() => openMusic(activeTrack ? "nowplaying" : "ytmusic")}
                  aria-label="Open KAMIMO Player window"
                  className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-white/15 bg-[#2c2c2e] cursor-pointer"
                >
                  {activeTrack?.thumbnail ? (
                    <img
                      src={activeTrack.thumbnail}
                      alt={activeTrack.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <Disc3
                        className={cn("h-4 w-4 text-[#fa243c]", isPlaying && "animate-spin")}
                      />
                    </span>
                  )}
                </button>
              </ActionTooltip>

              <ActionTooltip label={isPaused || !playerEmbedUrl ? "Play" : "Pause"}>
                <button
                  type="button"
                  onClick={
                    playerEmbedUrl && !isYouTubeEmbed
                      ? () => openMusic("nowplaying")
                      : togglePlayPause
                  }
                  aria-label={isPaused || !playerEmbedUrl ? "Play" : "Pause"}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#1c1c1e] hover:bg-[#fa243c] hover:text-white transition-colors cursor-pointer"
                >
                  {isPaused || !playerEmbedUrl ? (
                    <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                  ) : (
                    <Pause className="h-3.5 w-3.5 fill-current" />
                  )}
                </button>
              </ActionTooltip>

              <ActionTooltip label="Next song">
                <button
                  type="button"
                  onClick={() => stepTrack(1)}
                  aria-label="Next song"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/22 transition-colors cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5 fill-current" />
                </button>
              </ActionTooltip>

              <ActionTooltip label="Expand KAMIMO Player controls">
                <button
                  type="button"
                  onClick={() => setMiniExpanded(true)}
                  aria-label="Popup KAMIMO Player controls"
                  className="flex h-7 w-6 shrink-0 items-center justify-center rounded-full text-white/85 hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
            </div>
          )}
        </div>
      )}
    </GlobalMusicContext.Provider>
  );
}
