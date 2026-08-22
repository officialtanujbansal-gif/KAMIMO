import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDuration, loadYouTubeApi } from "@/lib/youtube";
import type { Material } from "@/lib/atheneum";
import { saveProgress } from "@/lib/atheneum";
import { updateVideoTelemetry } from "@/lib/sessionTelemetry";
import { Maximize2, Minimize2, RotateCcw, AlertCircle, RefreshCw } from "lucide-react";

type YTPlayer = {
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getPlaylist?: () => string[] | null;
  getPlaylistIndex?: () => number;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
      PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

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
  const [ready, setReady] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resumeAt] = useState(material.watched ? 0 : material.progress_seconds);
  const [renderKey, setRenderKey] = useState(0);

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

  const isPlaylist = Boolean(material.playlist_id) && !material.youtube_id;
  const targetId = material.youtube_id || material.playlist_id || "";

  // Direct Embed URL for standard iframe fallback
  const embedSrc = isPlaylist
    ? `https://www.youtube.com/embed/videoseries?list=${material.playlist_id}&rel=0&modestbranding=1&fs=1&enablejsapi=1`
    : `https://www.youtube.com/embed/${material.youtube_id}?rel=0&modestbranding=1&fs=1&enablejsapi=1${
        material.playlist_id ? `&list=${material.playlist_id}` : ""
      }${resumeAt > 5 ? `&start=${Math.floor(resumeAt)}` : ""}`;

  useEffect(() => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;
    // Safety timeout: If YT.Player doesn't initialize within 3.5s, switch to standard iframe embed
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

              if (resumeAt > 2) {
                try {
                  player.seekTo(resumeAt, true);
                } catch {
                  // ignore
                }
              }

              interval = setInterval(() => {
                try {
                  const current = player.getCurrentTime();
                  const duration = player.getDuration();
                  if (!duration) return;
                  void saveProgress(material.id, current, duration);
                  updateVideoTelemetry({
                    subjectId: material.subject_id,
                    materialId: material.id,
                    videoId: material.youtube_id || "",
                    videoTitle: material.title,
                    playlistId: material.playlist_id || undefined,
                    currentTime: current,
                    duration,
                    isPlaying: true,
                  });
                  if (!isPlaylist && duration - current < 15) onCompleted(duration);
                } catch {
                  /* player not ready */
                }
              }, 3000);
            },
            onStateChange: (event: { data: number }) => {
              if (event.data !== window.YT?.PlayerState.ENDED) return;
              if (isPlaylist) {
                const index = player.getPlaylistIndex?.() ?? 0;
                const length = player.getPlaylist?.()?.length ?? 0;
                if (length > 0 && index < length - 1) return;
              }
              try {
                onCompleted(player.getDuration());
              } catch {
                onCompleted(material.duration_seconds);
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
      const player = playerRef.current;
      if (player) {
        try {
          const current = player.getCurrentTime();
          const duration = player.getDuration();
          if (duration) void saveProgress(material.id, current, duration);
          player.destroy();
        } catch {
          /* already gone */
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
        <div className="flex items-center gap-2">
          <span>
            {material.watched
              ? "Completed"
              : material.progress_seconds > 0
                ? `Resuming at ${formatDuration(material.progress_seconds)}`
                : "Not yet started"}
          </span>
          {useIframeFallback && (
            <span className="text-[11px] text-muted-foreground/80">(Standard Embed Mode)</span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {playerRef.current && !material.watched && !useIframeFallback && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 text-xs px-2 gap-1"
              onClick={() => playerRef.current?.seekTo(0, true)}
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
          >
            {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span>{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
