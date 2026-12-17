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
import { updateVideoTelemetry } from "@/lib/sessionTelemetry";
import { getActiveUserId } from "@/lib/userPrivateState";
import {
  Maximize2,
  Minimize2,
  RotateCcw,
  AlertCircle,
  RefreshCw,
  Gauge,
  Check,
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

export function YouTubePlayer({
  material,
  onCompleted,
}: {
  material: Material;
  onCompleted: (durationSeconds: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);

  // Keep latest material and onCompleted callback in refs to avoid stale closures in timers and events
  const materialRef = useRef(material);
  materialRef.current = material;

  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  // Track completion per material per session
  const hasCompletedRef = useRef<boolean>(
    sessionCompletedMaterials.has(material.id) || Boolean(material.watched),
  );

  const playerStateRef = useRef<number>(-1);
  const lastSavedPositionRef = useRef<number>(material.progress_seconds);

  const [ready, setReady] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isRetryingSave, setIsRetryingSave] = useState(false);
  const [renderKey, setRenderKey] = useState(0);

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

  const resumeAt = material.watched ? 0 : material.progress_seconds;
  const isPlaylist = Boolean(material.playlist_id) && !material.youtube_id;
  const resumeIndex = material.playlist_index ?? 0;

  // Direct Embed URL for standard iframe fallback
  const embedSrc = isPlaylist
    ? `https://www.youtube.com/embed/videoseries?list=${material.playlist_id}&index=${resumeIndex}&rel=0&modestbranding=1&fs=1&enablejsapi=1${
        resumeAt > 5 ? `&start=${Math.floor(resumeAt)}` : ""
      }`
    : `https://www.youtube.com/embed/${material.youtube_id}?rel=0&modestbranding=1&fs=1&enablejsapi=1${
        material.playlist_id ? `&list=${material.playlist_id}` : ""
      }${resumeAt > 5 ? `&start=${Math.floor(resumeAt)}` : ""}`;

  // Idempotent completion trigger (fires at most once per material per session)
  const triggerCompletion = useCallback((duration: number) => {
    if (hasCompletedRef.current || materialRef.current.watched) return;
    hasCompletedRef.current = true;
    sessionCompletedMaterials.add(materialRef.current.id);
    onCompletedRef.current(duration);
  }, []);

  // Save current playback progress with 3s delta check and playlist index tracking
  const saveCurrentProgress = useCallback(async (opts?: { force?: boolean }) => {
    const player = playerRef.current;
    if (!player) return;

    try {
      const current = player.getCurrentTime?.() ?? 0;
      const duration = player.getDuration?.() ?? 0;
      if (isNaN(current) || current < 0) return;

      // Skip write if position changed by less than 3 seconds (unless forced on pause/unmount)
      const posDiff = Math.abs(current - lastSavedPositionRef.current);
      if (!opts?.force && posDiff < 3) {
        return;
      }

      let playlistData: { playlist_index?: number; playlist_video_id?: string | null } | undefined;

      if (materialRef.current.playlist_id) {
        const idx = player.getPlaylistIndex?.();
        const videoData = player.getVideoData?.();
        playlistData = {
          playlist_index: typeof idx === "number" ? idx : (materialRef.current.playlist_index ?? 0),
          playlist_video_id: videoData?.video_id || materialRef.current.playlist_video_id || null,
        };
      }

      setIsRetryingSave(true);
      const result = await saveProgress(materialRef.current.id, current, duration, playlistData);
      setIsRetryingSave(false);

      if (result.success) {
        lastSavedPositionRef.current = current;
        setSaveError(null);
      } else {
        setSaveError("Progress not saved");
      }

      updateVideoTelemetry({
        subjectId: materialRef.current.subject_id,
        materialId: materialRef.current.id,
        videoId: materialRef.current.youtube_id || "",
        videoTitle: materialRef.current.title,
        playlistId: materialRef.current.playlist_id || undefined,
        currentTime: current,
        duration,
        isPlaying: playerStateRef.current === window.YT?.PlayerState.PLAYING,
      });
    } catch (err) {
      setIsRetryingSave(false);
      console.warn("[YouTubePlayer] progress error:", err);
      setSaveError("Progress not saved");
    }
  }, []);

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

  // Save progress on tab hide (visibilitychange)
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void saveCurrentProgress({ force: true });
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [saveCurrentProgress]);

  // Keyboard shortcuts: Space (toggle play/pause), ArrowLeft (-10s), ArrowRight (+10s)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          (activeEl as HTMLElement).isContentEditable)
      ) {
        return;
      }

      const player = playerRef.current;
      if (!player) return;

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
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;

    // Reset completion ref for this material
    hasCompletedRef.current =
      sessionCompletedMaterials.has(material.id) || Boolean(material.watched);
    lastSavedPositionRef.current = material.progress_seconds;

    const fallbackTimeout = setTimeout(() => {
      if (!cancelled && !ready) {
        setUseIframeFallback(true);
        setReady(true);
      }
    }, 3500);

    void loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current) return;

      if (!window.YT?.Player) {
        if (!cancelled) {
          setUseIframeFallback(true);
          setReady(true);
        }
        return;
      }

      try {
        const mount = document.createElement("div");
        hostRef.current.replaceChildren(mount);

        const playerVars: Record<string, unknown> = {
          autoplay: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          fs: 1,
        };

        if (material.playlist_id) {
          playerVars["list"] = material.playlist_id;
          playerVars["listType"] = "playlist";
          if (resumeIndex > 0) {
            playerVars["index"] = resumeIndex;
          }
        }

        const player = new window.YT.Player(mount, {
          ...(isPlaylist ? {} : { videoId: material.youtube_id }),
          playerVars,
          events: {
            onReady: () => {
              if (cancelled) return;
              if (fallbackTimeout) clearTimeout(fallbackTimeout);
              setReady(true);

              const iframe = hostRef.current?.querySelector("iframe");
              if (iframe) {
                iframe.setAttribute(
                  "allow",
                  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
                );
                iframe.setAttribute("allowfullscreen", "true");
              }

              // Apply remembered playback speed
              if (playbackRate !== 1) {
                try {
                  player.setPlaybackRate?.(playbackRate);
                } catch {
                  // ignore
                }
              }

              // Resume playlist entry or video timestamp
              if (isPlaylist && resumeIndex > 0) {
                try {
                  player.playVideoAt?.(resumeIndex);
                } catch {
                  // ignore
                }
              }
              if (resumeAt > 2) {
                try {
                  player.seekTo(resumeAt, true);
                } catch {
                  // ignore
                }
              }

              // Periodic progress saving every 10 seconds while PLAYING (not when paused)
              interval = setInterval(() => {
                if (playerStateRef.current === window.YT?.PlayerState.PLAYING) {
                  void saveCurrentProgress();

                  // Completion rule: At least 95 percent of duration watched while video is playing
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
              }, 10000);
            },
            onStateChange: (event: { data: number }) => {
              playerStateRef.current = event.data;

              // Notify background music player to pause when lecture starts
              if (event.data === window.YT?.PlayerState.PLAYING) {
                if (typeof window !== "undefined") {
                  window.dispatchEvent(
                    new CustomEvent("atheneum:lecture:play", {
                      detail: { title: title || materialRef.current.title || "Lecture Video" },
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

              // Save progress on pause
              if (event.data === window.YT?.PlayerState.PAUSED) {
                void saveCurrentProgress({ force: true });
              }

              // Handle playlist item transition
              if (isPlaylist && player.getPlaylistIndex) {
                const currentIdx = player.getPlaylistIndex();
                if (
                  typeof currentIdx === "number" &&
                  currentIdx !== materialRef.current.playlist_index
                ) {
                  void saveCurrentProgress({ force: true });
                }
              }

              // Completion rule: Player reached the ENDED state
              if (event.data === window.YT?.PlayerState.ENDED) {
                void saveCurrentProgress({ force: true });
                if (isPlaylist) {
                  const index = player.getPlaylistIndex?.() ?? 0;
                  const length = player.getPlaylist?.()?.length ?? 0;
                  if (length > 0 && index < length - 1) return;
                }
                const dur = player.getDuration?.() || materialRef.current.duration_seconds;
                triggerCompletion(dur);
              }
            },
            onError: () => {
              if (!cancelled) {
                setUseIframeFallback(true);
                setReady(true);
              }
            },
          },
        });
        playerRef.current = player;
      } catch {
        if (!cancelled) {
          setUseIframeFallback(true);
          setReady(true);
        }
      }
    });

    return () => {
      cancelled = true;
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      if (interval) clearInterval(interval);

      // Save progress on unmount
      void saveCurrentProgress({ force: true });

      const player = playerRef.current;
      if (player) {
        try {
          player.destroy();
        } catch {
          /* already destroyed */
        }
      }
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material.id, renderKey]);

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border bg-black shadow-scholar">
        {!useIframeFallback ? (
          <>
            <div ref={hostRef} className="absolute inset-0 h-full w-full" />
            {!ready && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <span className="eyebrow text-white/80">Preparing lecture…</span>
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
            allowFullScreen
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {material.watched
              ? "Completed"
              : isPlaylist && (material.playlist_index ?? 0) > 0
                ? `Resuming at video #${(material.playlist_index ?? 0) + 1}${
                    material.progress_seconds > 0
                      ? ` (${formatDuration(material.progress_seconds)})`
                      : ""
                  }`
                : material.progress_seconds > 0
                  ? `Resuming at ${formatDuration(material.progress_seconds)}`
                  : "Not yet started"}
          </span>

          {saveError && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
              <AlertCircle className="h-3 w-3" />
              <span>{saveError}</span>
              <button
                type="button"
                className="underline hover:text-amber-700 dark:hover:text-amber-300 ml-1 cursor-pointer font-medium"
                onClick={() => void saveCurrentProgress({ force: true })}
                disabled={isRetryingSave}
              >
                {isRetryingSave ? "Retrying…" : "Retry"}
              </button>
            </span>
          )}

          {useIframeFallback && (
            <span className="text-[11px] text-muted-foreground/80">(Standard Embed Mode)</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Playback speed selector */}
          {!useIframeFallback && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground"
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

          {playerRef.current && !material.watched && !useIframeFallback && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs px-2 gap-1"
              onClick={() => playerRef.current?.seekTo(0, true)}
              aria-label="Restart lecture from beginning"
            >
              <RotateCcw className="h-3 w-3" /> Restart
            </Button>
          )}

          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setReady(false);
              setUseIframeFallback((prev) => !prev);
              setRenderKey((k) => k + 1);
            }}
            title="Switch player engine or reload video"
            aria-label={useIframeFallback ? "Switch to JavaScript player" : "Reload video player"}
          >
            <RefreshCw className="h-3 w-3" />
            <span>{useIframeFallback ? "Use JS Player" : "Reload"}</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span>{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
