import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDuration, loadYouTubeApi } from "@/lib/youtube";
import type { Material } from "@/lib/atheneum";
import { saveProgress } from "@/lib/atheneum";
import { clearVideoPosition, getSavedVideoPosition, saveVideoPosition } from "@/lib/videoResume";
import { updateVideoTelemetry } from "@/lib/sessionTelemetry";
import { getActiveUserId } from "@/lib/userPrivateState";
import { cn } from "@/lib/utils";
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  AlertCircle,
  RefreshCw,
  Gauge,
  Check,
  ExternalLink,
} from "lucide-react";

type YTPlayer = {
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getPlaylist?: () => string[] | null;
  getPlaylistIndex?: () => number;
  playVideoAt?: (index: number) => void;
  getVideoData?: () => { video_id?: string; title?: string };
  getPlayerState?: () => number;
  playVideo?: () => void;
  pauseVideo?: () => void;
  getPlaybackRate?: () => number;
  setPlaybackRate?: (rate: number) => void;
  getAvailablePlaybackRates?: () => number[];
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
      PlayerState: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

// Session-level tracker ensuring each material triggers completion at most once per session
const sessionCompletedMaterials = new Set<string>();
const VIDEO_CLAIM_EVENT = "kamimo:video:claim";

let nextPlayerInstanceSeq = 0;

function getYouTubeOriginParam(): string | null {
  if (typeof window === "undefined") return null;
  const origin = window.location.origin;
  if (origin && (origin.startsWith("http://") || origin.startsWith("https://"))) {
    return origin;
  }
  return null;
}

function getYouTubeErrorMessage(code: number): { message: string; fatal: boolean } {
  switch (code) {
    case 2:
      return {
        message: "This YouTube video or playlist link looks invalid.",
        fatal: true,
      };
    case 5:
      return {
        message: "The interactive player hit an error. Switching to standard embed.",
        fatal: false,
      };
    case 100:
      return {
        message: "This video was removed, deleted, or set to private.",
        fatal: true,
      };
    case 101:
    case 150:
      return {
        message: "The uploader disabled embedded playback for this video.",
        fatal: true,
      };
    default:
      return {
        message: "Unable to play this video in the embedded player.",
        fatal: false,
      };
  }
}

export function YouTubePlayer({
  material,
  onCompleted,
  resumeKey,
  persistMaterialId,
  autoplay = true,
  fillContainer = false,
  compactBar = false,
}: {
  material: Material;
  onCompleted?: (durationSeconds: number) => void;
  /** Unique storage key for this specific video/chapter (defaults to material.id). */
  resumeKey?: string;
  /** Real parent material ID for Firestore sync when playing a chapter or playlist track. */
  persistMaterialId?: string;
  /** Auto-start playback when loaded (defaults to true). */
  autoplay?: boolean;
  /** Stretch player to fill a sized parent container cleanly. */
  fillContainer?: boolean;
  /** Render a slimmer single-line control bar for monitor-framed views. */
  compactBar?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);

  const effectiveResumeKey = resumeKey || material.id;
  const effectivePersistId = persistMaterialId || material.id;

  const getInitialResumeAt = () => {
    const localSaved = getSavedVideoPosition(effectiveResumeKey, material.youtube_id);
    if (localSaved >= 2) return localSaved;
    if (!material.watched && material.progress_seconds >= 2) {
      return Math.floor(material.progress_seconds);
    }
    return 0;
  };

  const [resumeDisplaySeconds, setResumeDisplaySeconds] = useState<number>(() =>
    getInitialResumeAt(),
  );

  // Keep latest material, resume keys, and callbacks in refs to avoid stale closures in timers/unmount
  const materialRef = useRef(material);
  materialRef.current = material;

  const resumeKeyRef = useRef(effectiveResumeKey);
  resumeKeyRef.current = effectiveResumeKey;

  const persistIdRef = useRef(effectivePersistId);
  persistIdRef.current = effectivePersistId;

  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  const initialResumeRef = useRef<number>(getInitialResumeAt());
  const appliedInitialSeekRef = useRef<boolean>(false);

  // Track completion per material per session
  const hasCompletedRef = useRef<boolean>(
    sessionCompletedMaterials.has(effectiveResumeKey) || Boolean(material.watched),
  );

  const playerStateRef = useRef<number>(-1);
  const isPlayerReadyRef = useRef<boolean>(false);
  const lastSavedPositionRef = useRef<number>(initialResumeRef.current);
  const instanceIdRef = useRef<number>(0);
  if (instanceIdRef.current === 0) {
    nextPlayerInstanceSeq += 1;
    instanceIdRef.current = nextPlayerInstanceSeq;
  }

  const [ready, setReady] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isRetryingSave, setIsRetryingSave] = useState(false);
  const [renderKey, setRenderKey] = useState(0);

  // Reset fallback/error state whenever the target video/playlist changes
  const targetSignature = `${effectiveResumeKey}::${material.youtube_id || ""}::${material.playlist_id || ""}`;

  useEffect(() => {
    setUseIframeFallback(false);
    setPlayerError(null);
  }, [targetSignature]);

  // Ensure only one YouTubePlayer on the page plays audio at a time
  useEffect(() => {
    const onClaim = (e: Event) => {
      const detail = (e as CustomEvent<{ instanceId?: number }>).detail;
      if (detail?.instanceId === instanceIdRef.current) return;
      const player = playerRef.current;
      if (!player || !isPlayerReadyRef.current) return;
      try {
        const state = player.getPlayerState?.() ?? playerStateRef.current;
        if (
          state === window.YT?.PlayerState.PLAYING ||
          state === window.YT?.PlayerState.BUFFERING
        ) {
          player.pauseVideo?.();
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener(VIDEO_CLAIM_EVENT, onClaim);
    return () => window.removeEventListener(VIDEO_CLAIM_EVENT, onClaim);
  }, []);

  // Playback speed remembered per user
  const userId = getActiveUserId();
  const speedStorageKey = `atheneum_playback_speed_${userId}`;
  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    if (typeof window === "undefined") return 1;
    try {
      const saved = localStorage.getItem(speedStorageKey);
      if (saved) {
        const val = parseFloat(saved);
        if (PLAYBACK_SPEEDS.includes(val as (typeof PLAYBACK_SPEEDS)[number])) {
          return val;
        }
      }
    } catch {
      // ignore
    }
    return 1;
  });

  const resumeAt = resumeDisplaySeconds;
  const isPlaylistSeries = Boolean(material.playlist_id) && !material.youtube_id;
  const resumeIndex = material.playlist_index ?? 0;
  const originParam = getYouTubeOriginParam();
  const originQs = originParam ? `&origin=${encodeURIComponent(originParam)}` : "";
  const externalWatchUrl = isPlaylistSeries
    ? `https://www.youtube.com/playlist?list=${encodeURIComponent(material.playlist_id || "")}`
    : material.youtube_id
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(material.youtube_id)}${
          material.playlist_id ? `&list=${encodeURIComponent(material.playlist_id)}` : ""
        }${resumeAt >= 2 ? `&t=${Math.floor(resumeAt)}s` : ""}`
      : material.url || "https://www.youtube.com";

  // Direct Embed URL for standard iframe fallback (includes exact &start= timestamp)
  const embedSrc = isPlaylistSeries
    ? `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(material.playlist_id || "")}&index=${resumeIndex}&autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1&playsinline=1&fs=1&enablejsapi=1${originQs}${
        resumeAt >= 2 ? `&start=${Math.floor(resumeAt)}` : ""
      }`
    : `https://www.youtube.com/embed/${encodeURIComponent(material.youtube_id || "")}?autoplay=${autoplay ? 1 : 0}&rel=0&modestbranding=1&playsinline=1&fs=1&enablejsapi=1${originQs}${
        material.playlist_id ? `&list=${encodeURIComponent(material.playlist_id)}` : ""
      }${resumeAt >= 2 ? `&start=${Math.floor(resumeAt)}` : ""}`;

  // Idempotent completion trigger (fires at most once per material per session)
  const triggerCompletion = useCallback((duration: number) => {
    if (hasCompletedRef.current || materialRef.current.watched) return;
    hasCompletedRef.current = true;
    sessionCompletedMaterials.add(resumeKeyRef.current);
    onCompletedRef.current?.(duration);
  }, []);

  // Save current playback progress synchronously to localStorage first, then sync Firestore
  const saveCurrentProgress = useCallback(
    async (opts?: { force?: boolean; allowZero?: boolean }) => {
      const player = playerRef.current;
      if (!player || !isPlayerReadyRef.current) return;

      try {
        const current = player.getCurrentTime?.() ?? 0;
        const duration = player.getDuration?.() ?? 0;
        if (!Number.isFinite(current) || current < 0) return;

        // Guard against overwriting a saved timestamp with 0 while the iframe is still booting
        if (!opts?.allowZero && current < 1.5 && lastSavedPositionRef.current >= 2) {
          return;
        }

        const posDiff = Math.abs(current - lastSavedPositionRef.current);
        if (!opts?.force && posDiff < 1.5) {
          return;
        }

        const videoData = player.getVideoData?.();
        const activeVideoId = videoData?.video_id || materialRef.current.youtube_id || null;

        // 1. Synchronous localStorage write so closing the tab/player immediately preserves the second
        saveVideoPosition(resumeKeyRef.current, current, duration, activeVideoId);
        lastSavedPositionRef.current = current;

        let playlistData:
          { playlist_index?: number; playlist_video_id?: string | null } | undefined;
        if (materialRef.current.playlist_id) {
          const idx = player.getPlaylistIndex?.();
          playlistData = {
            playlist_index:
              typeof idx === "number" ? idx : (materialRef.current.playlist_index ?? 0),
            playlist_video_id: activeVideoId || materialRef.current.playlist_video_id || null,
          };
        }

        updateVideoTelemetry({
          subjectId: materialRef.current.subject_id,
          materialId: persistIdRef.current,
          videoId: activeVideoId || "",
          videoTitle: materialRef.current.title,
          playlistId: materialRef.current.playlist_id || undefined,
          currentTime: current,
          duration,
          isPlaying: playerStateRef.current === window.YT?.PlayerState.PLAYING,
        });

        // 2. Persist against real parent material ID in local store / Firestore
        const isFinished = duration > 10 && (current / duration >= 0.97 || duration - current <= 5);
        const secondsToPersist = isFinished ? 0 : current;

        setIsRetryingSave(true);
        const result = await saveProgress(
          persistIdRef.current,
          secondsToPersist,
          duration,
          playlistData,
        );
        setIsRetryingSave(false);

        if (result.success) {
          setSaveError(null);
        } else if (persistIdRef.current === materialRef.current.id) {
          setSaveError("Progress not saved");
        }
      } catch (err) {
        setIsRetryingSave(false);
        console.warn("[YouTubePlayer] progress error:", err);
      }
    },
    [],
  );

  // Apply playback speed and persist preference per user
  const handleSpeedChange = (speed: number) => {
    setPlaybackRate(speed);
    try {
      localStorage.setItem(speedStorageKey, speed.toString());
      playerRef.current?.setPlaybackRate?.(speed);
    } catch (err) {
      console.warn("[YouTubePlayer] speed preference error:", err);
    }
  };

  const handleRestart = () => {
    clearVideoPosition(resumeKeyRef.current, materialRef.current.youtube_id);
    lastSavedPositionRef.current = 0;
    initialResumeRef.current = 0;
    appliedInitialSeekRef.current = true;
    setResumeDisplaySeconds(0);
    try {
      playerRef.current?.seekTo(0, true);
      playerRef.current?.playVideo?.();
    } catch {
      // ignore
    }
    void saveProgress(persistIdRef.current, 0);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Save progress immediately on tab hide, pagehide, and beforeunload
  useEffect(() => {
    const flushNow = () => {
      void saveCurrentProgress({ force: true });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushNow();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", flushNow);
    window.addEventListener("beforeunload", flushNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", flushNow);
      window.removeEventListener("beforeunload", flushNow);
    };
  }, [saveCurrentProgress]);

  // Keyboard shortcuts: Space (toggle play/pause), ArrowLeft (-10s), ArrowRight (+10s)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.tagName === "SELECT" ||
          activeEl.tagName === "BUTTON" ||
          activeEl.tagName === "A" ||
          activeEl.isContentEditable ||
          activeEl.getAttribute("role") === "button" ||
          activeEl.getAttribute("role") === "menuitem")
      ) {
        return;
      }

      const container = containerRef.current;
      if (!container || !container.isConnected || container.offsetParent === null) {
        return;
      }

      const player = playerRef.current;
      if (!player || !isPlayerReadyRef.current) return;

      if (e.code === "Space") {
        e.preventDefault();
        try {
          const state = player.getPlayerState?.() ?? playerStateRef.current;
          if (state === window.YT?.PlayerState.PLAYING) {
            player.pauseVideo?.();
          } else {
            player.playVideo?.();
          }
        } catch {
          // ignore
        }
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        try {
          const current = player.getCurrentTime?.() ?? 0;
          player.seekTo?.(Math.max(0, current - 10), true);
        } catch {
          // ignore
        }
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        try {
          const current = player.getCurrentTime?.() ?? 0;
          const duration = player.getDuration?.() ?? current + 10;
          player.seekTo?.(Math.min(duration, current + 10), true);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Main YouTube Player initialization and lifecycle
  useEffect(() => {
    // Do not run JS API player when showing iframe fallback or a fatal error state
    if (useIframeFallback || playerError) {
      isPlayerReadyRef.current = false;
      playerRef.current = null;
      return;
    }

    if (!isPlaylistSeries && !material.youtube_id) {
      setPlayerError("Missing YouTube video ID.");
      setReady(true);
      return;
    }

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;
    isPlayerReadyRef.current = false;

    // Recompute exact saved position whenever the video changes
    const startAt = (() => {
      const localSaved = getSavedVideoPosition(effectiveResumeKey, material.youtube_id);
      if (localSaved >= 2) return localSaved;
      if (!material.watched && material.progress_seconds >= 2) {
        return Math.floor(material.progress_seconds);
      }
      return 0;
    })();

    initialResumeRef.current = startAt;
    appliedInitialSeekRef.current = false;
    lastSavedPositionRef.current = startAt;
    setResumeDisplaySeconds(startAt);
    hasCompletedRef.current =
      sessionCompletedMaterials.has(effectiveResumeKey) || Boolean(material.watched);
    setReady(false);

    const fallbackTimeout = setTimeout(() => {
      if (!cancelled && !isPlayerReadyRef.current) {
        setUseIframeFallback(true);
        setReady(true);
      }
    }, 5500);

    void loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current) return;

      if (!window.YT?.Player) {
        if (!cancelled) {
          clearTimeout(fallbackTimeout);
          setUseIframeFallback(true);
          setReady(true);
        }
        return;
      }

      try {
        const mount = document.createElement("div");
        mount.className = "h-full w-full";
        hostRef.current.replaceChildren(mount);

        const origin = getYouTubeOriginParam();
        const playerVars: Record<string, unknown> = {
          autoplay: autoplay ? 1 : 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          fs: 1,
          ...(origin ? { origin } : {}),
        };

        // Pass exact start second directly into YouTube playerVars for rock-solid resume
        if (startAt >= 2) {
          playerVars["start"] = Math.floor(startAt);
        }

        if (isPlaylistSeries && material.playlist_id) {
          playerVars["list"] = material.playlist_id;
          playerVars["listType"] = "playlist";
          if (resumeIndex > 0) {
            playerVars["index"] = resumeIndex;
          }
        }

        const player = new window.YT.Player(mount, {
          ...(isPlaylistSeries ? {} : { videoId: material.youtube_id }),
          playerVars,
          events: {
            onReady: () => {
              if (cancelled) return;
              clearTimeout(fallbackTimeout);
              isPlayerReadyRef.current = true;
              setReady(true);

              const iframe = hostRef.current?.querySelector("iframe");
              if (iframe) {
                iframe.setAttribute(
                  "allow",
                  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
                );
                iframe.setAttribute("allowfullscreen", "true");
                iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
              }

              // Apply remembered playback speed
              if (playbackRate !== 1) {
                try {
                  player.setPlaybackRate?.(playbackRate);
                } catch {
                  // ignore
                }
              }

              // Queue playlist index only when autoplaying (playerVars.index handles initial cue)
              if (isPlaylistSeries && resumeIndex > 0 && autoplay) {
                try {
                  player.playVideoAt?.(resumeIndex);
                } catch {
                  // ignore
                }
              }
              if (startAt >= 2 && autoplay) {
                try {
                  player.seekTo(startAt, true);
                  appliedInitialSeekRef.current = true;
                } catch {
                  // ignore
                }
              }

              // Save frequently (every 3s while PLAYING) so closing abruptly loses at most 1–2s
              interval = setInterval(() => {
                if (playerStateRef.current === window.YT?.PlayerState.PLAYING) {
                  void saveCurrentProgress();

                  try {
                    const current = player.getCurrentTime();
                    const duration = player.getDuration();
                    if (duration > 0 && current / duration >= 0.95) {
                      triggerCompletion(duration);
                    }
                  } catch {
                    /* ignore */
                  }
                }
              }, 3000);
            },
            onStateChange: (event: { data: number }) => {
              playerStateRef.current = event.data;

              if (event.data === window.YT?.PlayerState.PLAYING) {
                // Pause any other mounted YouTubePlayer instance so audio never overlaps
                if (typeof window !== "undefined") {
                  window.dispatchEvent(
                    new CustomEvent(VIDEO_CLAIM_EVENT, {
                      detail: { instanceId: instanceIdRef.current },
                    }),
                  );
                }

                // One-shot safety seek on first play if YouTube reset to 0 during buffer
                if (initialResumeRef.current >= 2 && !appliedInitialSeekRef.current) {
                  try {
                    const cur = player.getCurrentTime?.() ?? 0;
                    if (cur < initialResumeRef.current - 3) {
                      player.seekTo(initialResumeRef.current, true);
                    }
                  } catch {
                    // ignore
                  }
                  appliedInitialSeekRef.current = true;
                }

                if (typeof window !== "undefined") {
                  window.dispatchEvent(
                    new CustomEvent("atheneum:lecture:play", {
                      detail: { title: materialRef.current.title || "Lecture Video" },
                    }),
                  );
                }
              } else if (
                event.data === window.YT?.PlayerState.PAUSED ||
                event.data === window.YT?.PlayerState.ENDED
              ) {
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("atheneum:lecture:pause"));
                }
              }

              // Save immediately on pause
              if (event.data === window.YT?.PlayerState.PAUSED) {
                void saveCurrentProgress({ force: true });
              }

              // Handle playlist item transition
              if (isPlaylistSeries && player.getPlaylistIndex) {
                const currentIdx = player.getPlaylistIndex();
                if (
                  typeof currentIdx === "number" &&
                  currentIdx !== materialRef.current.playlist_index
                ) {
                  void saveCurrentProgress({ force: true });
                }
              }

              // Clear saved resume position and trigger completion when finished
              if (event.data === window.YT?.PlayerState.ENDED) {
                clearVideoPosition(resumeKeyRef.current, materialRef.current.youtube_id);
                lastSavedPositionRef.current = 0;
                setResumeDisplaySeconds(0);
                void saveProgress(persistIdRef.current, 0);

                if (isPlaylistSeries) {
                  const index = player.getPlaylistIndex?.() ?? 0;
                  const length = player.getPlaylist?.()?.length ?? 0;
                  if (length > 0 && index < length - 1) return;
                }
                const dur = player.getDuration?.() || materialRef.current.duration_seconds;
                triggerCompletion(dur);
              }
            },
            onError: (event: { data?: number }) => {
              if (cancelled) return;
              clearTimeout(fallbackTimeout);
              const errCode = typeof event?.data === "number" ? event.data : 0;
              const info = getYouTubeErrorMessage(errCode);
              if (info.fatal) {
                setPlayerError(info.message);
                setReady(true);
              } else {
                setUseIframeFallback(true);
                setReady(true);
              }
            },
          },
        });
        playerRef.current = player;
      } catch {
        if (!cancelled) {
          clearTimeout(fallbackTimeout);
          setUseIframeFallback(true);
          setReady(true);
        }
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(fallbackTimeout);
      if (interval) clearInterval(interval);

      // Read & save exact second synchronously BEFORE destroying the player instance
      const player = playerRef.current;
      const wasReady = isPlayerReadyRef.current;
      isPlayerReadyRef.current = false;
      playerRef.current = null;
      if (player) {
        if (wasReady) {
          try {
            const cur = player.getCurrentTime?.() ?? 0;
            const dur = player.getDuration?.() ?? 0;
            const videoData = player.getVideoData?.();
            const activeVid = videoData?.video_id || materialRef.current.youtube_id || null;
            if (Number.isFinite(cur) && cur >= 2) {
              saveVideoPosition(resumeKeyRef.current, cur, dur, activeVid);
              void saveProgress(
                persistIdRef.current,
                dur > 10 && cur / dur >= 0.97 ? 0 : cur,
                dur,
                materialRef.current.playlist_id
                  ? {
                      playlist_index:
                        player.getPlaylistIndex?.() ?? materialRef.current.playlist_index ?? 0,
                      playlist_video_id: activeVid,
                    }
                  : undefined,
              );
            }
          } catch {
            // ignore read errors on teardown
          }
        }
        try {
          player.destroy();
        } catch {
          /* already destroyed */
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    effectiveResumeKey,
    material.youtube_id,
    material.playlist_id,
    renderKey,
    useIframeFallback,
    playerError,
  ]);

  return (
    <div
      ref={containerRef}
      className={cn(fillContainer ? "flex h-full w-full flex-col gap-1" : "space-y-2")}
    >
      <div
        className={cn(
          "relative w-full overflow-hidden bg-black",
          fillContainer
            ? "flex-1 min-h-0 rounded-[6px]"
            : "aspect-video rounded-lg border shadow-scholar",
        )}
      >
        {playerError ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950 p-4 text-center text-white">
            <AlertCircle className="h-7 w-7 text-amber-400" />
            <div className="space-y-1 max-w-sm">
              <p className="text-xs sm:text-sm font-semibold">{playerError}</p>
              <p className="text-[11px] text-white/65">
                You can retry loading here or open it directly on YouTube.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 text-xs gap-1.5"
                onClick={() => {
                  setPlayerError(null);
                  setUseIframeFallback(false);
                  setRenderKey((k) => k + 1);
                }}
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </Button>
              <Button
                type="button"
                size="sm"
                asChild
                className="h-7 text-xs gap-1.5 bg-red-600 text-white hover:bg-red-700"
              >
                <a href={externalWatchUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3 w-3" />
                  Watch on YouTube
                </a>
              </Button>
            </div>
          </div>
        ) : !useIframeFallback ? (
          <>
            <div ref={hostRef} className="absolute inset-0 h-full w-full" />
            {!ready && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="eyebrow text-[10px] text-white/80">
                  {resumeAt >= 2 ? `Resuming at ${formatDuration(resumeAt)}…` : "Preparing video…"}
                </span>
              </div>
            )}
          </>
        ) : (
          <iframe
            key={embedSrc}
            src={embedSrc}
            title={material.title}
            className="absolute inset-0 h-full w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        )}
      </div>

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-1.5 shrink-0",
          compactBar
            ? "px-1 py-0.5 text-[9.5px] text-neutral-600 bg-white/95 rounded-[4px]"
            : "text-xs text-muted-foreground",
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="truncate font-medium">
            {material.watched && resumeAt < 2
              ? "Completed"
              : resumeAt >= 2
                ? `Resumed at ${formatDuration(resumeAt)}`
                : "Auto-saves position"}
          </span>

          {saveError && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
              <AlertCircle className="h-3 w-3" />
              <span>{saveError}</span>
              <button
                type="button"
                className="underline hover:text-amber-700 dark:hover:text-amber-300 ml-0.5 cursor-pointer font-medium"
                onClick={() => void saveCurrentProgress({ force: true })}
                disabled={isRetryingSave}
              >
                {isRetryingSave ? "…" : "Retry"}
              </button>
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {/* Playback speed selector */}
          {!useIframeFallback && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(
                    "gap-1 hover:text-foreground",
                    compactBar
                      ? "h-5 text-[9.5px] px-1.5"
                      : "h-6 text-xs px-2 text-muted-foreground",
                  )}
                  title="Playback Speed"
                  aria-label={`Playback speed: ${playbackRate}x`}
                >
                  <Gauge className="h-3 w-3" />
                  <span>{playbackRate}x</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-24">
                {PLAYBACK_SPEEDS.map((speed) => (
                  <DropdownMenuItem
                    key={speed}
                    onClick={() => handleSpeedChange(speed)}
                    className="flex items-center justify-between text-xs"
                  >
                    <span>{speed}x</span>
                    {playbackRate === speed && <Check className="h-3 w-3" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {resumeAt >= 2 && (
            <Button
              variant="ghost"
              size="sm"
              className={cn("gap-1", compactBar ? "h-5 text-[9.5px] px-1.5" : "h-6 text-xs px-2")}
              onClick={handleRestart}
              aria-label="Restart video from beginning"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>Restart</span>
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "gap-1",
              compactBar
                ? "h-5 text-[9.5px] px-1.5"
                : "h-6 text-xs px-2 text-muted-foreground hover:text-foreground",
            )}
            onClick={() => {
              setReady(false);
              setPlayerError(null);
              setUseIframeFallback((prev) => !prev);
              setRenderKey((k) => k + 1);
            }}
            title="Switch player engine or reload video"
            aria-label={useIframeFallback ? "Switch to JavaScript player" : "Reload video player"}
          >
            <RefreshCw className="h-2.5 w-2.5" />
            {!compactBar && <span>{useIframeFallback ? "Use JS Player" : "Reload"}</span>}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "gap-1",
              compactBar
                ? "h-5 text-[9.5px] px-1.5"
                : "h-6 text-xs px-2 text-muted-foreground hover:text-foreground",
            )}
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            {!compactBar && <span>{isFullscreen ? "Exit" : "Fullscreen"}</span>}
          </Button>
        </div>
      </div>
    </div>
  );
}
