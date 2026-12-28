import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  ExternalLink,
  FileText,
  Link2,
  ListVideo,
  Loader2,
  Maximize2,
  PlayCircle,
  Plus,
  Trash2,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ViewerSpinner } from "@/components/DocumentViewer";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { AddMaterialDialog } from "@/components/AddMaterialDialog";
import { HologramPlaylistScreen } from "@/components/HologramPlaylistScreen";
import {
  type BookChapter,
  type Material,
  useDeleteBookChapter,
  useToggleBookChapter,
  useUpdateBookChapterNotes,
  useUpdateMaterial,
} from "@/lib/atheneum";
import { resolveDocumentResource } from "@/lib/documents";
import { getPlaylistItems } from "@/lib/playlist.functions";
import { docKind, storagePathFromUrl } from "@/lib/viewer";
import { parseYouTubeUrl } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type ActiveChapterEntry =
  | {
      type: "primary";
      id: string;
      number: number;
      title: string;
      kind: "document" | "video" | "playlist" | "link";
      url: string;
      youtubeId: string | null;
      playlistId: string | null;
      completed: boolean;
    }
  | {
      type: "playlist-video";
      id: string;
      number: number;
      title: string;
      videoId: string;
      duration: string;
      playlistIndex: number;
    }
  | {
      type: "user-chapter";
      id: string;
      number: number;
      chapter: BookChapter;
    };

interface OpenBookSpreadProps {
  book: Material;
  bookColor: string;
  bookNumber: number;
  subjectId: string;
  subjectName: string;
  shareToken?: string;
  readOnly?: boolean;
  onClose: () => void;
  backLabel?: string;
}

