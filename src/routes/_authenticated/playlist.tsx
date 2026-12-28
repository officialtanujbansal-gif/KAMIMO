import { useState, useMemo, useEffect, useRef } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAllMaterials, useSubjects, useUpdateMaterial, type Material } from "@/lib/atheneum";
import { getPlaylistItems, type PlaylistItem } from "@/lib/playlist.functions";
import { parseYouTubeUrl } from "@/lib/youtube";
import { toast } from "sonner";
import {
  Play,
  CheckCircle2,
  Circle,
  ListVideo,
  ArrowLeft,
  Search,
  FileEdit,
  Loader2,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  ArrowRight,
} from "lucide-react";

type PlaylistSearch = {
  subjectId?: string;
  materialId?: string;
  v?: string;
  list?: string;
  title?: string;
};

export const Route = createFileRoute("/_authenticated/playlist")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): PlaylistSearch => ({
    subjectId: typeof search["subjectId"] === "string" ? search["subjectId"] : undefined,
    materialId: typeof search["materialId"] === "string" ? search["materialId"] : undefined,
    v: typeof search["v"] === "string" ? search["v"] : undefined,
    list: typeof search["list"] === "string" ? search["list"] : undefined,
    title: typeof search["title"] === "string" ? search["title"] : undefined,
  }),
  beforeLoad: ({ search }) => {
    if (search.subjectId) {
      throw redirect({
        to: "/subjects/$subjectId",
        params: { subjectId: search.subjectId },
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Lecture Theater — Kamimo" },
      {
        name: "description",
        content: "Watch lecture videos and playlists with real-time notes and syllabus tracking.",
      },
    ],
  }),
  component: PlaylistPage,
});

