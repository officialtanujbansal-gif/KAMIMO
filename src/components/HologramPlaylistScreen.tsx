import { useEffect, useMemo, useRef, useState } from "react";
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
  Loader2,
  Maximize2,
  Minimize2,
  NotebookPen,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ViewerSpinner } from "@/components/DocumentViewer";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { AddMaterialDialog } from "@/components/AddMaterialDialog";
import { type BookChapter, type Material } from "@/lib/atheneum";
import { resolveDocumentResource } from "@/lib/documents";
import { docKind, storagePathFromUrl } from "@/lib/viewer";
import { getSavedVideoPosition } from "@/lib/videoResume";
import { parseYouTubeUrl } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const MONITOR_DESK_SRC = "/assets/aistudio/Gemini_Generated_Image__7__82e623e5.webp";
const ARTWORK_W = 2688;
const ARTWORK_H = 1512;
const ARTWORK_RATIO = ARTWORK_W / ARTWORK_H;

export type HoloEntry =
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

interface HologramPlaylistScreenProps {
  book: Material;
  bookNumber: number;
  subjectId: string;
  subjectName: string;
  shareToken?: string;
  readOnly?: boolean;
  playlistTitle?: string;
  isPlaylistBook: boolean;
  isPlaylistLoading: boolean;
  effectivePlaylistId: string | null;
  hasPlaylistItems: boolean;
  entries: HoloEntry[];
  activeEntry: HoloEntry | null;
  activeIndex: number;
  onSelectEntry: (entryId: string) => void;
  onRetryPlaylist: () => void;
  onClose: () => void;
  backLabel?: string;
  onSaveBookNotes: (notes: string) => Promise<void>;
  onToggleBookDone: () => Promise<void>;
  onToggleUserChapter: (chapterId: string, completed: boolean) => Promise<void>;
  onSaveUserChapterNotes: (chapterId: string, notes: string) => Promise<void>;
  onDeleteUserChapter: (chapterId: string) => Promise<void>;
  onPlaylistProgress: (videoId: string, idx: number) => void;
}