export function OpenBookSpread({
  book,
  bookColor,
  bookNumber,
  subjectId,
  subjectName,
  shareToken,
  readOnly = false,
  onClose,
  backLabel = "Back to Study Desk",
}: OpenBookSpreadProps) {
  const navigate = useNavigate();
  const updateMaterial = useUpdateMaterial();
  const toggleChapter = useToggleBookChapter();
  const updateChapterNotes = useUpdateBookChapterNotes();
  const deleteChapter = useDeleteBookChapter();

  const parsedBookUrl = useMemo(() => parseYouTubeUrl(book.url || ""), [book.url]);
  const effectivePlaylistId = book.playlist_id || parsedBookUrl?.playlistId || null;
  const isPlaylistBook = Boolean(effectivePlaylistId) || book.kind === "playlist";
  const isDocBook = book.kind === "document" && !effectivePlaylistId;

  // Fetch playlist episodes when opening a YouTube Playlist book
  const playlistQuery = useQuery({
    queryKey: ["book-playlist-chapters", effectivePlaylistId],
    queryFn: () => getPlaylistItems(effectivePlaylistId, true),
    enabled: isPlaylistBook && Boolean(effectivePlaylistId),
    staleTime: 10 * 60 * 1000,
  });

  // Build unified Chapters Table of Contents for the Left Page
  const entries = useMemo<ActiveChapterEntry[]>(() => {
    const list: ActiveChapterEntry[] = [];
    let counter = 1;

    if (isPlaylistBook && playlistQuery.data?.items && playlistQuery.data.items.length > 0) {
      playlistQuery.data.items.forEach((item, idx) => {
        list.push({
          type: "playlist-video",
          id: `pl-${item.id}-${idx}`,
          number: counter++,
          title: item.title || `Lecture ${idx + 1}`,
          videoId: item.id,
          duration: item.duration || "",
          playlistIndex: idx,
        });
      });
    } else if (isPlaylistBook && effectivePlaylistId) {
      list.push({
        type: "primary",
        id: `primary-${book.id}`,
        number: counter++,
        title: playlistQuery.data?.playlist?.title || book.title,
        kind: "playlist",
        url: book.url,
        youtubeId: book.youtube_id || parsedBookUrl?.videoId || null,
        playlistId: effectivePlaylistId,
        completed: book.watched,
      });
    } else if (book.kind === "video" || book.youtube_id || parsedBookUrl?.videoId) {
      const vidId = book.youtube_id || parsedBookUrl?.videoId || null;
      list.push({
        type: "primary",
        id: `primary-${book.id}`,
        number: counter++,
        title: book.title,
        kind: "video",
        url: book.url,
        youtubeId: vidId,
        playlistId: null,
        completed: book.watched,
      });
    } else {
      list.push({
        type: "primary",
        id: `primary-${book.id}`,
        number: counter++,
        title: book.title,
        kind: isDocBook ? "document" : "link",
        url: book.url,
        youtubeId: null,
        playlistId: null,
        completed: book.watched,
      });
    }

    (book.chapters ?? []).forEach((ch) => {
      list.push({
        type: "user-chapter",
        id: ch.id,
        number: counter++,
        chapter: ch,
      });
    });

    return list;
  }, [
    book,
    isPlaylistBook,
    isDocBook,
    effectivePlaylistId,
    parsedBookUrl?.videoId,
    playlistQuery.data?.items,
    playlistQuery.data?.playlist?.title,
  ]);

  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  // For playlist books: 0 = Contents page (no video preview). 1..entries.length = single video page (no content log).
  const [playlistPage, setPlaylistPage] = useState<number>(0);
  const [editingBookNotes, setEditingBookNotes] = useState(false);
  const [bookNotesDraft, setBookNotesDraft] = useState(book.notes || "");

  useEffect(() => {
    setEditingBookNotes(false);
    setPlaylistPage(0);
    setSelectedEntryId(null);
  }, [book.id]);

  useEffect(() => {
    setBookNotesDraft(book.notes || "");
  }, [book.id, book.notes]);

  // Keep selected entry valid (default to first entry, or book's resumed playlist video)
  const activeEntry = useMemo(() => {
    if (selectedEntryId) {
      const found = entries.find((e) => e.id === selectedEntryId);
      if (found) return found;
    }
    if (isPlaylistBook) {
      if (book.playlist_video_id) {
        const byVid = entries.find(
          (e) => e.type === "playlist-video" && e.videoId === book.playlist_video_id,
        );
        if (byVid) return byVid;
      }
      if (typeof book.playlist_index === "number" && book.playlist_index > 0) {
        const resumed = entries.find(
          (e) => e.type === "playlist-video" && e.playlistIndex === book.playlist_index,
        );
        if (resumed) return resumed;
      }
    }
    return entries[0] ?? null;
  }, [entries, selectedEntryId, isPlaylistBook, book.playlist_index, book.playlist_video_id]);

  const activeIndex = activeEntry ? entries.findIndex((e) => e.id === activeEntry.id) : -1;
  const completedUserChapters = (book.chapters ?? []).filter((c) => c.completed).length;
  const totalUserChapters = (book.chapters ?? []).length;

  const stampLabel = book.watched
    ? "READ"
    : totalUserChapters > 0 && completedUserChapters > 0
      ? "IN PROGRESS"
      : "ISSUED";

  const stampColorClass = book.watched
    ? "text-[#15803D] dark:text-[#4ADE80]"
    : totalUserChapters > 0 && completedUserChapters > 0
      ? "text-[#B45309] dark:text-[#FACC15]"
      : "text-[#2563EB] dark:text-[#60A5FA]";

  const openPlaylistPage = (pageNum: number) => {
    if (pageNum <= 0) {
      setPlaylistPage(0);
      return;
    }
    const clamped = Math.min(Math.max(1, pageNum), Math.max(1, entries.length));
    const target = entries[clamped - 1];
    if (target) {
      setSelectedEntryId(target.id);
    }
    setPlaylistPage(clamped);
  };

  const playlistDisplayPage =
    isPlaylistBook && playlistPage >= 1
      ? Math.min(
          Math.max(1, activeIndex >= 0 ? activeIndex + 1 : playlistPage),
          Math.max(1, entries.length),
        )
      : 0;

  const isVideoBook =
    isPlaylistBook ||
    book.kind === "video" ||
    Boolean(book.youtube_id) ||
    Boolean(parsedBookUrl?.videoId);

  if (isVideoBook) {
    return (
      <HologramPlaylistScreen
        book={book}
        bookNumber={bookNumber}
        subjectId={subjectId}
        subjectName={subjectName}
        shareToken={shareToken}
        readOnly={readOnly}
        playlistTitle={playlistQuery.data?.playlist?.title}
        isPlaylistBook={isPlaylistBook}
        isPlaylistLoading={playlistQuery.isLoading}
        effectivePlaylistId={effectivePlaylistId}
        hasPlaylistItems={Boolean(playlistQuery.data?.items && playlistQuery.data.items.length > 0)}
        entries={entries}
        activeEntry={activeEntry}
        activeIndex={activeIndex}
        onSelectEntry={(entryId) => setSelectedEntryId(entryId)}
        onRetryPlaylist={() => void playlistQuery.refetch()}
        onClose={onClose}
        backLabel={backLabel}
        onSaveBookNotes={async (notes) => {
          await updateMaterial.mutateAsync({ id: book.id, notes });
          toast.success("Playlist notes saved");
        }}
        onToggleBookDone={async () => {
          await updateMaterial.mutateAsync({ id: book.id, watched: !book.watched });
          toast.success(!book.watched ? "Marked complete" : "Marked unread");
        }}
        onToggleUserChapter={async (chapterId, completed) => {
          await toggleChapter.mutateAsync({ bookId: book.id, chapterId, completed });
          toast.success(completed ? "Chapter marked done" : "Chapter marked unread");
        }}
        onSaveUserChapterNotes={async (chapterId, notes) => {
          await updateChapterNotes.mutateAsync({ bookId: book.id, chapterId, notes });
          toast.success("Chapter notes saved");
        }}
        onDeleteUserChapter={async (chapterId) => {
          await deleteChapter.mutateAsync({ bookId: book.id, chapterId });
          if (selectedEntryId === chapterId) setSelectedEntryId(null);
        }}
        onPlaylistProgress={(videoId, idx) => {
          if (book.playlist_video_id === videoId && book.playlist_index === idx) return;
          void updateMaterial.mutateAsync({
            id: book.id,
            playlist_video_id: videoId,
            playlist_index: idx,
          });
        }}
      />
    );
  }

  return (
    <div className="animate-book-spread space-y-4">
      {/* Top Return Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-9 gap-2 text-xs cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Button>
          {isPlaylistBook && playlistPage >= 1 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => openPlaylistPage(0)}
              className="h-9 gap-1.5 text-xs text-primary hover:text-primary cursor-pointer"
            >
              <ListVideo className="h-3.5 w-3.5" />
              <span>Contents</span>
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-muted-foreground hidden sm:inline">
            Book {String(bookNumber).padStart(2, "0")} · {subjectName}
          </span>
          {!readOnly && (
            <AddMaterialDialog
              subjectId={subjectId}
              bookId={book.id}
              bookTitle={book.title}
              onAdded={(newChapterId) => {
                setSelectedEntryId(newChapterId);
                if (isPlaylistBook) {
                  setPlaylistPage(entries.length + 1);
                }
              }}
              trigger={
                <Button size="sm" className="h-9 gap-1.5 text-xs cursor-pointer">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Chapter</span>
                </Button>
              }
            />
          )}
        </div>
      </div>

      {/* Physical Clothbound Open Book Shell */}
      <div
        className="real-open-book-shell library-book-cloth"
        style={{ backgroundColor: bookColor || "#2563EB" }}
      >
        {/* Subtle silk bookmark ribbon draping from bottom center spine */}
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute -bottom-5 left-1/2 -translate-x-1/2 w-3.5 h-8 z-20"
          style={{
            backgroundColor: book.watched ? "#EAB308" : "#DC2626",
            clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)",
          }}
        />

        {/* Two-Page Spread Wrapper with Outer Stacked Page Edges */}
        <div className="flex items-stretch">
          {/* Left stacked paper edge thickness */}
          <div
            aria-hidden="true"
            className="hidden sm:block w-4 md:w-5 shrink-0 rounded-l-sm library-book-pages border-y border-l border-black/25"
          />

          {isPlaylistBook && playlistPage === 0 ? (
            /* PLAYLIST CONTENTS PAGE — Full spread listing each video as a page, NO video preview */
            <div className="flex-1 rounded-sm overflow-hidden shadow-inner">
              <div
                key={`playlist-book-contents-${book.id}`}
                className="real-open-book-paper book-ruled-lines relative px-6 py-6 sm:px-10 sm:py-8 flex flex-col justify-between min-h-[540px] animate-chapter-page overflow-hidden leading-[28px]"
              >
                <div aria-hidden="true" className="book-surround-bend" />
                <div aria-hidden="true" className="book-vertical-bend" />
                <div className="relative z-10 space-y-6">
                  {/* Ex-Libris Header & Passport Stamp */}
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-dashed border-black/15 dark:border-white/15">
                    <div className="min-w-0 space-y-1.5 max-w-2xl">
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400 block">
                        Ex Libris · {subjectName} · Contents Page
                      </span>
                      <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-snug tracking-tight">
                        {playlistQuery.data?.playlist?.title || book.title}
                      </h2>
                      <div className="pt-1 flex flex-wrap items-center gap-2.5">
                        <span className={cn("passport-ink-stamp", stampColorClass)}>
                          {stampLabel}
                        </span>
                        <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                          {entries.length} {entries.length === 1 ? "page" : "pages"}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 pt-1">
                        Choose any lecture below to turn directly to its video page.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {entries.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => openPlaylistPage(1)}
                          className="h-9 gap-1.5 text-xs cursor-pointer"
                        >
                          <span>Open p. 1</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Book Notes */}
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Book Notes
                      </span>
                      {!readOnly && !editingBookNotes && (
                        <button
                          type="button"
                          onClick={() => setEditingBookNotes(true)}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          {book.notes ? "Edit" : "Add note"}
                        </button>
                      )}
                    </div>
                    {editingBookNotes ? (
                      <div className="space-y-2">
                        <Textarea
                          value={bookNotesDraft}
                          onChange={(e) => setBookNotesDraft(e.target.value)}
                          rows={2}
                          placeholder="Jot key takeaways or chapter reminders for this playlist…"
                          className="text-xs resize-none bg-background text-foreground"
                          autoFocus
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            className="h-7 text-xs px-3 cursor-pointer"
                            onClick={async () => {
                              await updateMaterial.mutateAsync({
                                id: book.id,
                                notes: bookNotesDraft,
                              });
                              setEditingBookNotes(false);
                              toast.success("Book notes saved");
                            }}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs px-2 cursor-pointer"
                            onClick={() => {
                              setBookNotesDraft(book.notes || "");
                              setEditingBookNotes(false);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 italic">
                        {book.notes || "No margin notes written in this book yet."}
                      </p>
                    )}
                  </div>

                  {/* Full Contents Index (titles & page numbers only — no preview) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Videos &amp; Chapters Inside
                      </span>
                      {playlistQuery.isLoading ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-neutral-500">
                          <Loader2 className="h-3 w-3 animate-spin" /> Loading playlist contents…
                        </span>
                      ) : effectivePlaylistId &&
                        (!playlistQuery.data?.items || playlistQuery.data.items.length === 0) ? (
                        <button
                          type="button"
                          onClick={() => void playlistQuery.refetch()}
                          className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Retry chapters
                        </button>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 border-y border-black/10 dark:border-white/10 max-h-[420px] overflow-y-auto pr-1">
                      {entries.map((entry, idx) => {
                        const pageNum = idx + 1;
                        const isDone =
                          entry.type === "primary"
                            ? entry.completed
                            : entry.type === "user-chapter"
                              ? entry.chapter.completed
                              : false;
                        const entryTitle =
                          entry.type === "user-chapter" ? entry.chapter.title : entry.title;
                        return (
                          <div
                            key={entry.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => openPlaylistPage(pageNum)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openPlaylistPage(pageNum);
                              }
                            }}
                            className="group flex items-center gap-3 px-2 py-3 border-b border-black/8 dark:border-white/8 hover:bg-black/4 dark:hover:bg-white/5 transition-colors cursor-pointer"
                          >
                            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 w-10 shrink-0 tabular-nums">
                              p. {String(pageNum).padStart(2, "0")}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "text-xs sm:text-[13px] font-medium group-hover:text-primary transition-colors line-clamp-2",
                                  isDone && "line-through opacity-60",
                                )}
                              >
                                {entryTitle}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                                {entry.type === "playlist-video" && entry.duration && (
                                  <span>{entry.duration}</span>
                                )}
                                {entry.type === "user-chapter" && (
                                  <span className="uppercase">
                                    {entry.chapter.kind === "document"
                                      ? docKind(entry.chapter.title || entry.chapter.url)
                                      : entry.chapter.kind}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {entry.type === "user-chapter" && !readOnly && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await toggleChapter.mutateAsync({
                                        bookId: book.id,
                                        chapterId: entry.chapter.id,
                                        completed: !entry.chapter.completed,
                                      });
                                      toast.success(
                                        !entry.chapter.completed
                                          ? "Chapter stamped done"
                                          : "Chapter marked unread",
                                      );
                                    }}
                                    aria-label="Toggle chapter done"
                                    className="p-1 text-neutral-500 hover:text-primary cursor-pointer"
                                  >
                                    {entry.chapter.completed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                    ) : (
                                      <Circle className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteChapter.mutateAsync({
                                        bookId: book.id,
                                        chapterId: entry.chapter.id,
                                      });
                                      if (selectedEntryId === entry.id) setSelectedEntryId(null);
                                      toast.success("Chapter removed from book");
                                    }}
                                    aria-label={`Remove chapter ${entry.chapter.title}`}
                                    className="p-1 text-neutral-400 hover:text-destructive opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                              <ChevronRight className="h-3.5 w-3.5 text-neutral-400 group-hover:text-primary transition-transform group-hover:translate-x-0.5" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Contents Footer */}
                <div className="mt-6 pt-3 border-t border-dashed border-black/15 dark:border-white/15 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Table of Contents · p. i
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={entries.length === 0}
                    onClick={() => openPlaylistPage(1)}
                    className="h-8 px-3 text-xs gap-1 cursor-pointer"
                  >
                    <span>Next: p. 1</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ) : isPlaylistBook && playlistPage >= 1 ? (
            /* PLAYLIST SINGLE VIDEO PAGE — One video card only, NO contents log */
            <div className="flex-1 rounded-sm overflow-hidden shadow-inner">
              <div className="real-open-book-paper book-ruled-lines relative px-6 py-6 sm:px-10 sm:py-8 flex flex-col justify-between min-h-[540px] overflow-hidden leading-[28px]">
                <div aria-hidden="true" className="book-surround-bend" />
                <div aria-hidden="true" className="book-vertical-bend" />
                <div
                  key={`playlist-single-${playlistDisplayPage}-${activeEntry?.id || "empty"}`}
                  className="relative z-10 animate-chapter-page flex-1 flex flex-col gap-4 max-w-4xl w-full mx-auto"
                >
                  {activeEntry ? (
                    <ChapterPageContent
                      entry={activeEntry}
                      book={book}
                      subjectId={subjectId}
                      shareToken={shareToken}
                      readOnly={readOnly}
                      fullPage
                      onToggleBookDone={async () => {
                        await updateMaterial.mutateAsync({
                          id: book.id,
                          watched: !book.watched,
                        });
                        toast.success(!book.watched ? "Book stamped READ" : "Book marked unread");
                      }}
                      onToggleUserChapter={async (chapterId, completed) => {
                        await toggleChapter.mutateAsync({ bookId: book.id, chapterId, completed });
                        toast.success(completed ? "Chapter stamped done" : "Chapter marked unread");
                      }}
                      onSaveUserChapterNotes={async (chapterId, notes) => {
                        await updateChapterNotes.mutateAsync({ bookId: book.id, chapterId, notes });
                        toast.success("Chapter notes saved");
                      }}
                      onPlaylistProgress={(videoId, idx) => {
                        if (book.playlist_video_id === videoId && book.playlist_index === idx) {
                          return;
                        }
                        void updateMaterial.mutateAsync({
                          id: book.id,
                          playlist_video_id: videoId,
                          playlist_index: idx,
                        });
                      }}
                    />
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-3">
                      <BookOpen className="h-9 w-9 text-primary/70" />
                      <p className="font-serif text-lg font-medium">No video found for this page</p>
                    </div>
                  )}
                </div>

                {/* Single-Video Page Navigation Footer */}
                <div className="relative z-10 mt-6 pt-3 border-t border-dashed border-black/15 dark:border-white/15 flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      openPlaylistPage(playlistDisplayPage <= 1 ? 0 : playlistDisplayPage - 1)
                    }
                    className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>{playlistDisplayPage <= 1 ? "Contents" : "Prev"}</span>
                  </Button>

                  <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    p. {playlistDisplayPage} of {entries.length || 1}
                  </span>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={playlistDisplayPage >= entries.length}
                    onClick={() => openPlaylistPage(playlistDisplayPage + 1)}
                    className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 rounded-sm overflow-hidden shadow-inner">
              {/* LEFT PAGE — Title Page, Passport Stamp & Chapters Table of Contents */}
              <div className="real-open-book-paper book-ruled-lines lg:col-span-5 relative p-5 sm:p-7 lg:pr-11 flex flex-col justify-between min-h-[480px] border-b lg:border-b-0 lg:border-r border-black/15 dark:border-white/15 leading-[28px]">
                <div aria-hidden="true" className="book-surround-bend" />
                {/* Spine gutter shadow along right edge of left page */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 w-16 book-center-gutter-left z-[2]"
                />

                <div className="relative z-10 space-y-5">
                  {/* Ex-Libris Header & Passport Stamp */}
                  <div className="flex items-start justify-between gap-3 pb-4 border-b border-dashed border-black/15 dark:border-white/15">
                    <div className="min-w-0 space-y-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400 block">
                        Ex Libris · {subjectName}
                      </span>
                      <h2 className="font-serif text-xl sm:text-2xl font-bold leading-snug tracking-tight">
                        {book.title}
                      </h2>
                      <div className="pt-1 flex flex-wrap items-center gap-2">
                        <span className={cn("passport-ink-stamp", stampColorClass)}>
                          {stampLabel}
                        </span>
                        <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                          {entries.length} {entries.length === 1 ? "chapter" : "chapters"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Book Preface / Notes */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Book Notes
                      </span>
                      {!readOnly && !editingBookNotes && (
                        <button
                          type="button"
                          onClick={() => setEditingBookNotes(true)}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          {book.notes ? "Edit" : "Add note"}
                        </button>
                      )}
                    </div>
                    {editingBookNotes ? (
                      <div className="space-y-2">
                        <Textarea
                          value={bookNotesDraft}
                          onChange={(e) => setBookNotesDraft(e.target.value)}
                          rows={3}
                          placeholder="Jot key takeaways or chapter reminders for this book…"
                          className="text-xs resize-none bg-background text-foreground"
                          autoFocus
                        />
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            className="h-7 text-xs px-3 cursor-pointer"
                            onClick={async () => {
                              await updateMaterial.mutateAsync({
                                id: book.id,
                                notes: bookNotesDraft,
                              });
                              setEditingBookNotes(false);
                              toast.success("Book notes saved");
                            }}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs px-2 cursor-pointer"
                            onClick={() => {
                              setBookNotesDraft(book.notes || "");
                              setEditingBookNotes(false);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 italic">
                        {book.notes || "No margin notes written in this book yet."}
                      </p>
                    )}
                  </div>

                  {/* Chapters Table of Contents */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        Chapters Inside
                      </span>
                      {isPlaylistBook && playlistQuery.isLoading ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-neutral-500">
                          <Loader2 className="h-3 w-3 animate-spin" /> Loading playlist…
                        </span>
                      ) : isPlaylistBook &&
                        effectivePlaylistId &&
                        (!playlistQuery.data?.items || playlistQuery.data.items.length === 0) ? (
                        <button
                          type="button"
                          onClick={() => void playlistQuery.refetch()}
                          className="text-[10px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Retry chapters
                        </button>
                      ) : null}
                    </div>

                    <div className="max-h-[340px] overflow-y-auto pr-1 divide-y divide-black/8 dark:divide-white/8 border-y border-black/10 dark:border-white/10">
                      {entries.map((entry) => {
                        const isActive = activeEntry?.id === entry.id;
                        const isDone =
                          entry.type === "primary"
                            ? entry.completed
                            : entry.type === "user-chapter"
                              ? entry.chapter.completed
                              : false;
                        const Icon =
                          entry.type === "playlist-video"
                            ? PlayCircle
                            : entry.type === "primary"
                              ? entry.kind === "document"
                                ? FileText
                                : entry.kind === "playlist"
                                  ? ListVideo
                                  : entry.kind === "video"
                                    ? PlayCircle
                                    : Link2
                              : entry.chapter.kind === "document"
                                ? FileText
                                : entry.chapter.kind === "video" ||
                                    entry.chapter.kind === "playlist"
                                  ? ListVideo
                                  : Link2;

                        const openChapterEntry = () => {
                          const isDocEntry =
                            (entry.type === "primary" && entry.kind === "document") ||
                            (entry.type === "user-chapter" && entry.chapter.kind === "document");
                          if (isDocEntry) {
                            const rawUrl = (
                              entry.type === "primary" ? entry.url : entry.chapter.url
                            ).trim();
                            const isWebUrl =
                              rawUrl.startsWith("http://") ||
                              rawUrl.startsWith("https://") ||
                              rawUrl.startsWith("blob:") ||
                              rawUrl.startsWith("data:");
                            const path = !isWebUrl
                              ? storagePathFromUrl(rawUrl) || rawUrl || undefined
                              : undefined;
                            void navigate({
                              to: "/viewer",
                              search: {
                                path,
                                url: isWebUrl ? rawUrl : undefined,
                                name:
                                  entry.type === "user-chapter" ? entry.chapter.title : entry.title,
                                subjectId,
                                token: shareToken,
                              },
                            });
                            return;
                          }
                          setSelectedEntryId(entry.id);
                        };

                        return (
                          <div
                            key={entry.id}
                            role="button"
                            tabIndex={0}
                            onClick={openChapterEntry}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                openChapterEntry();
                              }
                            }}
                            className={cn(
                              "group flex items-center gap-2.5 px-2.5 py-2.5 transition-colors cursor-pointer",
                              isActive
                                ? "bg-primary/12 text-foreground"
                                : "hover:bg-black/4 dark:hover:bg-white/5",
                            )}
                          >
                            <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 w-7 shrink-0 tabular-nums">
                              {String(entry.number).padStart(2, "0")}
                            </span>
                            <Icon
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                isActive
                                  ? "text-primary"
                                  : "text-neutral-500 dark:text-neutral-400",
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "text-xs font-medium truncate",
                                  isDone && !isActive && "line-through opacity-60",
                                )}
                              >
                                {entry.type === "user-chapter" ? entry.chapter.title : entry.title}
                              </p>
                              {entry.type === "playlist-video" && entry.duration && (
                                <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                                  {entry.duration}
                                </span>
                              )}
                              {entry.type === "user-chapter" && (
                                <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 uppercase">
                                  {entry.chapter.kind === "document"
                                    ? docKind(entry.chapter.title || entry.chapter.url)
                                    : entry.chapter.kind}
                                </span>
                              )}
                            </div>

                            {/* Quick chapter actions */}
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {entry.type === "primary" && !readOnly && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await updateMaterial.mutateAsync({
                                      id: book.id,
                                      watched: !book.watched,
                                    });
                                    toast.success(
                                      !book.watched ? "Stamped complete" : "Marked unread",
                                    );
                                  }}
                                  aria-label={book.watched ? "Mark unread" : "Mark complete"}
                                  className="p-1 text-neutral-500 hover:text-primary cursor-pointer"
                                >
                                  {book.watched ? (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                  ) : (
                                    <Circle className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              {entry.type === "user-chapter" && !readOnly && (
                                <>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await toggleChapter.mutateAsync({
                                        bookId: book.id,
                                        chapterId: entry.chapter.id,
                                        completed: !entry.chapter.completed,
                                      });
                                      toast.success(
                                        !entry.chapter.completed
                                          ? "Chapter stamped done"
                                          : "Chapter marked unread",
                                      );
                                    }}
                                    aria-label="Toggle chapter done"
                                    className="p-1 text-neutral-500 hover:text-primary cursor-pointer"
                                  >
                                    {entry.chapter.completed ? (
                                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                    ) : (
                                      <Circle className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteChapter.mutateAsync({
                                        bookId: book.id,
                                        chapterId: entry.chapter.id,
                                      });
                                      if (selectedEntryId === entry.id) setSelectedEntryId(null);
                                      toast.success("Chapter removed from book");
                                    }}
                                    aria-label={`Remove chapter ${entry.chapter.title}`}
                                    className="p-1 text-neutral-400 hover:text-destructive opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {!readOnly && (
                      <AddMaterialDialog
                        subjectId={subjectId}
                        bookId={book.id}
                        bookTitle={book.title}
                        onAdded={(newChapterId) => setSelectedEntryId(newChapterId)}
                        trigger={
                          <button
                            type="button"
                            className="w-full mt-2 rounded-lg border border-dashed border-black/20 dark:border-white/20 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:border-primary hover:text-primary transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Add Chapter to This Book</span>
                          </button>
                        }
                      />
                    )}
                  </div>
                </div>

                {/* Left Page Footer Number */}
                <div className="relative z-10 pt-5 mt-4 flex items-center justify-between text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                  <span>TABLE OF CONTENTS</span>
                  <span>p. i</span>
                </div>
              </div>

              {/* RIGHT PAGE — Active Chapter Content Reader / Player */}
              <div className="real-open-book-paper book-ruled-lines lg:col-span-7 relative p-5 sm:p-7 lg:pl-11 flex flex-col justify-between min-h-[540px] leading-[28px]">
                <div aria-hidden="true" className="book-surround-bend" />
                {/* Spine gutter shadow along left edge of right page */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden lg:block absolute inset-y-0 left-0 w-16 book-center-gutter-right z-[2]"
                />

                <div
                  key={activeEntry?.id || "empty"}
                  className="relative z-10 animate-chapter-page flex-1 flex flex-col gap-4"
                >
                  {activeEntry ? (
                    <ChapterPageContent
                      entry={activeEntry}
                      book={book}
                      subjectId={subjectId}
                      shareToken={shareToken}
                      readOnly={readOnly}
                      onToggleBookDone={async () => {
                        await updateMaterial.mutateAsync({
                          id: book.id,
                          watched: !book.watched,
                        });
                        toast.success(!book.watched ? "Book stamped READ" : "Book marked unread");
                      }}
                      onToggleUserChapter={async (chapterId, completed) => {
                        await toggleChapter.mutateAsync({ bookId: book.id, chapterId, completed });
                        toast.success(completed ? "Chapter stamped done" : "Chapter marked unread");
                      }}
                      onSaveUserChapterNotes={async (chapterId, notes) => {
                        await updateChapterNotes.mutateAsync({ bookId: book.id, chapterId, notes });
                        toast.success("Chapter notes saved");
                      }}
                      onPlaylistProgress={(videoId, idx) => {
                        if (book.playlist_video_id === videoId && book.playlist_index === idx) {
                          return;
                        }
                        void updateMaterial.mutateAsync({
                          id: book.id,
                          playlist_video_id: videoId,
                          playlist_index: idx,
                        });
                      }}
                    />
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-12 gap-3">
                      <BookOpen className="h-9 w-9 text-primary/70" />
                      <p className="font-serif text-lg font-medium">Select a chapter to read</p>
                    </div>
                  )}
                </div>

                {/* Right Page Navigation Footer */}
                <div className="relative z-10 mt-6 pt-3 border-t border-dashed border-black/15 dark:border-white/15 flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={activeIndex <= 0}
                    onClick={() => {
                      const prev = entries[activeIndex - 1];
                      if (prev) setSelectedEntryId(prev.id);
                    }}
                    className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </Button>

                  <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                    p. {activeIndex >= 0 ? activeIndex + 1 : 1} of {entries.length || 1}
                  </span>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={activeIndex < 0 || activeIndex >= entries.length - 1}
                    onClick={() => {
                      const next = entries[activeIndex + 1];
                      if (next) setSelectedEntryId(next.id);
                    }}
                    className="h-8 px-2.5 text-xs gap-1 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Right stacked paper edge thickness */}
          <div
            aria-hidden="true"
            className="hidden sm:block w-4 md:w-5 shrink-0 rounded-r-sm library-book-pages border-y border-r border-black/25"
          />
        </div>
      </div>
    </div>
  );
}

function ChapterPageContent({
  entry,
  book,
  subjectId,
  shareToken,
  readOnly,
  fullPage = false,
  onToggleBookDone,
  onToggleUserChapter,
  onSaveUserChapterNotes,
  onPlaylistProgress,
}: {
  entry: ActiveChapterEntry;
  book: Material;
  subjectId: string;
  shareToken?: string;
  readOnly: boolean;
  fullPage?: boolean;
  onToggleBookDone: () => Promise<void>;
  onToggleUserChapter: (chapterId: string, completed: boolean) => Promise<void>;
  onSaveUserChapterNotes: (chapterId: string, notes: string) => Promise<void>;
  onPlaylistProgress: (videoId: string, idx: number) => void;
}) {
  const chapterTitle = entry.type === "user-chapter" ? entry.chapter.title : entry.title;
  const isDoc =
    (entry.type === "primary" && entry.kind === "document") ||
    (entry.type === "user-chapter" && entry.chapter.kind === "document");
  const isPlaylistChapter =
    (entry.type === "primary" && entry.kind === "playlist") ||
    (entry.type === "user-chapter" &&
      (entry.chapter.kind === "playlist" ||
        Boolean(entry.chapter.playlist_id) ||
        Boolean(parseYouTubeUrl(entry.chapter.url || "")?.playlistId)));
  const isVideo =
    entry.type === "playlist-video" ||
    (entry.type === "primary" && (entry.kind === "video" || entry.kind === "playlist")) ||
    (entry.type === "user-chapter" &&
      (entry.chapter.kind === "video" || entry.chapter.kind === "playlist"));
  const docUrl =
    entry.type === "primary" ? entry.url : entry.type === "user-chapter" ? entry.chapter.url : "";
  const videoId =
    entry.type === "playlist-video"
      ? entry.videoId
      : entry.type === "primary"
        ? entry.youtubeId
        : entry.chapter.youtube_id || parseYouTubeUrl(entry.chapter.url)?.videoId || null;
  const chapterPlaylistId =
    entry.type === "playlist-video"
      ? book.playlist_id || parseYouTubeUrl(book.url || "")?.playlistId || null
      : entry.type === "primary"
        ? entry.playlistId
        : entry.chapter.playlist_id || parseYouTubeUrl(entry.chapter.url || "")?.playlistId || null;

  const storedPath = isDoc ? storagePathFromUrl(docUrl) || docUrl : "";
  const resolvedDocQuery = useQuery({
    queryKey: ["open-book-chapter-doc", entry.id, storedPath, shareToken],
    queryFn: () => resolveDocumentResource(storedPath, chapterTitle, shareToken),
    enabled: isDoc && Boolean(storedPath),
    staleTime: 10 * 60 * 1000,
  });

  const [chapterNoteDraft, setChapterNoteDraft] = useState(
    entry.type === "user-chapter" ? entry.chapter.notes || "" : "",
  );
  const [editingNote, setEditingNote] = useState(false);

  useEffect(() => {
    setChapterNoteDraft(entry.type === "user-chapter" ? entry.chapter.notes || "" : "");
    setEditingNote(false);
    if (entry.type === "playlist-video") {
      onPlaylistProgress(entry.videoId, entry.playlistIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.id]);

  const isCompleted =
    entry.type === "primary"
      ? book.watched
      : entry.type === "user-chapter"
        ? entry.chapter.completed
        : false;

  const isDirectHttp =
    Boolean(docUrl) &&
    (docUrl.startsWith("http://") || docUrl.startsWith("https://") || docUrl.startsWith("blob:"));

  const playerMaterial = useMemo<Material>(
    () => ({
      ...book,
      id: entry.type === "primary" ? book.id : `${book.id}-${entry.id}`,
      kind: isPlaylistChapter && !videoId ? "playlist" : "video",
      title: chapterTitle,
      url:
        entry.type === "playlist-video"
          ? `https://www.youtube.com/watch?v=${entry.videoId}`
          : docUrl || book.url,
      youtube_id: videoId,
      playlist_id: chapterPlaylistId,
      playlist_index: entry.type === "playlist-video" ? entry.playlistIndex : book.playlist_index,
      progress_seconds: entry.type === "primary" ? book.progress_seconds : 0,
      watched: isCompleted,
    }),
    [book, entry, chapterTitle, docUrl, videoId, chapterPlaylistId, isPlaylistChapter, isCompleted],
  );

  const directPlaylistEmbedUrl = useMemo(() => {
    if (entry.type === "playlist-video" && videoId && chapterPlaylistId) {
      return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?list=${encodeURIComponent(chapterPlaylistId)}&autoplay=0&rel=0&modestbranding=1&playsinline=1`;
    }
    if (isPlaylistChapter && chapterPlaylistId) {
      return videoId
        ? `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?list=${encodeURIComponent(chapterPlaylistId)}&autoplay=0&rel=0&modestbranding=1&playsinline=1`
        : `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(chapterPlaylistId)}&autoplay=0&rel=0&modestbranding=1&playsinline=1`;
    }
    return null;
  }, [entry.type, isPlaylistChapter, videoId, chapterPlaylistId]);

  return (
    <div className="flex flex-col gap-4 flex-1">
      {/* Chapter Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-black/10 dark:border-white/10">
        <div className="min-w-0 flex-1">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary block">
            Chapter {String(entry.number).padStart(2, "0")}
            {entry.type === "playlist-video" && entry.duration ? ` · ${entry.duration}` : ""}
          </span>
          <h3 className="font-serif text-lg sm:text-xl font-semibold leading-snug mt-0.5">
            {chapterTitle}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {isDoc && (
            <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
              <Link
                to="/viewer"
                search={{
                  path: storedPath,
                  name: chapterTitle,
                  subjectId,
                  token: shareToken,
                }}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Full Desk</span>
              </Link>
            </Button>
          )}
          {!readOnly && entry.type !== "playlist-video" && (
            <Button
              type="button"
              variant={isCompleted ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs gap-1.5 cursor-pointer"
              onClick={() => {
                if (entry.type === "primary") {
                  void onToggleBookDone();
                } else {
                  void onToggleUserChapter(entry.chapter.id, !entry.chapter.completed);
                }
              }}
            >
              {isCompleted ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Stamped</span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5" />
                  <span>Stamp Done</span>
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Stage */}
      <div className={cn("flex-1 min-h-[340px]", fullPage && "w-full")}>
        {isVideo && directPlaylistEmbedUrl ? (
          <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-black/15 dark:border-white/15 bg-black shadow-md">
            <iframe
              key={directPlaylistEmbedUrl}
              src={directPlaylistEmbedUrl}
              title={chapterTitle}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        ) : isVideo && videoId ? (
          <YouTubePlayer
            material={playerMaterial}
            onCompleted={() => {
              if (entry.type === "primary" && !book.watched && !readOnly) {
                void onToggleBookDone();
              }
            }}
          />
        ) : isDoc ? (
          <div className="rounded-xl border border-black/15 dark:border-white/15 bg-card/85 overflow-hidden min-h-[340px] flex flex-col items-center justify-center p-8 text-center">
            {resolvedDocQuery.isLoading ? (
              <ViewerSpinner label="Preparing document…" />
            ) : (
              <div className="max-w-sm space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {docKind(
                      resolvedDocQuery.data?.filename || chapterTitle || docUrl,
                    ).toUpperCase()}{" "}
                    Document
                  </p>
                  <h4 className="font-serif text-xl font-semibold text-foreground">
                    {chapterTitle}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Open this document in the full Kamimo PDF Studio for wrapped-passport reading,
                    annotations, bookmarks, notepad, and Ask Gemini.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button asChild size="default" className="gap-2">
                    <Link
                      to="/viewer"
                      search={{
                        path: isDirectHttp ? undefined : storedPath || undefined,
                        url: isDirectHttp ? docUrl : undefined,
                        name: chapterTitle,
                        subjectId,
                        token: shareToken,
                      }}
                    >
                      <Maximize2 className="h-4 w-4" />
                      <span>Open in PDF Viewer</span>
                    </Link>
                  </Button>
                  {isDirectHttp && (
                    <Button asChild variant="outline" size="default" className="gap-1.5">
                      <a href={docUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Source Link</span>
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-black/20 dark:border-white/20 p-8 text-center space-y-3 my-auto">
            <Link2 className="h-7 w-7 text-primary mx-auto" />
            <h4 className="font-serif text-lg font-medium">{chapterTitle}</h4>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto break-all">{docUrl}</p>
            {isDirectHttp && (
              <Button asChild size="sm" className="gap-1.5">
                <a href={docUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open Chapter Link</span>
                </a>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Inline Chapter Notes for user-added chapters */}
      {entry.type === "user-chapter" && (
        <div className="pt-2 border-t border-black/8 dark:border-white/8 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Chapter Margin Notes
            </span>
            {!readOnly && !editingNote && (
              <button
                type="button"
                onClick={() => setEditingNote(true)}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                {entry.chapter.notes ? "Edit" : "Write note"}
              </button>
            )}
          </div>
          {editingNote ? (
            <div className="space-y-2">
              <Textarea
                value={chapterNoteDraft}
                onChange={(e) => setChapterNoteDraft(e.target.value)}
                rows={2}
                className="text-xs resize-none bg-background text-foreground"
                autoFocus
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  className="h-7 text-xs px-3 cursor-pointer"
                  onClick={async () => {
                    await onSaveUserChapterNotes(entry.chapter.id, chapterNoteDraft);
                    setEditingNote(false);
                  }}
                >
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs px-2 cursor-pointer"
                  onClick={() => {
                    setChapterNoteDraft(entry.chapter.notes || "");
                    setEditingNote(false);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-neutral-600 dark:text-neutral-400 italic">
              {entry.chapter.notes || "No margin notes on this chapter yet."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
