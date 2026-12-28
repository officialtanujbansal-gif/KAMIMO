import { useEffect, useState, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { getPlaylistItems, type PlaylistItem } from "@/lib/playlist.functions";
import {
  Loader2,
  Search,
  Video,
  Sparkles,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Tv,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { getSavedVideoPosition } from "@/lib/videoResume";
import type { Material } from "@/lib/atheneum";

export type PlaylistVideo = PlaylistItem;

const DEFAULT_SAMPLE_PLAYLIST: PlaylistVideo[] = [
  {
    id: "dQw4w9WgXcQ",
    title: "Lecture 1 — Foundations and first principles",
    duration: "3:33",
    thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg",
  },
  {
    id: "9bZkp7q19f0",
    title: "Lecture 2 — Structures of argument",
    duration: "4:13",
    thumbnail: "https://i.ytimg.com/vi/9bZkp7q19f0/mqdefault.jpg",
  },
  {
    id: "3JZ_D3ELwOQ",
    title: "Lecture 3 — Method and measurement",
    duration: "5:02",
    thumbnail: "https://i.ytimg.com/vi/3JZ_D3ELwOQ/mqdefault.jpg",
  },
  {
    id: "kJQP7kiw5Fk",
    title: "Lecture 4 — Comparative readings",
    duration: "4:42",
    thumbnail: "https://i.ytimg.com/vi/kJQP7kiw5Fk/mqdefault.jpg",
  },
  {
    id: "OPf0YbXqDm0",
    title: "Lecture 5 — Synthesis and revision",
    duration: "4:31",
    thumbnail: "https://i.ytimg.com/vi/OPf0YbXqDm0/mqdefault.jpg",
  },
];

export function PlaylistViewer({
  videos,
  title = "Playlist",
  playlistId: rawPlaylistId,
}: {
  videos?: PlaylistVideo[];
  title?: string;
  playlistId?: string | undefined;
}) {
  const playlistId = useMemo(() => {
    const trimmed = (rawPlaylistId || "").trim();
    if (!trimmed) return undefined;
    if (trimmed.includes("list=") || trimmed.startsWith("http")) {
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
  }, [rawPlaylistId]);

  const query = useQuery({
    queryKey: ["playlist-items", playlistId],
    queryFn: () => getPlaylistItems(playlistId, true),
    enabled: Boolean(playlistId) && !videos,
    staleTime: 10 * 60 * 1000,
  });

  const playlistMeta = query.data?.playlist;
  const rawList: PlaylistVideo[] = useMemo(() => {
    return videos ?? query.data?.items ?? (playlistId ? [] : DEFAULT_SAMPLE_PLAYLIST);
  }, [videos, query.data?.items, playlistId]);

  const [activeId, setActiveId] = useState<string>("");
  const [userPickedVideo, setUserPickedVideo] = useState(false);
  const [filterText, setFilterText] = useState<string>("");

  useEffect(() => {
    setActiveId("");
    setUserPickedVideo(false);
  }, [playlistId]);

  useEffect(() => {
    if (rawList.length > 0 && (!activeId || !rawList.some((v) => v.id === activeId))) {
      setActiveId(rawList[0].id);
    }
  }, [activeId, rawList]);

  const currentIndex = useMemo(() => {
    return rawList.findIndex((v) => v.id === activeId);
  }, [rawList, activeId]);

  const filteredList = useMemo(() => {
    if (!filterText.trim()) return rawList;
    const q = filterText.toLowerCase();
    return rawList.filter(
      (v) =>
        v.title.toLowerCase().includes(q) ||
        (v.channelTitle && v.channelTitle.toLowerCase().includes(q)),
    );
  }, [rawList, filterText]);

  const active = useMemo(() => {
    return rawList.find((v) => v.id === activeId) ?? rawList[0];
  }, [rawList, activeId]);

  const loading = Boolean(playlistId) && !videos && query.isLoading;
  const metaError =
    query.data?.error ?? (query.isError ? "Playlist metadata is unavailable." : null);

  const displayTitle = playlistMeta?.title || active?.title || title;
  const playerWrapperRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    const el = playerWrapperRef.current;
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

  const handleNext = () => {
    if (currentIndex >= 0 && currentIndex < rawList.length - 1) {
      setUserPickedVideo(true);
      setActiveId(rawList[currentIndex + 1].id);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setUserPickedVideo(true);
      setActiveId(rawList[currentIndex - 1].id);
    }
  };

  const activeResumeKey = active?.id
    ? `${playlistId || "pl"}::${active.id}`
    : `pl::${playlistId || "solo"}`;

  const hasPlayableSource = Boolean(active?.id || playlistId);

  const playerMaterial = useMemo<Material>(
    () => ({
      id: activeResumeKey,
      user_id: "",
      subject_id: "",
      title: active?.title ?? title,
      kind: active?.id ? "video" : "playlist",
      url: active?.id
        ? `https://www.youtube.com/watch?v=${active.id}`
        : `https://www.youtube.com/playlist?list=${playlistId || ""}`,
      youtube_id: active?.id ?? null,
      playlist_id: playlistId || null,
      playlist_index: currentIndex >= 0 ? currentIndex : 0,
      playlist_video_id: active?.id ?? null,
      file_path: null,
      progress_seconds: getSavedVideoPosition(activeResumeKey, active?.id),
      duration_seconds: 0,
      watched: false,
      notes: "",
      sort_order: 0,
      created_at: "",
      updated_at: "",
    }),
    [active?.id, active?.title, activeResumeKey, currentIndex, playlistId, title],
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div
          ref={playerWrapperRef}
          className="group relative aspect-video w-full overflow-hidden rounded-xl border bg-black shadow-scholar"
        >
          {hasPlayableSource ? (
            <YouTubePlayer
              key={activeResumeKey}
              material={playerMaterial}
              resumeKey={activeResumeKey}
              autoplay={userPickedVideo}
              fillContainer
              compactBar
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted text-muted-foreground">
              <Tv className="h-8 w-8" />
              <p className="text-sm">Select a video from the playlist queue</p>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-[11px] font-mono">
                {rawList.length > 0
                  ? `Video ${currentIndex >= 0 ? currentIndex + 1 : 1} of ${rawList.length}`
                  : "Playlist"}
              </Badge>
              {playlistMeta?.channelTitle && (
                <span className="text-xs text-muted-foreground">
                  Channel: <strong className="text-foreground">{playlistMeta.channelTitle}</strong>
                </span>
              )}
            </div>
            <h2 className="mt-1 font-serif text-2xl leading-snug">
              {active?.title ?? displayTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rawList.length > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentIndex <= 0}
                  onClick={handlePrevious}
                  className="h-8 px-2.5 text-xs gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={currentIndex < 0 || currentIndex >= rawList.length - 1}
                  onClick={handleNext}
                  className="h-8 px-2.5 text-xs gap-1"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {active?.duration && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground font-mono bg-muted/60 px-2 py-1 rounded-md">
                <Sparkles className="h-3 w-3 text-primary" />
                <span>{active.duration}</span>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleFullscreen}
              className="h-8 text-xs px-2.5 gap-1.5"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{isFullscreen ? "Exit" : "Fullscreen"}</span>
            </Button>
          </div>
        </div>
      </div>

      <section className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b px-4 py-3 bg-muted/30">
          <div>
            <p className="eyebrow">Playlist queue</p>
            <p className="text-xs text-muted-foreground">
              {loading
                ? "Loading full playlist from YouTube…"
                : `${filteredList.length} of ${rawList.length} videos available`}
            </p>
          </div>

          {rawList.length > 5 && (
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Filter videos…"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="h-8 pl-8 text-xs bg-background"
              />
            </div>
          )}
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        {rawList.length === 0 ? (
          <div className="px-4 py-8 text-sm text-muted-foreground text-center space-y-2">
            <Tv className="h-8 w-8 mx-auto text-muted-foreground/50 mb-2" />
            <p className="font-serif text-base text-foreground font-medium">
              {metaError || "Playlist Ready"}
            </p>
            <p className="text-xs max-w-sm mx-auto">
              You can watch the full YouTube video series directly in the player above.
            </p>
            {playlistId && (
              <Button
                variant="outline"
                size="sm"
                className="mt-2 text-xs"
                onClick={() => void query.refetch()}
              >
                Reload Playlist
              </Button>
            )}
          </div>
        ) : (
          <ul className="max-h-[30rem] space-y-1.5 overflow-y-auto p-2">
            {filteredList.map((video, index) => {
              const isActive = video.id === active?.id;
              const displayIndex =
                typeof video.position === "number" ? video.position + 1 : index + 1;

              return (
                <li key={video.id + index}>
                  <button
                    type="button"
                    onClick={() => {
                      setUserPickedVideo(true);
                      setActiveId(video.id);
                    }}
                    aria-current={isActive ? "true" : undefined}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-lg border border-transparent p-2 text-left transition-all hover:bg-muted/80",
                      isActive &&
                        "border-primary bg-primary/10 hover:bg-primary/10 shadow-sm ring-1 ring-primary/40",
                    )}
                  >
                    <span className="w-5 pt-1 text-xs font-mono text-muted-foreground text-right">
                      {displayIndex}
                    </span>
                    <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-md bg-muted">
                      <img
                        src={video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                        alt={`Thumbnail for ${video.title}`}
                        loading="lazy"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
                        }}
                      />
                      {isActive && (
                        <div className="absolute inset-0 bg-primary/20 flex items-center justify-center">
                          <Video className="h-4 w-4 text-primary drop-shadow" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block line-clamp-2 text-xs sm:text-sm font-medium leading-snug",
                          isActive ? "text-primary font-semibold" : "text-foreground",
                        )}
                      >
                        {video.title}
                      </span>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span>{video.duration || "Video"}</span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 font-medium text-primary">
                            <CheckCircle2 className="h-3 w-3" /> Playing
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