function PlaylistPage() {
  const {
    subjectId,
    materialId,
    v: searchV,
    list: searchList,
    title: searchTitle,
  } = Route.useSearch();
  const { data: allMaterials = [] } = useAllMaterials();
  const { data: subjects = [] } = useSubjects();
  const updateMaterialMutation = useUpdateMaterial();

  const videoMaterials = useMemo(() => {
    return allMaterials.filter(
      (m) => (m.kind === "video" || m.kind === "playlist") && (m.youtube_id || m.playlist_id),
    );
  }, [allMaterials]);

  const initialActive = useMemo(() => {
    if (materialId) {
      const match = videoMaterials.find((m) => m.id === materialId);
      if (match) return match;
    }
    if (searchList) {
      const match = videoMaterials.find((m) => m.playlist_id === searchList);
      if (match) return match;
    }
    if (searchV) {
      const match = videoMaterials.find((m) => m.youtube_id === searchV);
      if (match) return match;
    }
    return videoMaterials[0] || null;
  }, [materialId, searchList, searchV, videoMaterials]);

  const [activeMaterial, setActiveMaterial] = useState<Material | null>(initialActive);
  const [customUrl, setCustomUrl] = useState("");
  const [lectureNotes, setLectureNotes] = useState(activeMaterial?.notes || "");
  const [searchQuery, setSearchQuery] = useState("");
  const [activePlaylistVideoId, setActivePlaylistVideoId] = useState<string | null>(
    searchV || null,
  );
  // Page 0 = Contents page (no video preview). Pages 1..N = single video page (no content log).
  const [currentPage, setCurrentPage] = useState<number>(searchV ? 1 : 0);
  const hasAppliedInitialSearchVRef = useRef(false);

  useEffect(() => {
    if (!activeMaterial && initialActive) {
      setActiveMaterial(initialActive);
      setLectureNotes(initialActive.notes || "");
    }
  }, [activeMaterial, initialActive]);

  const normalizedSearchList = useMemo(() => {
    if (!searchList) return null;
    const parsed = parseYouTubeUrl(searchList);
    return parsed?.playlistId || searchList.trim() || null;
  }, [searchList]);

  const currentPlaylistId = useMemo(() => {
    if (normalizedSearchList) return normalizedSearchList;
    if (activeMaterial?.playlist_id) return activeMaterial.playlist_id;
    if (activeMaterial?.url) return parseYouTubeUrl(activeMaterial.url)?.playlistId || null;
    return null;
  }, [normalizedSearchList, activeMaterial?.playlist_id, activeMaterial?.url]);

  const playlistQuery = useQuery({
    queryKey: ["playlist-items", currentPlaylistId],
    queryFn: () => getPlaylistItems(currentPlaylistId, true),
    enabled: Boolean(currentPlaylistId),
    staleTime: 10 * 60 * 1000,
  });

  const playlistItems = useMemo<PlaylistItem[]>(
    () => playlistQuery.data?.items ?? [],
    [playlistQuery.data?.items],
  );
  const playlistMeta = playlistQuery.data?.playlist;

  // Keep active playlist video valid and honor explicit ?v= query once on initial load.
  useEffect(() => {
    if (!currentPlaylistId || playlistItems.length === 0) return;

    if (searchV && !hasAppliedInitialSearchVRef.current) {
      const idx = playlistItems.findIndex((v) => v.id === searchV);
      if (idx >= 0) {
        hasAppliedInitialSearchVRef.current = true;
        setActivePlaylistVideoId(playlistItems[idx].id);
        setCurrentPage(idx + 1);
        return;
      }
      hasAppliedInitialSearchVRef.current = true;
    }

    if (!activePlaylistVideoId || !playlistItems.some((v) => v.id === activePlaylistVideoId)) {
      setActivePlaylistVideoId(playlistItems[0].id);
    }
  }, [currentPlaylistId, playlistItems, activePlaylistVideoId, searchV]);

  const totalPages = currentPlaylistId ? playlistItems.length : videoMaterials.length;

  const activePlaylistIdx = useMemo(() => {
    if (!currentPlaylistId || playlistItems.length === 0) return -1;
    if (currentPage >= 1 && currentPage <= playlistItems.length) {
      return currentPage - 1;
    }
    const found = playlistItems.findIndex((v) => v.id === activePlaylistVideoId);
    return found >= 0 ? found : 0;
  }, [currentPlaylistId, playlistItems, currentPage, activePlaylistVideoId]);

  const activePlaylistItem = useMemo(() => {
    if (!currentPlaylistId || playlistItems.length === 0) return null;
    if (activePlaylistIdx >= 0 && playlistItems[activePlaylistIdx]) {
      return playlistItems[activePlaylistIdx];
    }
    return playlistItems[0] ?? null;
  }, [currentPlaylistId, playlistItems, activePlaylistIdx]);

  const activeQueueIdx = useMemo(() => {
    if (currentPlaylistId || videoMaterials.length === 0) return -1;
    if (currentPage >= 1 && currentPage <= videoMaterials.length) {
      return currentPage - 1;
    }
    const found = videoMaterials.findIndex((m) => m.id === activeMaterial?.id);
    return found >= 0 ? found : 0;
  }, [currentPlaylistId, videoMaterials, currentPage, activeMaterial?.id]);

  const goToPage = (pageNum: number) => {
    if (pageNum <= 0) {
      setCurrentPage(0);
      return;
    }
    if (currentPlaylistId) {
      if (playlistItems.length === 0) {
        // Fallback when playlist index couldn't be fetched: allow opening direct videoseries player on page 1.
        setCurrentPage(1);
        return;
      }
      const clamped = Math.min(Math.max(1, pageNum), playlistItems.length);
      const target = playlistItems[clamped - 1];
      if (target) {
        setActivePlaylistVideoId(target.id);
      }
      setCurrentPage(clamped);
      return;
    }
    if (videoMaterials.length === 0) {
      setCurrentPage(activeMaterial ? 1 : 0);
      return;
    }
    const clamped = Math.min(Math.max(1, pageNum), videoMaterials.length);
    const target = videoMaterials[clamped - 1];
    if (target) {
      setActiveMaterial(target);
      setLectureNotes(target.notes || "");
      setActivePlaylistVideoId(target.youtube_id || null);
    }
    setCurrentPage(clamped);
  };

  const currentYoutubeId =
    activePlaylistItem?.id || activePlaylistVideoId || activeMaterial?.youtube_id || searchV || "";

  const handleToggleWatched = async () => {
    if (!activeMaterial) return;
    try {
      await updateMaterialMutation.mutateAsync({
        id: activeMaterial.id,
        watched: !activeMaterial.watched,
      });
      setActiveMaterial({ ...activeMaterial, watched: !activeMaterial.watched });
      toast.success(activeMaterial.watched ? "Marked as uncompleted" : "Lecture completed!");
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleSaveNotes = async () => {
    if (!activeMaterial) return;
    try {
      await updateMaterialMutation.mutateAsync({
        id: activeMaterial.id,
        notes: lectureNotes,
      });
      toast.success("Lecture notes saved");
    } catch {
      toast.error("Failed to save notes");
    }
  };

  const handleLoadCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(customUrl.trim());
    if (!parsed || (!parsed.videoId && !parsed.playlistId)) {
      toast.error("Please enter a valid YouTube video or playlist URL");
      return;
    }

    const tempMaterial: Material = {
      id: `custom-${Date.now()}`,
      user_id: "default",
      subject_id: subjectId || subjects[0]?.id || "sub-custom",
      kind: parsed.kind,
      title: parsed.playlistId ? "Custom YouTube Playlist" : "Custom YouTube Lecture",
      url: customUrl.trim(),
      youtube_id: parsed.videoId,
      playlist_id: parsed.playlistId,
      watched: false,
      progress_seconds: 0,
      duration_seconds: 1800,
      notes: "",
      created_at: new Date().toISOString(),
    };

    setActiveMaterial(tempMaterial);
    setActivePlaylistVideoId(parsed.videoId || null);
    setLectureNotes("");
    setCustomUrl("");
    setSearchQuery("");
    // Playlists always open on Page 0 (Contents page, no video preview).
    setCurrentPage(parsed.playlistId ? 0 : 1);
    toast.success(
      parsed.playlistId ? "Playlist loaded — open any page to watch" : "Loaded lecture stream",
    );
  };

  const filteredPlaylistEntries = useMemo(() => {
    const indexed = playlistItems.map((item, idx) => ({ item, pageNumber: idx + 1 }));
    if (!searchQuery.trim()) return indexed;
    const q = searchQuery.toLowerCase();
    return indexed.filter(
      ({ item }) =>
        item.title.toLowerCase().includes(q) ||
        (item.channelTitle && item.channelTitle.toLowerCase().includes(q)),
    );
  }, [playlistItems, searchQuery]);

  const filteredQueueEntries = useMemo(() => {
    const indexed = videoMaterials.map((item, idx) => ({ item, pageNumber: idx + 1 }));
    if (!searchQuery.trim()) return indexed;
    const q = searchQuery.toLowerCase();
    return indexed.filter(({ item }) => {
      const itemSubject = subjects.find((s) => s.id === item.subject_id);
      return (
        item.title.toLowerCase().includes(q) ||
        (itemSubject && itemSubject.name.toLowerCase().includes(q))
      );
    });
  }, [videoMaterials, subjects, searchQuery]);

  const embedSrc = useMemo(() => {
    // Only construct playable embed URL when actually on a video page (never on Contents page).
    if (currentPage <= 0) return "";
    if (currentYoutubeId && currentPlaylistId) {
      return `https://www.youtube.com/embed/${encodeURIComponent(currentYoutubeId)}?list=${encodeURIComponent(currentPlaylistId)}&autoplay=0&rel=0&modestbranding=1&playsinline=1`;
    }
    if (currentPlaylistId) {
      return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(currentPlaylistId)}&autoplay=0&rel=0&modestbranding=1&playsinline=1`;
    }
    if (currentYoutubeId) {
      return `https://www.youtube.com/embed/${encodeURIComponent(currentYoutubeId)}?autoplay=0&rel=0&modestbranding=1&playsinline=1`;
    }
    return "";
  }, [currentPage, currentYoutubeId, currentPlaylistId]);

  const activeSubject = subjects.find((s) => s.id === activeMaterial?.subject_id);
  const collectionTitle = currentPlaylistId
    ? playlistMeta?.title || searchTitle || activeMaterial?.title || "Course Playlist"
    : "Lecture Library";
  const displayHeadline =
    activePlaylistItem?.title ||
    searchTitle ||
    playlistMeta?.title ||
    activeMaterial?.title ||
    "Lecture Stream";

  const activePageNumber = currentPlaylistId
    ? playlistItems.length > 0
      ? Math.max(1, activePlaylistIdx + 1)
      : 1
    : videoMaterials.length > 0
      ? Math.max(1, activeQueueIdx + 1)
      : 1;

  const hasNextPage = currentPlaylistId
    ? activePageNumber < playlistItems.length
    : activePageNumber < videoMaterials.length;

  const isContentsView = currentPage === 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-3 sm:px-6 py-5 space-y-5">
        {/* Top utility bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Library Vault</span>
            </Link>
            {!isContentsView && (
              <>
                <span className="text-border">·</span>
                <button
                  type="button"
                  onClick={() => goToPage(0)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  <ListVideo className="h-3.5 w-3.5" />
                  <span>Contents</span>
                </button>
              </>
            )}
          </div>

          <form
            onSubmit={handleLoadCustomUrl}
            className="flex items-center gap-2 sm:max-w-md w-full"
          >
            <Input
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Paste YouTube lecture or playlist link..."
              className="text-xs h-8"
            />
            <Button type="submit" size="sm" variant="secondary" className="text-xs h-8 shrink-0">
              <Play className="h-3 w-3 mr-1" />
              <span>Load</span>
            </Button>
          </form>
        </div>

        {isContentsView ? (
          /* PAGE 0 — CONTENTS PAGE (No video preview, no thumbnails, no iframe) */
          <div
            className="real-open-book-shell library-book-cloth"
            style={{ backgroundColor: activeSubject?.color || "#1f2937" }}
          >
            <div className="flex items-stretch">
              <div
                aria-hidden="true"
                className="hidden sm:block w-4 md:w-5 shrink-0 rounded-l-sm library-book-pages border-y border-l border-black/25"
              />
              <section
                key="playlist-contents-page"
                className="flex-1 animate-chapter-page real-open-book-paper book-ruled-lines relative rounded-sm shadow-inner overflow-hidden leading-[28px]"
              >
                <div aria-hidden="true" className="book-surround-bend" />
                <div aria-hidden="true" className="book-vertical-bend" />
                <div className="relative z-10 px-6 sm:px-10 pt-6 pb-5 border-b border-dashed border-black/15 dark:border-white/15 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        <span>Contents Page</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {totalPages} {totalPages === 1 ? "page" : "pages"}
                        </span>
                        {activeSubject && (
                          <>
                            <span>·</span>
                            <span className="normal-case tracking-normal inline-flex items-center gap-1.5 text-foreground">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: activeSubject.color }}
                              />
                              {activeSubject.name}
                            </span>
                          </>
                        )}
                      </div>
                      <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                        {collectionTitle}
                      </h1>
                      <p className="text-xs text-muted-foreground">
                        Select any lecture below to turn directly to its page.
                      </p>
                    </div>

                    {totalPages > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => goToPage(1)}
                        className="h-9 gap-1.5 text-xs shrink-0 cursor-pointer"
                      >
                        <span>Start Page 1</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  {(currentPlaylistId ? playlistItems.length > 0 : videoMaterials.length > 0) && (
                    <div className="relative max-w-sm">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter contents by title..."
                        className="pl-8 text-xs h-8"
                      />
                    </div>
                  )}
                </div>

                {/* Contents directory — text & metadata rows only (zero preview) */}
                <div className="relative z-10 px-3 sm:px-6 py-3">
                  {currentPlaylistId ? (
                    playlistQuery.isLoading ? (
                      <div className="flex flex-col items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin text-primary" />
                        <span>Indexing playlist contents…</span>
                      </div>
                    ) : playlistItems.length === 0 ? (
                      <div className="py-12 px-4 text-center space-y-3">
                        <p className="text-sm font-medium text-foreground">
                          {playlistQuery.data?.error ||
                            "Playlist video titles could not be indexed right now."}
                        </p>
                        <p className="text-xs text-muted-foreground max-w-md mx-auto">
                          You can retry indexing the table of contents or open the embedded playlist
                          directly on Page 1.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs cursor-pointer"
                            onClick={() => void playlistQuery.refetch()}
                          >
                            Retry Contents
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-8 text-xs gap-1.5 cursor-pointer"
                            onClick={() => goToPage(1)}
                          >
                            <span>Open Page 1</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : filteredPlaylistEntries.length === 0 ? (
                      <div className="py-12 text-center text-xs text-muted-foreground">
                        No lecture pages match “{searchQuery}”.
                      </div>
                    ) : (
                      <ol className="divide-y divide-border/70">
                        {filteredPlaylistEntries.map(({ item, pageNumber }) => (
                          <li key={`${item.id}-${pageNumber}`}>
                            <button
                              type="button"
                              onClick={() => goToPage(pageNumber)}
                              className="group flex w-full items-center gap-4 px-3 py-3.5 text-left transition-colors hover:bg-muted/50 rounded-lg cursor-pointer"
                            >
                              <span className="font-mono text-xs text-muted-foreground w-14 shrink-0 tabular-nums">
                                p. {String(pageNumber).padStart(2, "0")}
                              </span>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-sm font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                                  {item.title}
                                </p>
                                {(item.channelTitle || item.duration) && (
                                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                    {item.channelTitle && <span>{item.channelTitle}</span>}
                                    {item.channelTitle && item.duration && <span>·</span>}
                                    {item.duration && (
                                      <span className="font-mono tabular-nums">
                                        {item.duration}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                                <span className="hidden sm:inline">Open</span>
                                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                              </span>
                            </button>
                          </li>
                        ))}
                      </ol>
                    )
                  ) : filteredQueueEntries.length === 0 ? (
                    <div className="py-14 text-center space-y-2">
                      <p className="text-sm font-medium text-foreground">No video lectures yet</p>
                      <p className="text-xs text-muted-foreground">
                        Paste a YouTube lecture or playlist link above to build a contents page.
                      </p>
                    </div>
                  ) : (
                    <ol className="divide-y divide-border/70">
                      {filteredQueueEntries.map(({ item, pageNumber }) => {
                        const itemSubject = subjects.find((s) => s.id === item.subject_id);
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => goToPage(pageNumber)}
                              className="group flex w-full items-center gap-4 px-3 py-3.5 text-left transition-colors hover:bg-muted/50 rounded-lg cursor-pointer"
                            >
                              <span className="font-mono text-xs text-muted-foreground w-14 shrink-0 tabular-nums">
                                p. {String(pageNumber).padStart(2, "0")}
                              </span>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p
                                  className={`text-sm font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2 ${
                                    item.watched ? "opacity-70" : ""
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                                  {itemSubject && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className="h-1.5 w-1.5 rounded-full shrink-0"
                                        style={{ backgroundColor: itemSubject.color }}
                                      />
                                      {itemSubject.name}
                                    </span>
                                  )}
                                  {itemSubject && <span>·</span>}
                                  <span className="capitalize">{item.kind}</span>
                                  {item.watched && (
                                    <>
                                      <span>·</span>
                                      <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                                        <CheckCircle2 className="h-3 w-3" />
                                        Watched
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors shrink-0">
                                <span className="hidden sm:inline">Open</span>
                                <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>

                {/* Contents Footer */}
                <div className="relative z-10 px-5 sm:px-8 py-4 border-t border-dashed border-black/15 dark:border-white/15 flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    Table of Contents · p. i
                  </span>
                  {totalPages > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => goToPage(1)}
                      className="h-8 gap-1 text-xs cursor-pointer"
                    >
                      <span>Next: Page 1</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </section>
              <div
                aria-hidden="true"
                className="hidden sm:block w-4 md:w-5 shrink-0 rounded-r-sm library-book-pages border-y border-r border-black/25"
              />
            </div>
          </div>
        ) : (
          /* PAGES 1..N — SINGLE VIDEO CARD ONLY (No content log, no playlist sidebar) */
          <div
            className="real-open-book-shell library-book-cloth"
            style={{ backgroundColor: activeSubject?.color || "#1f2937" }}
          >
            <div className="flex items-stretch">
              <div
                aria-hidden="true"
                className="hidden sm:block w-4 md:w-5 shrink-0 rounded-l-sm library-book-pages border-y border-l border-black/25"
              />
              <section
                key={`playlist-video-page-${activePageNumber}-${currentYoutubeId}`}
                className="flex-1 animate-chapter-page real-open-book-paper book-ruled-lines relative rounded-sm shadow-inner overflow-hidden leading-[28px]"
              >
                <div aria-hidden="true" className="book-surround-bend" />
                <div aria-hidden="true" className="book-vertical-bend" />
                {/* Card header */}
                <div className="relative z-10 px-6 sm:px-10 pt-5 pb-4 border-b border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                      <span className="uppercase tracking-[0.14em] text-primary font-semibold">
                        Page {activePageNumber}
                        {totalPages > 0 ? ` of ${totalPages}` : ""}
                      </span>
                      {activePlaylistItem?.duration && (
                        <>
                          <span>·</span>
                          <span>{activePlaylistItem.duration}</span>
                        </>
                      )}
                      {activePlaylistItem?.channelTitle && (
                        <>
                          <span>·</span>
                          <span className="font-sans">{activePlaylistItem.channelTitle}</span>
                        </>
                      )}
                      {activeSubject && (
                        <>
                          <span>·</span>
                          <span className="font-sans inline-flex items-center gap-1.5 text-foreground">
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: activeSubject.color }}
                            />
                            {activeSubject.name}
                          </span>
                        </>
                      )}
                    </div>
                    <h1 className="font-serif text-xl sm:text-2xl font-bold text-foreground leading-snug">
                      {displayHeadline}
                    </h1>
                  </div>

                  {activeMaterial && !currentPlaylistId && (
                    <Button
                      size="sm"
                      variant={activeMaterial.watched ? "outline" : "default"}
                      onClick={handleToggleWatched}
                      className="gap-1.5 text-xs h-8.5 shrink-0 cursor-pointer"
                    >
                      {activeMaterial.watched ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          <span>Completed</span>
                        </>
                      ) : (
                        <>
                          <Circle className="h-4 w-4" />
                          <span>Mark Completed</span>
                        </>
                      )}
                    </Button>
                  )}
                  {activeMaterial && currentPlaylistId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => goToPage(0)}
                      className="gap-1.5 text-xs h-8.5 shrink-0 cursor-pointer"
                    >
                      <ListVideo className="h-3.5 w-3.5" />
                      <span>All Pages</span>
                    </Button>
                  )}
                </div>

                {/* Single Video Player Stage */}
                <div className="relative z-10 p-4 sm:p-8 space-y-6">
                  <div className="mx-auto w-full max-w-4xl relative aspect-video rounded-xl overflow-hidden bg-black shadow-md border border-border">
                    {embedSrc ? (
                      <iframe
                        key={embedSrc}
                        src={embedSrc}
                        title={displayHeadline}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                        No playable video stream found for this page.
                      </div>
                    )}
                  </div>

                  {/* Lecture Notes for this video card */}
                  <div className="mx-auto w-full max-w-4xl pt-4 border-t border-border/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <FileEdit className="h-3.5 w-3.5 text-primary" />
                        <span>Lecture Notes &amp; Key Takeaways</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {activeMaterial && currentPlaylistId && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={handleToggleWatched}
                            className="h-7 text-xs gap-1 cursor-pointer"
                          >
                            {activeMaterial.watched ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                <span>Playlist Done</span>
                              </>
                            ) : (
                              <>
                                <Circle className="h-3.5 w-3.5" />
                                <span>Mark Playlist Done</span>
                              </>
                            )}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={handleSaveNotes}
                          disabled={!activeMaterial}
                          className="h-7 text-xs text-primary hover:text-primary gap-1 cursor-pointer"
                        >
                          Save Notes
                        </Button>
                      </div>
                    </div>
                    <Textarea
                      value={lectureNotes}
                      onChange={(e) => setLectureNotes(e.target.value)}
                      placeholder="Timestamp notes (e.g. 12:40 - Proof of Lemma 1)..."
                      rows={4}
                      className="text-xs font-mono resize-none leading-relaxed"
                    />
                  </div>
                </div>

                {/* Single-page navigation footer */}
                <div className="relative z-10 px-5 sm:px-8 py-4 border-t border-dashed border-black/15 dark:border-white/15 flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => goToPage(activePageNumber <= 1 ? 0 : activePageNumber - 1)}
                    className="h-8 px-3 text-xs gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>{activePageNumber <= 1 ? "Contents" : "Prev Page"}</span>
                  </Button>

                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    p. {activePageNumber}
                    {totalPages > 0 ? ` of ${totalPages}` : ""}
                  </span>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!hasNextPage}
                    onClick={() => goToPage(activePageNumber + 1)}
                    className="h-8 px-3 text-xs gap-1 cursor-pointer"
                  >
                    <span>Next Page</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </section>
              <div
                aria-hidden="true"
                className="hidden sm:block w-4 md:w-5 shrink-0 rounded-r-sm library-book-pages border-y border-r border-black/25"
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