function useIsDesktop(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(() => {
    if (typeof window === "undefined") return null;
    return window.matchMedia("(min-width: 768px)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function useCoverRect(ref: React.RefObject<HTMLDivElement | null>, active: boolean) {
  const [rect, setRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;

    const compute = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const containerRatio = cw / ch;
      let width = cw;
      let height = ch;
      let left = 0;
      let top = 0;
      if (containerRatio > ARTWORK_RATIO) {
        width = cw;
        height = cw / ARTWORK_RATIO;
        left = 0;
        top = (ch - height) * 0.44;
      } else {
        height = ch;
        width = ch * ARTWORK_RATIO;
        left = (cw - width) * 0.5;
        top = 0;
      }
      setRect({ left, top, width, height });
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, active]);

  return rect;
}

function getEntryThumbUrl(entry: HoloEntry, fallbackBook: Material): string | null {
  const videoId =
    entry.type === "playlist-video"
      ? entry.videoId
      : entry.type === "primary"
        ? entry.youtubeId || parseYouTubeUrl(entry.url || "")?.videoId || fallbackBook.youtube_id
        : entry.chapter.youtube_id || parseYouTubeUrl(entry.chapter.url || "")?.videoId || null;

  if (videoId && /^[\w-]{6,20}$/.test(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
  }
  return null;
}

export function HologramPlaylistScreen({
  book,
  subjectId,
  subjectName,
  shareToken,
  readOnly = false,
  playlistTitle,
  isPlaylistBook,
  isPlaylistLoading,
  effectivePlaylistId,
  hasPlaylistItems,
  entries,
  activeEntry,
  activeIndex,
  onSelectEntry,
  backLabel = "Back to Study Desk",
  onRetryPlaylist,
  onClose,
  onSaveBookNotes,
  onToggleBookDone,
  onToggleUserChapter,
  onSaveUserChapterNotes,
  onDeleteUserChapter,
  onPlaylistProgress,
}: HologramPlaylistScreenProps) {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useIsDesktop();
  const [isExpanded, setIsExpanded] = useState(false);
  const coverRect = useCoverRect(stageRef, isDesktop === true && !isExpanded);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState(book.notes || "");
  const [chapterNotesDraft, setChapterNotesDraft] = useState("");
  const [thumbFailed, setThumbFailed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setNotesDraft(book.notes || "");
  }, [book.id, book.notes]);

  useEffect(() => {
    setChapterNotesDraft(
      activeEntry?.type === "user-chapter" ? activeEntry.chapter.notes || "" : "",
    );
  }, [activeEntry?.id, activeEntry]);

  useEffect(() => {
    if (activeEntry?.type === "playlist-video") {
      onPlaylistProgress(activeEntry.videoId, activeEntry.playlistIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEntry?.id]);

  const displayTitle = playlistTitle || book.title;
  const activeTitle = activeEntry
    ? activeEntry.type === "user-chapter"
      ? activeEntry.chapter.title
      : activeEntry.title
    : displayTitle;

  const isDocEntry =
    (activeEntry?.type === "primary" && activeEntry.kind === "document") ||
    (activeEntry?.type === "user-chapter" && activeEntry.chapter.kind === "document");

  const isPlaylistChapter =
    (activeEntry?.type === "primary" && activeEntry.kind === "playlist") ||
    (activeEntry?.type === "user-chapter" &&
      (activeEntry.chapter.kind === "playlist" ||
        Boolean(activeEntry.chapter.playlist_id) ||
        Boolean(parseYouTubeUrl(activeEntry.chapter.url || "")?.playlistId)));

  const isVideoEntry =
    activeEntry?.type === "playlist-video" ||
    (activeEntry?.type === "primary" &&
      (activeEntry.kind === "video" || activeEntry.kind === "playlist")) ||
    (activeEntry?.type === "user-chapter" &&
      (activeEntry.chapter.kind === "video" || activeEntry.chapter.kind === "playlist"));

  const docUrl =
    activeEntry?.type === "primary"
      ? activeEntry.url
      : activeEntry?.type === "user-chapter"
        ? activeEntry.chapter.url
        : "";

  const videoId =
    activeEntry?.type === "playlist-video"
      ? activeEntry.videoId
      : activeEntry?.type === "primary"
        ? activeEntry.youtubeId
        : activeEntry?.type === "user-chapter"
          ? activeEntry.chapter.youtube_id ||
            parseYouTubeUrl(activeEntry.chapter.url)?.videoId ||
            null
          : null;

  const chapterPlaylistId =
    activeEntry?.type === "playlist-video"
      ? book.playlist_id || parseYouTubeUrl(book.url || "")?.playlistId || null
      : activeEntry?.type === "primary"
        ? activeEntry.playlistId
        : activeEntry?.type === "user-chapter"
          ? activeEntry.chapter.playlist_id ||
            parseYouTubeUrl(activeEntry.chapter.url || "")?.playlistId ||
            null
          : null;

  const storedPath = isDocEntry ? storagePathFromUrl(docUrl) || docUrl : "";
  const resolvedDocQuery = useQuery({
    queryKey: ["monitor-chapter-doc", activeEntry?.id, storedPath, shareToken],
    queryFn: () => resolveDocumentResource(storedPath, activeTitle, shareToken),
    enabled: isDocEntry && Boolean(storedPath),
    staleTime: 10 * 60 * 1000,
  });

  const isDirectHttp =
    Boolean(docUrl) &&
    (docUrl.startsWith("http://") || docUrl.startsWith("https://") || docUrl.startsWith("blob:"));

  const activeIsCompleted =
    activeEntry?.type === "primary"
      ? book.watched
      : activeEntry?.type === "user-chapter"
        ? activeEntry.chapter.completed
        : book.watched;

  const entryResumeKey = activeEntry ? `${book.id}::${activeEntry.id}` : book.id;

  const playerMaterial = useMemo<Material>(() => {
    const savedSec = getSavedVideoPosition(entryResumeKey, videoId);
    const fallbackSec =
      activeEntry?.type === "primary" && !book.watched ? book.progress_seconds : 0;
    return {
      ...book,
      id: activeEntry?.type === "primary" ? book.id : `${book.id}-${activeEntry?.id ?? "vid"}`,
      kind: isPlaylistChapter && !videoId ? "playlist" : "video",
      title: activeTitle,
      url:
        activeEntry?.type === "playlist-video"
          ? `https://www.youtube.com/watch?v=${activeEntry.videoId}`
          : docUrl || book.url,
      youtube_id: videoId,
      playlist_id: chapterPlaylistId,
      playlist_index:
        activeEntry?.type === "playlist-video" ? activeEntry.playlistIndex : book.playlist_index,
      progress_seconds: savedSec >= 2 ? savedSec : fallbackSec,
      watched: activeIsCompleted,
    };
  }, [
    book,
    activeEntry,
    entryResumeKey,
    activeTitle,
    docUrl,
    videoId,
    chapterPlaylistId,
    isPlaylistChapter,
    activeIsCompleted,
  ]);

  /**
   * Clean two-column Video Playlist UI matching the reference layout:
   * - Centered "Video Playlist" title bar
   * - Left: Main video stage + bold title directly underneath + prev/next/notes
   * - Right: Scrollable thumbnail + title card queue with solid border on active video
   */
  const renderVideoPlaylistCard = (compact: boolean) => (
    <div
      className={cn(
        "flex h-full w-full flex-col bg-[#e9e9eb] text-[#111827] overflow-hidden select-none",
        compact ? "p-2.5 sm:p-3 gap-1.5" : "p-4 sm:p-6 gap-4 rounded-2xl shadow-2xl",
      )}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 shrink-0 px-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2
            className={cn(
              "font-sans font-extrabold tracking-tight text-[#0f172a] truncate",
              compact ? "text-xs sm:text-sm md:text-base" : "text-xl sm:text-2xl",
            )}
          >
            Video Playlist
          </h2>
          {isPlaylistLoading && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-neutral-500 shrink-0" />
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-2 font-medium transition-colors cursor-pointer",
              compact ? "h-6 text-[9.5px]" : "h-8 text-xs px-2.5",
              notesOpen
                ? "border-[#111827] bg-[#111827] text-white"
                : "border-black/15 bg-white text-[#1f2937] hover:bg-neutral-100",
            )}
          >
            <NotebookPen className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
            <span>Notes</span>
          </button>

          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                if (activeEntry?.type === "user-chapter") {
                  void onToggleUserChapter(activeEntry.chapter.id, !activeEntry.chapter.completed);
                } else {
                  void onToggleBookDone();
                }
              }}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 font-medium transition-colors cursor-pointer",
                compact ? "h-6 text-[9.5px]" : "h-8 text-xs px-2.5",
                activeIsCompleted
                  ? "border-emerald-600 bg-emerald-600 text-white"
                  : "border-black/15 bg-white text-[#1f2937] hover:bg-neutral-100",
              )}
            >
              {activeIsCompleted ? (
                <CheckCircle2 className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
              ) : (
                <Circle className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
              )}
              <span className="hidden sm:inline">{activeIsCompleted ? "Done" : "Mark Done"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? "Return to monitor view" : "Expand video playlist"}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border border-black/15 bg-white px-2 font-medium text-[#1f2937] hover:bg-neutral-100 transition-colors cursor-pointer",
              compact ? "h-6 text-[9.5px]" : "h-8 text-xs px-2.5",
            )}
          >
            {isExpanded ? (
              <Minimize2 className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
            ) : (
              <Maximize2 className={compact ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} />
            )}
            <span className="hidden sm:inline">{isExpanded ? "Monitor" : "Expand"}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column White Surface Card */}
      <div
        className={cn(
          "flex flex-1 min-h-0 flex-col md:flex-row rounded-[12px] bg-white/90 shadow-[0_6px_26px_rgba(0,0,0,0.12)] border border-black/8 overflow-hidden",
        )}
      >
        {/* LEFT COLUMN (~64%): Video Player + Title Underneath */}
        <div
          className={cn(
            "flex flex-col md:w-[63%] lg:w-[65%] min-h-0 border-b md:border-b-0 md:border-r border-black/10 bg-[#f6f6f7]",
            compact ? "p-2 sm:p-2.5 gap-1.5" : "p-4 sm:p-5 gap-3",
          )}
        >
          <div className="relative flex-1 min-h-[140px] w-full overflow-hidden rounded-[8px] bg-[#0b0d12] shadow-md flex items-center justify-center">
            {isVideoEntry && (videoId || chapterPlaylistId) ? (
              <div className="h-full w-full p-0">
                <YouTubePlayer
                  key={entryResumeKey}
                  material={playerMaterial}
                  resumeKey={entryResumeKey}
                  persistMaterialId={book.id}
                  autoplay={false}
                  fillContainer
                  compactBar={compact}
                  onCompleted={() => {
                    if (activeEntry?.type === "primary" && !book.watched && !readOnly) {
                      void onToggleBookDone();
                    }
                  }}
                />
              </div>
            ) : isDocEntry ? (
              <div className="h-full w-full flex flex-col items-center justify-center p-4 text-center bg-neutral-900 text-white gap-2.5">
                {resolvedDocQuery.isLoading ? (
                  <ViewerSpinner label="Loading document…" />
                ) : (
                  <>
                    <FileText className="h-8 w-8 text-amber-300" />
                    <p className="text-sm font-bold">{activeTitle}</p>
                    <Button asChild size="sm" className="h-7 text-xs">
                      <Link
                        to="/viewer"
                        search={{
                          path: isDirectHttp ? undefined : storedPath || undefined,
                          url: isDirectHttp ? docUrl : undefined,
                          name: activeTitle,
                          subjectId,
                          token: shareToken,
                        }}
                      >
                        Open PDF Studio
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center p-4 text-center bg-neutral-900 text-white gap-2">
                <Link2 className="h-7 w-7 text-cyan-300" />
                <p className="text-sm font-bold">{activeTitle}</p>
                {isDirectHttp && (
                  <a
                    href={docUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md bg-white px-3 py-1 text-xs font-semibold text-black"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Link</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Active Video Title + Prev/Next Controls */}
          <div className="flex items-center justify-between gap-2 shrink-0 px-0.5">
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "font-sans font-bold text-[#0f172a] truncate leading-tight",
                  compact ? "text-[11px] sm:text-xs" : "text-base sm:text-lg",
                )}
              >
                {activeTitle}
              </p>
              {activeEntry?.type === "playlist-video" && activeEntry.duration && (
                <span className="text-[10px] font-mono text-neutral-500">
                  Track {String(Math.max(1, activeIndex + 1)).padStart(2, "0")} ·{" "}
                  {activeEntry.duration}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => {
                  const prev = entries[activeIndex - 1];
                  if (prev) onSelectEntry(prev.id);
                }}
                aria-label="Previous video"
                className={cn(
                  "inline-flex items-center justify-center rounded-md border border-black/15 bg-white text-[#111827] hover:bg-neutral-100 disabled:opacity-35 cursor-pointer",
                  compact ? "h-6 w-6" : "h-8 px-2.5 gap-1 text-xs font-semibold",
                )}
              >
                <ChevronLeft className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
                {!compact && <span className="hidden sm:inline">Prev</span>}
              </button>
              <button
                type="button"
                disabled={activeIndex < 0 || activeIndex >= entries.length - 1}
                onClick={() => {
                  const next = entries[activeIndex + 1];
                  if (next) onSelectEntry(next.id);
                }}
                aria-label="Next video"
                className={cn(
                  "inline-flex items-center justify-center rounded-md border border-black/15 bg-white text-[#111827] hover:bg-neutral-100 disabled:opacity-35 cursor-pointer",
                  compact ? "h-6 w-6" : "h-8 px-2.5 gap-1 text-xs font-semibold",
                )}
              >
                {!compact && <span className="hidden sm:inline">Next</span>}
                <ChevronRight className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
              </button>
            </div>
          </div>

          {/* Collapsible Notes Strip */}
          {notesOpen && (
            <div className="rounded-lg border border-black/12 bg-white p-2.5 space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                  {activeEntry?.type === "user-chapter" ? "Chapter Notes" : "Playlist Notes"}
                </span>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (activeEntry?.type === "user-chapter") {
                        await onSaveUserChapterNotes(activeEntry.chapter.id, chapterNotesDraft);
                      } else {
                        await onSaveBookNotes(notesDraft);
                      }
                    }}
                    className="rounded bg-[#111827] px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                  >
                    Save
                  </button>
                )}
              </div>
              <Textarea
                value={activeEntry?.type === "user-chapter" ? chapterNotesDraft : notesDraft}
                onChange={(e) =>
                  activeEntry?.type === "user-chapter"
                    ? setChapterNotesDraft(e.target.value)
                    : setNotesDraft(e.target.value)
                }
                rows={compact ? 2 : 3}
                readOnly={readOnly}
                placeholder="Write timestamps, key formulas, or takeaways…"
                className="text-xs resize-none bg-neutral-50 border-black/15 text-[#111827] placeholder:text-neutral-400"
              />
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (~37%): Clean Thumbnail + Title Queue Matching Reference */}
        <aside
          className={cn(
            "flex flex-col md:w-[37%] lg:w-[35%] min-h-0 bg-[#ececef]",
            compact ? "p-2 gap-1.5" : "p-3.5 sm:p-4 gap-2.5",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-0.5 shrink-0">
            <h3
              className={cn(
                "font-sans font-bold text-[#111827] truncate",
                compact ? "text-[10.5px] sm:text-xs" : "text-sm sm:text-base",
              )}
            >
              {displayTitle}
            </h3>
            {isPlaylistBook && effectivePlaylistId && !hasPlaylistItems && !isPlaylistLoading && (
              <button
                type="button"
                onClick={onRetryPlaylist}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-600 hover:text-black cursor-pointer shrink-0"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </div>

          <div
            className={cn(
              "flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5",
              "[&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-neutral-200/80 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-neutral-400 hover:[&::-webkit-scrollbar-thumb]:bg-neutral-500",
            )}
          >
            {entries.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">No items in playlist.</div>
            ) : (
              entries.map((entry) => {
                const isActive = activeEntry?.id === entry.id;
                const entryTitle =
                  entry.type === "user-chapter" ? entry.chapter.title : entry.title;
                const rawThumb = getEntryThumbUrl(entry, book);
                const thumbUrl = rawThumb && !thumbFailed[entry.id] ? rawThumb : null;
                const isDone =
                  entry.type === "primary"
                    ? entry.completed
                    : entry.type === "user-chapter"
                      ? entry.chapter.completed
                      : false;

                const handleSelect = () => {
                  const rowIsDoc =
                    (entry.type === "primary" && entry.kind === "document") ||
                    (entry.type === "user-chapter" && entry.chapter.kind === "document");
                  if (rowIsDoc) {
                    const rawUrl = (
                      entry.type === "primary" ? entry.url : entry.chapter.url
                    ).trim();
                    const isWeb =
                      rawUrl.startsWith("http://") ||
                      rawUrl.startsWith("https://") ||
                      rawUrl.startsWith("blob:") ||
                      rawUrl.startsWith("data:");
                    const path = !isWeb ? storagePathFromUrl(rawUrl) || rawUrl : undefined;
                    void navigate({
                      to: "/viewer",
                      search: {
                        path,
                        url: isWeb ? rawUrl : undefined,
                        name: entryTitle,
                        subjectId,
                        token: shareToken,
                      },
                    });
                    return;
                  }
                  onSelectEntry(entry.id);
                };

                return (
                  <div
                    key={entry.id}
                    role="button"
                    tabIndex={0}
                    onClick={handleSelect}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelect();
                      }
                    }}
                    className={cn(
                      "group flex items-center gap-2 rounded-[8px] transition-all cursor-pointer overflow-hidden shadow-xs",
                      compact ? "p-1" : "p-1.5",
                      isActive
                        ? "bg-[#d4d4d8] border-[1.5px] border-[#111827]"
                        : "bg-white border border-black/8 hover:bg-neutral-50 hover:border-black/25",
                    )}
                  >
                    {/* Thumbnail Left */}
                    <div
                      className={cn(
                        "relative shrink-0 overflow-hidden rounded-[5px] bg-[#18181b] flex items-center justify-center",
                        compact ? "h-9 w-16" : "h-14 w-24",
                      )}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          onError={() => setThumbFailed((prev) => ({ ...prev, [entry.id]: true }))}
                          className="h-full w-full object-cover"
                        />
                      ) : entry.type === "user-chapter" && entry.chapter.kind === "document" ? (
                        <FileText className="h-4 w-4 text-amber-300" />
                      ) : (
                        <Play className="h-4 w-4 text-white/80 fill-current" />
                      )}
                      {isActive && (
                        <span className="absolute bottom-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#111827] text-white">
                          <Play className="h-2 w-2 fill-current ml-px" />
                        </span>
                      )}
                    </div>

                    {/* Title Right */}
                    <div className="min-w-0 flex-1 pr-1">
                      <p
                        className={cn(
                          "font-sans font-bold text-[#111827] leading-snug line-clamp-2",
                          compact ? "text-[9.5px] sm:text-[10.5px]" : "text-xs sm:text-[13px]",
                          isDone && !isActive && "line-through opacity-55",
                        )}
                      >
                        {entryTitle}
                      </p>
                      <span
                        className={cn(
                          "font-mono text-neutral-500 block mt-0.5",
                          compact ? "text-[8px]" : "text-[10px]",
                        )}
                      >
                        {entry.type === "playlist-video"
                          ? entry.duration || `#${entry.number}`
                          : entry.type === "user-chapter"
                            ? entry.chapter.kind === "document"
                              ? docKind(entry.chapter.title || entry.chapter.url).toUpperCase()
                              : entry.chapter.kind.toUpperCase()
                            : `#${entry.number}`}
                      </span>
                    </div>

                    {entry.type === "user-chapter" && !readOnly && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          await onDeleteUserChapter(entry.chapter.id);
                          toast.success("Chapter removed");
                        }}
                        aria-label={`Remove ${entryTitle}`}
                        className="p-1 text-neutral-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </div>
  );

  // Expanded full-viewport mode
  if (isExpanded) {
    return (
      <div className="flex flex-1 min-h-[calc(100vh-3.5rem)] w-full flex-col bg-[#14111d] p-3 sm:p-5 gap-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/15 bg-black/50 px-3.5 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>
          <div className="flex items-center gap-2">
            {!readOnly && (
              <AddMaterialDialog
                subjectId={subjectId}
                bookId={book.id}
                bookTitle={book.title}
                onAdded={(newChapterId) => onSelectEntry(newChapterId)}
                trigger={
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#fde047] px-3.5 text-xs font-bold text-[#120e08] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Chapter</span>
                  </button>
                }
              />
            )}
          </div>
        </div>
        <div className="flex-1 min-h-[540px]">{renderVideoPlaylistCard(false)}</div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 w-full flex-col bg-[#130f1e]">
      {/* Top floating bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 bg-[linear-gradient(180deg,rgba(10,8,18,0.86)_0%,rgba(10,8,18,0.35)_70%,transparent_100%)] px-4 pt-2.5 pb-6 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="comic-caption-box-subtle inline-flex h-8 items-center gap-1.5 px-3 text-[11px] hover:brightness-105 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>
          <span className="hidden md:inline rounded-md border border-white/15 bg-black/55 px-2.5 py-1 font-mono text-[10px] text-white/90 truncate max-w-[260px] backdrop-blur-md">
            {subjectName} · {displayTitle}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {!readOnly && (
            <AddMaterialDialog
              subjectId={subjectId}
              bookId={book.id}
              bookTitle={book.title}
              onAdded={(newChapterId) => onSelectEntry(newChapterId)}
              trigger={
                <button
                  type="button"
                  className="comic-caption-box inline-flex h-8 items-center gap-1.5 px-3 text-[11px] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Chapter</span>
                </button>
              }
            />
          )}
        </div>
      </div>

      {/* DESKTOP: Rainy-Night iMac Monitor Desk Frame with Live Video Playlist Inside! */}
      {isDesktop === true ? (
        <div
          ref={stageRef}
          className="relative w-full h-[calc(100vh-3.5rem)] min-h-[580px] overflow-hidden bg-[#130f1e]"
        >
          <div
            style={
              coverRect
                ? {
                    left: `${coverRect.left}px`,
                    top: `${coverRect.top}px`,
                    width: `${coverRect.width}px`,
                    height: `${coverRect.height}px`,
                  }
                : { inset: 0 }
            }
            className="absolute overflow-hidden"
          >
            <img
              src={MONITOR_DESK_SRC}
              alt="Study desk monitor displaying video playlist"
              referrerPolicy="no-referrer"
              draggable={false}
              className="absolute inset-0 h-full w-full object-fill select-none"
            />

            {/* Subtle rising coffee steam on the desk mug */}
            <svg
              aria-hidden="true"
              viewBox="0 0 2688 1512"
              className="pointer-events-none absolute inset-0 h-full w-full z-[5]"
            >
              <defs>
                <linearGradient id="monSteamGrad" x1="0" y1="1" x2="0" y2="0">
                  <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M1534 1278 C1524 1236 1554 1196 1542 1152"
                fill="none"
                stroke="url(#monSteamGrad)"
                strokeWidth="5"
                strokeLinecap="round"
                className="desk-steam-wisp"
              />
              <path
                d="M1566 1272 C1580 1230 1550 1190 1568 1146"
                fill="none"
                stroke="url(#monSteamGrad)"
                strokeWidth="4"
                strokeLinecap="round"
                className="desk-steam-wisp desk-steam-wisp-delay"
              />
            </svg>

            {/* Soft bottom-right corner blend over watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 bottom-0 h-[14%] w-[12%] z-[6] bg-[radial-gradient(ellipse_at_bottom_right,rgba(14,10,20,0.94)_0%,transparent_72%)]"
            />

            {/* LIVE INTERACTIVE VIDEO PLAYLIST SCREEN INSIDE THE SILVER MONITOR */}
            <div
              aria-label="Monitor video playlist screen"
              style={{
                left: "19.55%",
                top: "16.55%",
                width: "51.95%",
                height: "51.8%",
              }}
              className="absolute z-10 overflow-hidden rounded-[6px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.6),0_12px_36px_rgba(0,0,0,0.55)]"
            >
              {renderVideoPlaylistCard(true)}
            </div>
          </div>
        </div>
      ) : isDesktop === false ? (
        /* MOBILE: Clean stacked full-width Video Playlist view */
        <div className="pt-14 px-3 pb-6 min-h-[calc(100vh-3.5rem)] flex flex-col">
          <div className="flex-1 min-h-[520px]">{renderVideoPlaylistCard(false)}</div>
        </div>
      ) : (
        <div className="flex flex-1 min-h-[calc(100vh-3.5rem)] items-center justify-center bg-[#130f1e]">
          <Loader2 className="h-6 w-6 animate-spin text-white/60" />
        </div>
      )}
    </div>
  );
}
