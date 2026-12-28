import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { soundscapes } from "@/lib/ambientSoundscapes";
import { parseYouTubeUrl } from "@/lib/youtube";
import { FocusMusicModal } from "@/components/FocusMusicModal";
import {
  AMBIENT_TRACKS,
  FALLBACK_TRACKS,
  GlobalMusicContext,
  type AmbientId,
  type GlobalMusicContextValue,
  type MusicFilter,
  type MusicModalTab,
  type MusicTrack,
  type TrackLyricsState,
} from "@/lib/musicContext";
import { toast } from "sonner";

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
    return `https://w.soundcloud.com/player/?url=${encodeURIComponent(trimmed)}&color=%2322d3ee&auto_play=true`;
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
  const [tab, setTab] = useState<MusicModalTab>("ytmusic");
  const [activeAmbient, setActiveAmbient] = useState<Set<AmbientId>>(new Set());
  const [volume, setVolume] = useState(0.55);
  const [muted, setMuted] = useState(false);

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
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [playbackTimeMs, setPlaybackTimeMs] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const detailsAbortRef = useRef<AbortController | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const recentPlayedIdsRef = useRef<string[]>([]);
  const trackSessionSeqRef = useRef<number>(0);
  const endedHandledSeqRef = useRef<number>(-1);
  const activeTrackRef = useRef<MusicTrack | null>(null);
  const queueRef = useRef<MusicTrack[]>(FALLBACK_TRACKS);
  const upNextRef = useRef<MusicTrack[]>([]);
  const autoPlayNextRef = useRef<boolean>(true);
  activeTrackRef.current = activeTrack;
  queueRef.current = queue;
  upNextRef.current = upNextTracks;
  autoPlayNextRef.current = autoPlayNext;

  const playerEmbedUrl = useMemo(() => {
    if (activeTrack) return trackToEmbedUrl(activeTrack);
    return activeStreamUrl;
  }, [activeTrack, activeStreamUrl]);

  const isYouTubeEmbed = Boolean(playerEmbedUrl && playerEmbedUrl.includes("youtube.com/embed/"));
  const hasAudio = activeAmbient.size > 0 || Boolean(playerEmbedUrl);
  const isPlaying = activeAmbient.size > 0 || (Boolean(playerEmbedUrl) && !isPaused);

  const activeQueueIndex = useMemo(() => {
    if (!activeTrack) return -1;
    return queue.findIndex((t) => t.id === activeTrack.id && t.type === activeTrack.type);
  }, [activeTrack, queue]);

  const runSearch = useCallback(async (q: string, nextFilter: MusicFilter) => {
    const trimmed = q.trim();
    if (!trimmed) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    setSearchError(null);
    setHasSearchedOnce(true);

    try {
      const url = `/api/music/search?q=${encodeURIComponent(trimmed)}&filter=${encodeURIComponent(nextFilter)}`;
      const res = await fetch(url, { signal: controller.signal });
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
      if ((err as { name?: string })?.name === "AbortError") return;
      setSearchError(
        "Unable to search YouTube Music right now. Try a featured study station or open YouTube Music directly.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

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
      return;
    }

    const controller = new AbortController();
    detailsAbortRef.current = controller;
    setIsLoadingDetails(true);
    setUpNextTracks([]);
    setLyricsData({ source: "none", plain: "", synced: [] });

    const params = new URLSearchParams({
      v: activeTrack.id,
      title: activeTrack.title,
      artist: activeTrack.artist,
    });

    fetch(`/api/music/track-details?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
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
      .catch(() => {
        // ignore abort / network errors
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingDetails(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeTrack]);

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
    } catch {
      // ignore cross-origin postMessage errors
    }
  }, []);

  // Poll widget handshake briefly whenever a YouTube embed URL changes so time & end events stream reliably
  useEffect(() => {
    if (!playerEmbedUrl || !isYouTubeEmbed) {
      setPlaybackTimeMs(0);
      return;
    }
    trackSessionSeqRef.current += 1;
    setPlaybackTimeMs(0);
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
    setActiveStreamUrl(null);
    setActiveTrack(track);
    setIsPaused(false);
  }, []);

  const advanceAfterEnded = useCallback(() => {
    if (!autoPlayNextRef.current) return;
    const seq = trackSessionSeqRef.current;
    if (endedHandledSeqRef.current === seq) return;
    endedHandledSeqRef.current = seq;

    const current = activeTrackRef.current;
    const currentUpNext = upNextRef.current;
    const currentQueue = queueRef.current;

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

    if (current && currentQueue.length > 1) {
      const idx = currentQueue.findIndex((t) => t.id === current.id && t.type === current.type);
      const nextIdx = (Math.max(0, idx) + 1) % currentQueue.length;
      const nextQueued = currentQueue[nextIdx];
      if (nextQueued && nextQueued.id !== current.id) {
        playTrack(nextQueued);
        toast.info(`Up Next: ${nextQueued.title}`);
      }
    }
  }, [playTrack]);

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
        info?: number | { currentTime?: number; playerState?: number };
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

  const seekToMs = useCallback(
    (ms: number) => {
      if (!isYouTubeEmbed) return;
      const clampedMs = Math.max(0, ms);
      setPlaybackTimeMs(clampedMs);
      setIsPaused(false);
      try {
        const win = iframeRef.current?.contentWindow;
        if (!win) return;
        win.postMessage(
          JSON.stringify({ event: "command", func: "seekTo", args: [clampedMs / 1000, true] }),
          "*",
        );
        win.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: [] }), "*");
      } catch {
        // ignore cross-origin postMessage errors
      }
    },
    [isYouTubeEmbed],
  );

  const playQuickDefault = useCallback(() => {
    const first = activeTrack || queue[0] || FALLBACK_TRACKS[0]!;
    playTrack(first);
  }, [activeTrack, queue, playTrack]);

  const stepTrack = useCallback(
    (delta: number) => {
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
    [queue, activeQueueIndex, upNextTracks, activeTrack, playTrack],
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
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({
          event: "command",
          func: nextPaused ? "pauseVideo" : "playVideo",
          args: [],
        }),
        "*",
      );
    } catch {
      // ignore cross-origin postMessage hiccups
    }
  }, [playerEmbedUrl, isYouTubeEmbed, isPaused, playQuickDefault]);

  const selectStreamPreset = useCallback((embedUrl: string | null) => {
    setActiveTrack(null);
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
      const next = vals[0] ?? 0.5;
      setVolume(next);
      soundscapes.setMasterVolume(next);
      if (muted && next > 0) {
        setMuted(false);
        soundscapes.setMuted(false);
      }
    },
    [muted],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundscapes.setMuted(next);
      return next;
    });
  }, []);

  const stopAll = useCallback(() => {
    soundscapes.stopAll();
    setActiveAmbient(new Set());
    setActiveTrack(null);
    setActiveStreamUrl(null);
    setIsPaused(false);
    toast.info("Focus audio stopped");
  }, []);

  const openMusic = useCallback(() => {
    setOpen(true);
  }, []);

  const value = useMemo<GlobalMusicContextValue>(
    () => ({
      open,
      setOpen,
      openMusic,
      tab,
      setTab,
      activeAmbient,
      volume,
      muted,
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
      playerEmbedUrl,
      isYouTubeEmbed,
      isPaused,
      hasAudio,
      isPlaying,
      autoPlayNext,
      setAutoPlayNext,
      playbackTimeMs,
      seekToMs,
      runSearch,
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
      tab,
      activeAmbient,
      volume,
      muted,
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
      playerEmbedUrl,
      isYouTubeEmbed,
      isPaused,
      hasAudio,
      isPlaying,
      autoPlayNext,
      playbackTimeMs,
      seekToMs,
      runSearch,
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

      {/* Persistent floating mini-player visible in every window while music/ambient is active */}
      {!open && hasAudio && (
        <div
          role="region"
          aria-label="Now playing mini music controller"
          className="fixed bottom-3 left-3 right-3 sm:right-auto sm:bottom-4 sm:left-4 z-40 flex items-center gap-1.5 rounded-full border border-pink-400/55 bg-[#120d22]/94 px-3 py-2 text-white shadow-[0_12px_34px_rgba(0,0,0,0.72)] backdrop-blur-md sm:max-w-[340px]"
        >
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer pl-1"
            title="Open Focus Music player"
          >
            <span
              className={
                isPlaying
                  ? "h-2 w-2 rounded-full bg-rose-400 animate-pulse shrink-0"
                  : "h-2 w-2 rounded-full bg-slate-400 shrink-0"
              }
            />
            <span className="truncate text-[11px] font-semibold">
              {activeTrack
                ? activeTrack.title
                : activeStreamUrl
                  ? "Stream Playing"
                  : `Ambient (${activeAmbient.size})`}
            </span>
          </button>

          {activeTrack && (
            <button
              type="button"
              onClick={() => stepTrack(-1)}
              aria-label="Previous song"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer shrink-0"
            >
              <SkipBack className="h-3 w-3" />
            </button>
          )}

          {playerEmbedUrl && isYouTubeEmbed && (
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPaused ? "Resume music" : "Pause music"}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-pink-500/80 hover:bg-pink-400 text-white cursor-pointer shrink-0"
            >
              {isPaused ? (
                <Play className="h-3 w-3 fill-current ml-0.5" />
              ) : (
                <Pause className="h-3 w-3 fill-current" />
              )}
            </button>
          )}

          {activeTrack && (
            <button
              type="button"
              onClick={() => stepTrack(1)}
              aria-label="Next song"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer shrink-0"
            >
              <SkipForward className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={stopAll}
            aria-label="Stop music"
            title="Stop music"
            className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 hover:bg-rose-500/80 cursor-pointer shrink-0"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </GlobalMusicContext.Provider>
  );
}
