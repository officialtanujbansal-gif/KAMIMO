import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getPlaylistItems } from "@/lib/playlist.functions";
import { type Material, useDeleteMaterial } from "@/lib/atheneum";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Play,
  ListVideo,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Layers,
  RotateCcw,
  Radio,
  Bookmark,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Trash2,
  X,
  Share2,
} from "lucide-react";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { useFeatureFlags } from "@/lib/featureFlags";
import {
  updateVideoTelemetry,
  getVideoTelemetry,
  getLastSessionMarker,
  onSeekRequest,
  formatTime,
} from "@/lib/sessionTelemetry";
import { loadYouTubeApi } from "@/lib/youtube";
import { cn } from "@/lib/utils";

interface SubjectPlaylistHeroProps {
  playlists?: Material[];
  videos?: Material[];
  subjectName: string;
  subjectColor?: string;
  subjectId?: string;
  readOnly?: boolean;
  onRemovePlaylist?: (materialId: string) => void | Promise<void>;
}

export function SubjectPlaylistHero({
  playlists,
  videos,
  subjectName,
  subjectColor = "#1e3a8a",
  subjectId,
  readOnly = false,
  onRemovePlaylist,
}: SubjectPlaylistHeroProps) {
  const deleteMaterial = useDeleteMaterial();
  const [playlistToRemove, setPlaylistToRemove] = useState<Material | null>(null);

  // Unify list of all video/playlist materials
  const videoList = useMemo(() => {
    const list = playlists ?? videos ?? [];
    return list.filter(
      (m) =>
        m.kind === "video" ||
        m.kind === "playlist" ||
        Boolean(m.playlist_id) ||
        Boolean(m.youtube_id),
    );
  }, [playlists, videos]);

  const { isEnabled } = useFeatureFlags();
  const [selectedPlaylistIndex, setSelectedPlaylistIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [showQueue, setShowQueue] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [playbackTime, setPlaybackTime] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });

  const handleShareCurrent = () => {
    const videoUrl = singleYoutubeId
      ? `https://www.youtube.com/watch?v=${singleYoutubeId}`
      : playlistId
        ? `https://www.youtube.com/playlist?list=${playlistId}`
        : window.location.href;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(videoUrl);
      toast.success("Lecture link copied to clipboard!");
    } else {
      toast.info(`Lecture link: ${videoUrl}`);
    }
  };

  const [isFullscreen, setIsFullscreen] = useState(false);

  const activeMaterial = videoList[selectedPlaylistIndex] || videoList[0];
  const effectiveSubjectId = subjectId || activeMaterial?.subject_id || "subject-vault";
  const isPlaylistKind =
    activeMaterial?.kind === "playlist" || Boolean(activeMaterial?.playlist_id);
  const playlistId = activeMaterial?.playlist_id;
  const singleYoutubeId = activeMaterial?.youtube_id;

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const videoWrapperRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<{
    destroy?: () => void;
    seekTo?: (seconds: number, allowSeekAhead: boolean) => void;
    playVideo?: () => void;
    pauseVideo?: () => void;
    getCurrentTime?: () => number;
    getDuration?: () => number;
  } | null>(null);
  const pendingSeekRef = useRef<number | null>(null);

  const handleToggleFullscreen = useCallback(() => {
    const container = videoWrapperRef.current || playerContainerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void container.requestFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Keyboard shortcut: F for fullscreen
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "textarea" || activeTag === "select") {
        return;
      }
      if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        handleToggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleToggleFullscreen]);

  const query = useQuery({
    queryKey: ["playlist-items", playlistId],
    queryFn: () => getPlaylistItems(playlistId, true),
    enabled: Boolean(playlistId),
    staleTime: 10 * 60 * 1000,
  });

  const playlistData = query.data?.playlist;
  const items = useMemo(() => {
    if (isPlaylistKind) {
      return query.data?.items ?? [];
    }
    if (singleYoutubeId) {
      return [
        {
          id: singleYoutubeId,
          title: activeMaterial?.title || "Video Lecture",
          thumbnail: `https://i.ytimg.com/vi/${singleYoutubeId}/hqdefault.jpg`,
          duration: "",
          position: 0,
        },
      ];
    }
    return [];
  }, [isPlaylistKind, query.data?.items, singleYoutubeId, activeMaterial]);

  const isLoading = query.isLoading && Boolean(playlistId);

  // Read saved session bookmark if available
  const savedSession = useMemo(() => {
    return getVideoTelemetry(effectiveSubjectId) || getLastSessionMarker(effectiveSubjectId)?.video;
  }, [effectiveSubjectId]);

  // Determine current active video to play
  const currentVideo = useMemo(() => {
    if (activeVideoId) {
      return items.find((v) => v.id === activeVideoId) ?? null;
    }
    if (singleYoutubeId) {
      return {
        id: singleYoutubeId,
        title: activeMaterial?.title || "Video Lecture",
        thumbnail: `https://i.ytimg.com/vi/${singleYoutubeId}/hqdefault.jpg`,
        duration: "",
        position: 0,
      };
    }
    return items[0] ?? null;
  }, [activeVideoId, items, singleYoutubeId, activeMaterial]);

  const currentIndex = useMemo(() => {
    if (!currentVideo) return -1;
    return items.findIndex((it) => it.id === currentVideo.id);
  }, [items, currentVideo]);

  const currentVideoPosition = useMemo(() => {
    return currentIndex >= 0 ? currentIndex + 1 : 1;
  }, [currentIndex]);

  const handleNextVideo = () => {
    if (currentIndex >= 0 && currentIndex < items.length - 1) {
      setActiveVideoId(items[currentIndex + 1].id);
      setIsPlaying(true);
    }
  };

  const handlePreviousVideo = () => {
    if (currentIndex > 0) {
      setActiveVideoId(items[currentIndex - 1].id);
      setIsPlaying(true);
    }
  };

  // Filter queue based on search
  const filteredVideos = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.channelTitle && v.channelTitle.toLowerCase().includes(q)),
    );
  }, [items, searchQuery]);

  // Handle seeking / video switching from external triggers (e.g. Scratchpad timestamps)
  useEffect(() => {
    const unsubscribe = onSeekRequest((detail) => {
      if (detail.videoId && detail.videoId !== currentVideo?.id) {
        setActiveVideoId(detail.videoId);
      }
      setIsPlaying(true);
      pendingSeekRef.current = detail.seconds;

      if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === "function") {
        try {
          ytPlayerRef.current.seekTo(detail.seconds, true);
          if (detail.autoPlay !== false && typeof ytPlayerRef.current.playVideo === "function") {
            ytPlayerRef.current.playVideo();
          }
          pendingSeekRef.current = null;
        } catch {
          // ignore
        }
      }
    });
    return unsubscribe;
  }, [currentVideo?.id]);

  // Direct Embed URL for standard iframe fallback
  const originParam =
    typeof window !== "undefined" &&
    (window.location.origin.startsWith("http://") || window.location.origin.startsWith("https://"))
      ? window.location.origin
      : "";
  const originQs = originParam ? `&origin=${encodeURIComponent(originParam)}` : "";

  const directEmbedUrl = useMemo(() => {
    const vid = currentVideo?.id || singleYoutubeId;
    if (vid) {
      return `https://www.youtube.com/embed/${vid}?autoplay=1&rel=0&modestbranding=1&fs=1&enablejsapi=1${originQs}${
        playlistId ? `&list=${playlistId}` : ""
      }`;
    }
    if (playlistId) {
      return `https://www.youtube.com/embed/videoseries?list=${playlistId}&autoplay=1&rel=0&modestbranding=1&fs=1&enablejsapi=1${originQs}`;
    }
    return "";
  }, [currentVideo?.id, singleYoutubeId, playlistId, originQs]);

  // Keep telemetry metadata in a ref so label changes never tear down the active player
  const telemetryMetaRef = useRef({
    effectiveSubjectId,
    subjectName,
    activeMaterialTitle: activeMaterial.title,
    currentVideoTitle: currentVideo?.title,
    currentVideoPosition,
  });
  telemetryMetaRef.current = {
    effectiveSubjectId,
    subjectName,
    activeMaterialTitle: activeMaterial.title,
    currentVideoTitle: currentVideo?.title,
    currentVideoPosition,
  };

  // YouTube IFrame API Player Initialization
  useEffect(() => {
    if (!isPlaying || useIframeFallback) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy?.();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
      return;
    }

    let intervalId: ReturnType<typeof setInterval> | null = null;
    let fallbackTimeout: ReturnType<typeof setTimeout> | null = null;
    let isCancelled = false;

    // Safety timeout: If YT.Player doesn't initialize within 5s, switch to standard iframe embed
    fallbackTimeout = setTimeout(() => {
      if (!isCancelled && !ytPlayerRef.current) {
        setUseIframeFallback(true);
      }
    }, 5000);

    loadYouTubeApi().then(() => {
      if (isCancelled || !playerContainerRef.current) return;

      if (!window.YT?.Player) {
        if (fallbackTimeout) clearTimeout(fallbackTimeout);
        if (!isCancelled) setUseIframeFallback(true);
        return;
      }

      try {
        const mount = playerContainerRef.current;
        mount.replaceChildren();
        const targetDiv = document.createElement("div");
        targetDiv.className = "h-full w-full";
        mount.appendChild(targetDiv);

        const targetVideoId = currentVideo?.id || singleYoutubeId || "";

        const player = new window.YT.Player(targetDiv, {
          videoId: targetVideoId || undefined,
          playerVars: {
            autoplay: 1,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            fs: 1,
            ...(originParam ? { origin: originParam } : {}),
            ...(isPlaylistKind && playlistId && !targetVideoId
              ? { list: playlistId, listType: "playlist" }
              : {}),
          },
          events: {
            onReady: () => {
              if (isCancelled) return;
              if (fallbackTimeout) clearTimeout(fallbackTimeout);

              const iframe = mount.querySelector("iframe");
              if (iframe) {
                iframe.setAttribute(
                  "allow",
                  "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
                );
                iframe.setAttribute("allowfullscreen", "true");
                iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
              }

              if (pendingSeekRef.current !== null && pendingSeekRef.current > 0) {
                player.seekTo(pendingSeekRef.current, true);
                pendingSeekRef.current = null;
              }

              intervalId = setInterval(() => {
                try {
                  const meta = telemetryMetaRef.current;
                  const current = player.getCurrentTime() || 0;
                  const duration = player.getDuration() || 0;
                  setPlaybackTime({ current, duration });

                  updateVideoTelemetry({
                    subjectId: meta.effectiveSubjectId,
                    subjectName: meta.subjectName,
                    videoId: currentVideo?.id || targetVideoId,
                    videoTitle: meta.currentVideoTitle || meta.activeMaterialTitle,
                    playlistId: playlistId || undefined,
                    playlistIndex: meta.currentVideoPosition,
                    currentTime: current,
                    duration,
                    isPlaying: true,
                  });
                } catch {
                  // player not ready
                }
              }, 1500);
            },
            onStateChange: (event: { data: number }) => {
              try {
                const meta = telemetryMetaRef.current;
                const current = player.getCurrentTime() || 0;
                const duration = player.getDuration() || 0;
                const isPl = event.data === window.YT?.PlayerState.PLAYING;

                // Notify background music player to pause when lecture starts
                if (isPl) {
                  if (typeof window !== "undefined") {
                    window.dispatchEvent(
                      new CustomEvent("atheneum:lecture:play", {
                        detail: {
                          title:
                            meta.currentVideoTitle || meta.activeMaterialTitle || "Lecture Video",
                        },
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

                updateVideoTelemetry({
                  subjectId: meta.effectiveSubjectId,
                  subjectName: meta.subjectName,
                  videoId: currentVideo?.id || targetVideoId,
                  videoTitle: meta.currentVideoTitle || meta.activeMaterialTitle,
                  playlistId: playlistId || undefined,
                  playlistIndex: meta.currentVideoPosition,
                  currentTime: current,
                  duration,
                  isPlaying: isPl,
                });
              } catch {
                // ignore
              }
            },
            onError: () => {
              if (fallbackTimeout) clearTimeout(fallbackTimeout);
              if (!isCancelled) setUseIframeFallback(true);
            },
          },
        });

        ytPlayerRef.current = player;
      } catch {
        if (fallbackTimeout) clearTimeout(fallbackTimeout);
        if (!isCancelled) setUseIframeFallback(true);
      }
    });

    return () => {
      isCancelled = true;
      if (fallbackTimeout) clearTimeout(fallbackTimeout);
      if (intervalId) clearInterval(intervalId);
      if (ytPlayerRef.current) {
        try {
          const meta = telemetryMetaRef.current;
          const cur = ytPlayerRef.current.getCurrentTime?.() || 0;
          const dur = ytPlayerRef.current.getDuration?.() || 0;
          if (cur > 0) {
            updateVideoTelemetry({
              subjectId: meta.effectiveSubjectId,
              subjectName: meta.subjectName,
              videoId: currentVideo?.id || singleYoutubeId || "",
              videoTitle: meta.currentVideoTitle || meta.activeMaterialTitle,
              playlistId: playlistId || undefined,
              playlistIndex: meta.currentVideoPosition,
              currentTime: cur,
              duration: dur,
              isPlaying: false,
            });
          }
          ytPlayerRef.current.destroy?.();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [
    isPlaying,
    useIframeFallback,
    currentVideo?.id,
    playlistId,
    singleYoutubeId,
    originParam,
    isPlaylistKind,
  ]);

  if (!activeMaterial || videoList.length === 0) {
    return null;
  }

  const bestThumbnail =
    playlistData?.thumbnail ||
    items[0]?.thumbnail ||
    (singleYoutubeId ? `https://i.ytimg.com/vi/${singleYoutubeId}/hqdefault.jpg` : "");

  const displayTitle = playlistData?.title || activeMaterial.title;
  const channelName = playlistData?.channelTitle;
  const totalCount = isPlaylistKind ? playlistData?.itemCount || items.length : 1;

  const handleResumeSession = () => {
    if (!savedSession) return;
    if (savedSession.videoId && savedSession.videoId !== currentVideo?.id) {
      setActiveVideoId(savedSession.videoId);
    }
    pendingSeekRef.current = savedSession.currentTime || 0;
    setIsPlaying(true);
  };

  const handleConfirmRemove = async () => {
    if (!playlistToRemove) return;
    try {
      if (onRemovePlaylist) {
        await onRemovePlaylist(playlistToRemove.id);
      } else {
        await deleteMaterial.mutateAsync(playlistToRemove.id);
      }
      toast.success(`Removed "${playlistToRemove.title || "playlist"}" from subject`);
      setSelectedPlaylistIndex(0);
      setActiveVideoId(null);
      setIsPlaying(false);
      setPlaylistToRemove(null);
    } catch (err) {
      console.error("Failed to remove playlist material:", err);
      toast.error("Failed to remove playlist from subject");
    }
  };

  return (
    <div
      id="subject-playlist-hero"
      className="relative mt-6 overflow-hidden rounded-xl border border-border bg-card transition-all duration-300"
    >
      {/* Accent strip */}
      <div
        className="h-1 w-full"
        style={{
          backgroundColor: subjectColor || "#2563EB",
        }}
      />

      <div className="p-5 sm:p-7">
        {/* Video / Playlist Switcher if multiple video items exist in subject */}
        {videoList.length > 1 && (
          <div className="mb-4 flex flex-wrap items-center gap-2 border-b pb-3">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Layers className="h-3.5 w-3.5" /> Video Lectures & Playlists ({videoList.length}):
            </span>
            {videoList.map((pl, idx) => (
              <div
                key={pl.id}
                className={cn(
                  "group inline-flex items-center rounded-full text-xs font-medium transition-all",
                  selectedPlaylistIndex === idx
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "bg-muted hover:bg-muted/80 text-muted-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistIndex(idx);
                    setActiveVideoId(null);
                    setIsPlaying(false);
                    setUseIframeFallback(false);
                  }}
                  className="px-3 py-1 text-xs truncate max-w-[200px]"
                >
                  {pl.title}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlaylistToRemove(pl);
                    }}
                    className={cn(
                      "pr-2 pl-0.5 py-1 text-muted-foreground hover:text-destructive transition-colors",
                      selectedPlaylistIndex === idx &&
                        "text-primary-foreground/80 hover:text-white",
                    )}
                    title={`Remove ${pl.title}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Resume Previous Session Banner if available and not currently playing */}
        {!isPlaying && savedSession && savedSession.currentTime > 5 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-amber-500 shrink-0" />
              <div>
                <span className="font-semibold text-foreground">Last Session Checkpoint:</span>{" "}
                <span className="text-muted-foreground">
                  {savedSession.videoTitle || "Lecture"} at{" "}
                  <strong className="text-amber-600 dark:text-amber-400 font-mono">
                    [{formatTime(savedSession.currentTime)}]
                  </strong>
                  {savedSession.playlistIndex ? ` (Lecture #${savedSession.playlistIndex})` : ""}
                </span>
              </div>
            </div>
            <Button
              size="sm"
              variant="default"
              onClick={handleResumeSession}
              className="h-7 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs px-3 shadow-sm gap-1.5"
            >
              <RotateCcw className="h-3 w-3" /> Resume Playback
            </Button>
          </div>
        )}

        {/* Unified 2-Column Split Layout */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          {/* Left Column: Video Player Container */}
          <div className="lg:col-span-6 xl:col-span-5">
            <div
              ref={videoWrapperRef}
              className="group relative aspect-video w-full overflow-hidden rounded-xl border border-border/60 bg-muted shadow-md"
            >
              {isPlaying ? (
                useIframeFallback ? (
                  <iframe
                    key={directEmbedUrl}
                    src={directEmbedUrl}
                    title={currentVideo?.title || displayTitle}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                    allowFullScreen
                  />
                ) : (
                  <div ref={playerContainerRef} className="h-full w-full bg-black relative" />
                )
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(true);
                    if (!items[0] && playlistId) {
                      setUseIframeFallback(true);
                    }
                  }}
                  aria-label={`Play video: ${displayTitle}`}
                  className="relative h-full w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {bestThumbnail ? (
                    <img
                      src={bestThumbnail}
                      alt={`Thumbnail for ${displayTitle}`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="eager"
                      onError={(e) => {
                        if (singleYoutubeId) {
                          e.currentTarget.src = `https://i.ytimg.com/vi/${singleYoutubeId}/hqdefault.jpg`;
                        }
                      }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#1A1A1D]">
                      <ListVideo className="h-12 w-12 text-[#F3F2EE]/45" />
                    </div>
                  )}

                  {/* Gradient Overlay */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent transition-opacity group-hover:opacity-90" />

                  {/* Play Button Badge */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/95 text-primary-foreground shadow-2xl backdrop-blur-sm transition-all duration-300 group-hover:scale-110 group-hover:bg-primary">
                      <Play className="ml-1 h-7 w-7 fill-current" />
                    </div>
                  </div>

                  {/* Bottom Stats Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-3 text-white">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-md">
                        {isPlaylistKind && totalCount > 0
                          ? `${totalCount} lectures`
                          : "Video Lecture"}
                      </span>
                      <span className="flex items-center gap-1 bg-black/60 backdrop-blur-sm px-2 py-1 rounded-md">
                        <Sparkles className="h-3 w-3 text-amber-400" /> Start Watching
                      </span>
                    </div>
                  </div>
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Playlist Info, Actions & Metadata */}
          <div className="flex flex-col justify-between space-y-4 lg:col-span-6 xl:col-span-7">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-primary/30 bg-primary/10 text-primary font-medium text-xs px-2.5 py-0.5"
                  >
                    <ListVideo className="mr-1.5 h-3.5 w-3.5" />
                    {isPlaylistKind ? "YouTube Course Playlist" : "YouTube Lecture Video"}
                  </Badge>
                  {channelName && (
                    <span className="text-xs text-muted-foreground font-medium">
                      By <strong className="text-foreground">{channelName}</strong>
                    </span>
                  )}
                  {isPlaylistKind && totalCount > 0 && (
                    <Badge variant="secondary" className="text-[11px]">
                      {totalCount} videos loaded
                    </Badge>
                  )}
                  {isPlaying && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                      <Radio className="h-3 w-3" />
                      Live Playback
                    </span>
                  )}
                </div>

                {/* Player Controls */}
                <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border/60">
                  {isPlaying && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setUseIframeFallback((prev) => !prev)}
                      className="h-6 text-[11px] px-2 gap-1 text-muted-foreground hover:text-foreground"
                      title={useIframeFallback ? "Switch to JS Player" : "Switch to Embed Player"}
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>{useIframeFallback ? "JS Player" : "Embed"}</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleToggleFullscreen}
                    className="h-6 text-[11px] px-2 gap-1 text-muted-foreground hover:text-foreground"
                    title="Fullscreen [Press F]"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-3 w-3" />
                    ) : (
                      <Maximize2 className="h-3 w-3" />
                    )}
                    <span>Fullscreen</span>
                  </Button>
                </div>
              </div>

              <h2 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground leading-snug">
                {currentVideo?.title || displayTitle}
              </h2>

              {currentVideo && isPlaying && (
                <div className="rounded-lg bg-primary/5 border border-primary/20 p-2.5 text-xs flex items-center justify-between">
                  <div className="truncate mr-2">
                    <span className="text-muted-foreground">Lecture #{currentVideoPosition}: </span>
                    <strong className="text-foreground font-medium">{currentVideo.title}</strong>
                  </div>
                  {items.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0"
                        disabled={currentIndex <= 0}
                        onClick={handlePreviousVideo}
                        title="Previous Lecture"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="text-[11px] text-muted-foreground">
                        {currentVideoPosition}/{items.length}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 p-0"
                        disabled={currentIndex >= items.length - 1}
                        onClick={handleNextVideo}
                        title="Next Lecture"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {playlistData?.description && (
                <p className="line-clamp-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {playlistData.description}
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                size="default"
                onClick={() => {
                  setIsPlaying(true);
                  if (!currentVideo && items[0]) {
                    setActiveVideoId(items[0].id);
                  } else if (!items[0] && playlistId) {
                    setUseIframeFallback(true);
                  }
                }}
              >
                <Play className="mr-2 h-4 w-4 fill-current" />
                {isPlaying ? "Now Playing" : isPlaylistKind ? "Play Playlist" : "Play Lecture"}
              </Button>

              {isPlaylistKind && (
                <Button
                  variant="outline"
                  size="default"
                  onClick={() => setShowQueue((v) => !v)}
                  className="border-border/80 bg-card hover:bg-muted"
                >
                  <ListVideo className="mr-2 h-4 w-4 text-primary" />
                  {showQueue
                    ? "Hide Video Queue"
                    : `View Full Queue (${items.length || totalCount})`}
                  {showQueue ? (
                    <ChevronUp className="ml-2 h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="ml-2 h-3.5 w-3.5" />
                  )}
                </Button>
              )}

              {/* One AI Help Button */}
              {isEnabled("ai_tutor") && (
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={() =>
                    openAiAssistant({
                      subject: subjectName,
                      subjectId: effectiveSubjectId,
                      materialId: activeMaterial?.id,
                      initialQuestion: `Summarize the core concepts in this lecture: "${currentVideo?.title || displayTitle}"`,
                    })
                  }
                  className="border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary gap-2"
                  title="Open AI Apps (Gemini, ChatGPT, Claude & more)"
                >
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>AI Apps</span>
                </Button>
              )}

              {/* One Share Button */}
              <Button
                type="button"
                variant="outline"
                size="default"
                onClick={handleShareCurrent}
                className="border-border/80 bg-card hover:bg-muted gap-2 text-foreground"
                title="Share this lecture"
              >
                <Share2 className="h-4 w-4 text-sky-500" />
                <span>Share</span>
              </Button>

              {!readOnly && activeMaterial && (
                <Button
                  type="button"
                  variant="ghost"
                  size="default"
                  onClick={() => setPlaylistToRemove(activeMaterial)}
                  className="text-xs text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5"
                  title="Remove this playlist from this subject"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove Playlist</span>
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Full Playlist Video Queue */}
        {showQueue && isPlaylistKind && (
          <div className="mt-6 border-t pt-5">
            <div className="mb-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-lg font-medium">
                  Complete Lecture Queue ({items.length} videos)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Select any lecture to play instantly in high-definition
                </p>
              </div>

              {items.length > 5 && (
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search lectures in playlist…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              )}
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
                <Clock className="mr-2 h-4 w-4 animate-spin text-primary" /> Loading course playlist
                from YouTube…
              </div>
            ) : filteredVideos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border/80 bg-muted/30 p-6 text-center">
                {searchQuery ? (
                  <p className="text-xs text-muted-foreground">
                    No lectures match &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="mx-auto max-w-md space-y-3">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-500">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-foreground">
                        {query.data?.error
                          ? "Playlist Indexing Notice"
                          : "No video entries returned"}
                      </h4>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        {query.data?.error ||
                          "YouTube was unable to index individual videos for this playlist. It might be unlisted or restricted, but direct playback is still available."}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => {
                          setUseIframeFallback(true);
                          setIsPlaying(true);
                        }}
                        className="h-7 text-xs"
                      >
                        <Play className="mr-1.5 h-3.5 w-3.5 fill-current" /> Stream Playlist
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void query.refetch()}
                        className="h-7 text-xs"
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry Load
                      </Button>
                      {playlistId && (
                        <Button asChild size="sm" variant="ghost" className="h-7 text-xs">
                          <a
                            href={`https://www.youtube.com/playlist?list=${playlistId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open on YouTube
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-[30rem] overflow-y-auto pr-1">
                {filteredVideos.map((video, idx) => {
                  const isActive = (currentVideo?.id ?? items[0]?.id) === video.id && isPlaying;
                  const itemIndex =
                    typeof video.position === "number" ? video.position + 1 : idx + 1;

                  return (
                    <button
                      key={video.id + idx}
                      type="button"
                      onClick={() => {
                        setActiveVideoId(video.id);
                        setIsPlaying(true);
                      }}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-2.5 text-left transition-all hover:bg-muted/70 group/item",
                        isActive
                          ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                          : "border-border/60 bg-card/60",
                      )}
                    >
                      <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <img
                          src={
                            video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
                          }
                          alt={video.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform group-hover/item:scale-105"
                          onError={(e) => {
                            e.currentTarget.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
                          }}
                        />
                        <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[9px] font-mono text-white">
                          {video.duration || `#${itemIndex}`}
                        </span>
                        {isActive && (
                          <div className="absolute inset-0 flex items-center justify-center bg-primary/40 backdrop-blur-[1px]">
                            <Play className="h-5 w-5 fill-white text-white" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          Lecture {itemIndex}
                        </span>
                        <h4
                          className={cn(
                            "line-clamp-2 text-xs font-medium leading-snug",
                            isActive ? "text-primary font-semibold" : "text-foreground",
                          )}
                          title={video.title}
                        >
                          {video.title}
                        </h4>
                        {isActive && (
                          <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-primary">
                            <CheckCircle2 className="h-3 w-3" /> Now playing
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Playlist Removal Confirmation Dialog */}
      <AlertDialog
        open={Boolean(playlistToRemove)}
        onOpenChange={(open) => {
          if (!open) setPlaylistToRemove(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Playlist from Subject</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove &ldquo;{playlistToRemove?.title || "this playlist"}
              &rdquo; from {subjectName}? This will unlink the playlist material from this subject.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmRemove}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Playlist
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
