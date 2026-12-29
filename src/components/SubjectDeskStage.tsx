import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Headphones,
  ListVideo,
  Loader2,
  Maximize2,
  MoreVertical,
  NotebookPen,
  Play,
  PlayCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { type Material } from "@/lib/atheneum";
import { useGlobalMusic } from "@/lib/musicContext";
import { NotesAppsModal } from "@/components/NotesAppsModal";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useDialogFocusTrap } from "@/hooks/useUnsavedChangesWarning";
import { parseYouTubeUrl } from "@/lib/youtube";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const DESK_IMAGE_SRC = "/assets/aistudio/Gemini_Generated_Image__9__787574bf.webp";
const ARTWORK_W = 2688;
const ARTWORK_H = 1512;
const ARTWORK_RATIO = ARTWORK_W / ARTWORK_H; // exact 16:9

export type DeskShelfFilter = "all" | "pdfs" | "playlists";
export type DeskBookSortMode = "curated" | "title" | "recent";

interface SubjectDeskStageProps {
  subjectId?: string;
  subjectName: string;
  books: Material[];
  allBooksCount: number;
  pdfCount: number;
  playlistCount: number;
  shelfFilter: DeskShelfFilter;
  onShelfFilterChange: (next: DeskShelfFilter) => void;
  bookSort: DeskBookSortMode;
  onBookSortChange: (next: DeskBookSortMode) => void;
  readOnly?: boolean;
  isDirectDocumentBook: (book: Material) => boolean;
  onAddBook?: () => void;
  onOpenBook: (book: Material) => void;
  onDeleteBook?: (id: string) => Promise<void> | void;
  onToggleWatched?: (book: Material) => Promise<void> | void;
  headerSlot?: ReactNode;
  isDragOverDropzone?: boolean;
  isUploadingDropped?: boolean;
  onFileDragOver?: (e: DragEvent<HTMLDivElement>) => void;
  onFileDragLeave?: () => void;
  onFileDrop?: (e: DragEvent<HTMLDivElement>) => void;
}

const BOOK_COVER_PALETTE = [
  "#6e3c6b",
  "#2f7d8c",
  "#3b5998",
  "#b58c3e",
  "#9c4349",
  "#4c7b5c",
  "#5b4b7a",
  "#2f626e",
];

const LAMP_DUST_MOTES = [
  { cx: 1142, cy: 495, r: 2.6, delay: "0s", dur: "6.4s" },
  { cx: 1218, cy: 525, r: 2.1, delay: "-1.6s", dur: "7.1s" },
  { cx: 1105, cy: 552, r: 2.4, delay: "-2.9s", dur: "6.8s" },
  { cx: 1185, cy: 586, r: 1.9, delay: "-0.8s", dur: "5.8s" },
  { cx: 1255, cy: 472, r: 2.2, delay: "-3.6s", dur: "7.5s" },
];

function getYouTubeThumbUrl(book: Material): string | null {
  const parsed = parseYouTubeUrl(book.url || "");
  const videoId = book.youtube_id || parsed?.videoId;
  if (videoId && /^[\w-]{6,20}$/.test(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
  return null;
}

function isMediaBook(book: Material): boolean {
  return (
    book.kind === "playlist" ||
    book.kind === "video" ||
    Boolean(book.playlist_id) ||
    Boolean(book.youtube_id)
  );
}

/**
 * Computes exact edge-to-edge cover geometry for the 16:9 artwork inside the
 * full-screen desk viewport so overlaid monitors & laptop stay pixel-locked
 * with zero distortion and clean screen framing.
 */
function useArtworkCoverRect(ref: React.RefObject<HTMLDivElement | null>) {
  const [rect, setRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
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
        top = (ch - height) * 0.42;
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
  }, [ref]);

  return rect;
}

export function SubjectDeskStage({
  subjectId,
  subjectName,
  books,
  allBooksCount,
  pdfCount,
  playlistCount,
  shelfFilter,
  onShelfFilterChange,
  bookSort,
  onBookSortChange,
  readOnly = false,
  isDirectDocumentBook,
  onAddBook,
  onOpenBook,
  onDeleteBook,
  onToggleWatched,
  headerSlot,
  isDragOverDropzone = false,
  isUploadingDropped = false,
  onFileDragOver,
  onFileDragLeave,
  onFileDrop,
}: SubjectDeskStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const laptopListRef = useRef<HTMLDivElement | null>(null);
  const laptopDialogRef = useRef<HTMLDivElement | null>(null);
  const coverRect = useArtworkCoverRect(stageRef);
  const { toggleCornerPopup, isPlaying: musicPlaying } = useGlobalMusic();

  const [query, setQuery] = useState("");
  const [hoveredBookId, setHoveredBookId] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [thumbFailedMap, setThumbFailedMap] = useState<Record<string, boolean>>({});
  const [trayCollapsed, setTrayCollapsed] = useState(true);
  const [laptopExpanded, setLaptopExpanded] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const scrollLaptopList = (deltaY: number) => {
    laptopListRef.current?.scrollBy({ top: deltaY, behavior: "smooth" });
  };

  const visibleBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return books;
    return books.filter((b) => (b.title || "").toLowerCase().includes(q));
  }, [books, query]);

  const docBooks = useMemo(
    () => visibleBooks.filter((b) => isDirectDocumentBook(b)),
    [visibleBooks, isDirectDocumentBook],
  );
  const mediaBooks = useMemo(() => visibleBooks.filter((b) => isMediaBook(b)), [visibleBooks]);

  const focusedBook = useMemo(() => {
    const targetId = hoveredBookId || selectedBookId;
    if (!targetId) return null;
    return visibleBooks.find((b) => b.id === targetId) || null;
  }, [hoveredBookId, selectedBookId, visibleBooks]);

  const activeDocPreview = useMemo(() => {
    if (focusedBook && isDirectDocumentBook(focusedBook)) return focusedBook;
    return docBooks[0] ?? null;
  }, [focusedBook, docBooks, isDirectDocumentBook]);

  const activeMediaPreview = useMemo(() => {
    if (focusedBook && isMediaBook(focusedBook)) return focusedBook;
    return mediaBooks[0] ?? null;
  }, [focusedBook, mediaBooks]);

  const isDocScreenActive = Boolean(focusedBook && isDirectDocumentBook(focusedBook));
  const isMediaScreenActive = Boolean(focusedBook && isMediaBook(focusedBook));

  useEffect(() => {
    if (selectedBookId && !books.some((b) => b.id === selectedBookId)) {
      setSelectedBookId(null);
    }
  }, [books, selectedBookId]);

  useDialogFocusTrap(laptopExpanded, laptopDialogRef, {
    onEscape: () => setLaptopExpanded(false),
  });

  const handleBookClick = (book: Material) => {
    if (selectedBookId === book.id) {
      onOpenBook(book);
      return;
    }
    setSelectedBookId(book.id);
  };

  const mediaThumb =
    activeMediaPreview && !thumbFailedMap[activeMediaPreview.id]
      ? getYouTubeThumbUrl(activeMediaPreview)
      : null;

  return (
    <div
      className="relative flex w-full flex-1 flex-col bg-[#161021]"
      onDragOver={onFileDragOver}
      onDragLeave={onFileDragLeave}
      onDrop={onFileDrop}
    >
      {/* Full-screen Drag-and-Drop highlight */}
      {(isDragOverDropzone || isUploadingDropped) && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0c0a16]/78 backdrop-blur-xs border-4 border-dashed border-[#fde047] m-3 rounded-2xl">
          <div className="flex flex-col items-center gap-3 text-center px-6">
            {isUploadingDropped ? (
              <>
                <Loader2 className="h-10 w-10 animate-spin text-[#fde047]" />
                <p className="font-mono text-sm font-bold uppercase tracking-wider text-[#fde047]">
                  Binding dropped file onto this desk…
                </p>
              </>
            ) : (
              <>
                <Upload className="h-10 w-10 text-cyan-300" />
                <p className="font-mono text-sm font-bold uppercase tracking-wider text-white">
                  Drop PDF, Word, or Slide Deck to shelve on this desk
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          FULL-SCREEN EDGE-TO-EDGE DESKTOP DESK STAGE (md+)
          Airy top bar + accurate display orientations + expandable laptop screen
         ===================================================================== */}
      <div
        ref={stageRef}
        className="hidden md:block relative w-full h-[calc(100vh-3.5rem)] min-h-[600px] overflow-hidden bg-[#161021]"
      >
        {/* Slim floating top bar giving maximum breathing room above the monitors */}
        {headerSlot && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-30 bg-[linear-gradient(180deg,rgba(10,8,18,0.82)_0%,rgba(10,8,18,0.34)_72%,transparent_100%)] px-4 pt-2 pb-5 sm:px-6">
            <div className="pointer-events-auto">{headerSlot}</div>
          </div>
        )}

        {/* Pixel-locked artwork & interactive diegetic screen container */}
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
          {/* Full-screen desk artwork (native 16:9 ratio) */}
          <img
            src={DESK_IMAGE_SRC}
            alt={`${subjectName} illustrated study desk`}
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 h-full w-full object-fill select-none"
          />

          {/* Ambient lamp glow, rising coffee steam & warm dust motes locked to 2688x1512 artwork */}
          <svg
            aria-hidden="true"
            viewBox="0 0 2688 1512"
            className="pointer-events-none absolute inset-0 h-full w-full z-[5]"
          >
            <defs>
              <radialGradient id="stageLampGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde68a" stopOpacity="0.32" />
                <stop offset="50%" stopColor="#fbbf24" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="stageSteamGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.54" />
                <stop offset="60%" stopColor="#e2e8f0" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Articulated desk lamp warm glow */}
            <ellipse
              cx="1175"
              cy="435"
              rx="250"
              ry="175"
              fill="url(#stageLampGlow)"
              className="studyroom-screen-glow"
            />
            {LAMP_DUST_MOTES.map((mote, i) => (
              <circle
                key={`dust-${i}`}
                cx={mote.cx}
                cy={mote.cy}
                r={mote.r}
                fill="#fef3c7"
                opacity="0.55"
                style={{
                  animationDelay: mote.delay,
                  animationDuration: mote.dur,
                }}
                className="desk-steam-wisp"
              />
            ))}

            {/* Rising coffee mug steam aligned to rim (x=1916, y=1005) */}
            <path
              d="M1900 1004 C1890 968 1920 934 1908 894"
              fill="none"
              stroke="url(#stageSteamGrad)"
              strokeWidth="4.8"
              strokeLinecap="round"
              className="desk-steam-wisp"
            />
            <path
              d="M1920 1002 C1932 966 1906 930 1922 888"
              fill="none"
              stroke="url(#stageSteamGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              className="desk-steam-wisp desk-steam-wisp-delay"
            />
            <path
              d="M1938 1005 C1948 972 1930 942 1942 910"
              fill="none"
              stroke="url(#stageSteamGrad)"
              strokeWidth="3"
              strokeLinecap="round"
              className="desk-steam-wisp desk-steam-wisp-delay-2"
            />
          </svg>

          {/* Subtle bottom-right vignette softening watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 h-[14%] w-[12%] z-[6] bg-[radial-gradient(ellipse_at_bottom_right,rgba(12,9,18,0.94)_0%,transparent_72%)]"
          />

          {/* -------- LEFT LAPTOP SCREEN ON STAND (tilted & sided to match bezel; scrollable mini OS shelf) -------- */}
          <div
            role="region"
            aria-label={`${subjectName} laptop book selector`}
            style={{
              left: "7.8%",
              top: "42.0%",
              width: "14.9%",
              height: "18.6%",
              transformOrigin: "center center",
              transform: `perspective(${
                coverRect ? Math.round(coverRect.width * 0.57) : 820
              }px) rotateY(22deg) rotateZ(-5deg)`,
            }}
            className="absolute z-20 overflow-hidden rounded-[6px] flex flex-col bg-[#101424]/95 ring-1 ring-cyan-300/65 hover:ring-cyan-300 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_0_24px_rgba(34,211,238,0.34)] transition-shadow text-left"
          >
            {/* Top OS Bar */}
            <div className="flex items-center justify-between gap-1 border-b border-white/12 bg-[#0b0f1d] px-1.5 py-1 shrink-0">
              <span className="truncate font-mono text-[7px] font-bold uppercase tracking-wider text-cyan-100">
                Shelf · {visibleBooks.length}
              </span>
              <div className="flex items-center gap-0.5 shrink-0">
                {!readOnly && onAddBook && (
                  <ActionTooltip label="Add book to shelf">
                    <button
                      type="button"
                      onClick={onAddBook}
                      aria-label="Add book to shelf"
                      className="inline-flex h-4 w-4 items-center justify-center rounded bg-white/10 text-cyan-200 hover:bg-white/25 cursor-pointer"
                    >
                      <Plus className="h-2.5 w-2.5" />
                    </button>
                  </ActionTooltip>
                )}
                <button
                  type="button"
                  onClick={() => setLaptopExpanded(true)}
                  title="Expand laptop view"
                  aria-label="Expand laptop book shelf"
                  className="inline-flex h-4 items-center gap-0.5 rounded bg-[#fde047] px-1 font-mono text-[6px] font-bold uppercase text-[#120e08] hover:brightness-110 cursor-pointer"
                >
                  <Maximize2 className="h-2 w-2" />
                  <span>Big</span>
                </button>
              </div>
            </div>

            {/* Compact Filter + Search Controls */}
            <div className="flex items-center gap-0.5 border-b border-white/10 bg-[#0f1426] px-1 py-0.5 shrink-0">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "pdfs", label: "PDF" },
                  { id: "playlists", label: "Vid" },
                ] as const
              ).map((item) => (
                <button
                  key={`lap-f-${item.id}`}
                  type="button"
                  onClick={() => onShelfFilterChange(item.id)}
                  className={cn(
                    "rounded px-1 py-0.5 font-mono text-[6px] font-bold uppercase cursor-pointer transition-colors shrink-0",
                    shelfFilter === item.id
                      ? "bg-cyan-400 text-[#041320]"
                      : "bg-white/6 text-white/70 hover:bg-white/15 hover:text-white",
                  )}
                >
                  {item.label}
                </button>
              ))}
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find…"
                  aria-label="Search books on laptop screen"
                  className="h-4 w-full rounded bg-black/50 px-1 text-[6.5px] text-white placeholder:text-white/60 focus:outline-none focus:ring-1 focus:ring-cyan-300"
                />
              </div>
            </div>

            {/* Real Scrollable Book List */}
            <div
              ref={laptopListRef}
              onWheel={(e) => e.stopPropagation()}
              className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain p-1 space-y-1 holo-scrollbar"
            >
              {visibleBooks.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center gap-1 py-2">
                  <BookOpen className="h-4 w-4 text-cyan-300/75" />
                  <span className="font-mono text-[7px] uppercase text-white/70">
                    {books.length === 0 ? "No Books Yet" : "No Match"}
                  </span>
                </div>
              ) : (
                visibleBooks.map((book, idx) => {
                  const isPdf = isDirectDocumentBook(book);
                  const isSelected = selectedBookId === book.id;
                  const coverColor = BOOK_COVER_PALETTE[idx % BOOK_COVER_PALETTE.length]!;
                  const ytThumb =
                    !isPdf && !thumbFailedMap[book.id] ? getYouTubeThumbUrl(book) : null;
                  return (
                    <div
                      key={`lap-${book.id}`}
                      onMouseEnter={() => setHoveredBookId(book.id)}
                      onMouseLeave={() => setHoveredBookId(null)}
                      className={cn(
                        "flex items-center gap-1 rounded-[4px] border p-0.5 transition-colors",
                        isSelected
                          ? "border-[#fde047] bg-cyan-400/20"
                          : "border-white/10 bg-white/[0.04] hover:border-cyan-300/60 hover:bg-white/[0.09]",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleBookClick(book)}
                        onDoubleClick={() => onOpenBook(book)}
                        className="flex min-w-0 flex-1 items-center gap-1 text-left cursor-pointer"
                      >
                        <div
                          style={{ backgroundColor: coverColor }}
                          className="relative h-5 w-4 shrink-0 overflow-hidden rounded-[2px] border border-black/60"
                        >
                          {ytThumb && (
                            <img
                              src={ytThumb}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1 leading-none">
                          <p className="truncate text-[6.8px] font-bold text-white">{book.title}</p>
                          <span
                            className={cn(
                              "font-mono text-[5.5px] uppercase font-semibold",
                              isPdf ? "text-rose-300" : "text-cyan-300",
                            )}
                          >
                            {isPdf ? "PDF" : book.kind === "playlist" ? "List" : "Video"}
                          </span>
                        </div>
                      </button>
                      <ActionTooltip label={`Open ${book.title}`}>
                        <button
                          type="button"
                          onClick={() => onOpenBook(book)}
                          aria-label={`Open ${book.title}`}
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded bg-white/10 text-cyan-200 hover:bg-[#fde047] hover:text-[#120e08] cursor-pointer"
                        >
                          <ArrowRight className="h-2.5 w-2.5" />
                        </button>
                      </ActionTooltip>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Scroll & Quick Control Strip */}
            <div className="flex items-center justify-between gap-1 border-t border-white/10 bg-[#0b0f1d] px-1 py-0.5 shrink-0">
              <div className="flex items-center gap-0.5">
                <ActionTooltip label="Scroll laptop shelf up">
                  <button
                    type="button"
                    onClick={() => scrollLaptopList(-68)}
                    aria-label="Scroll laptop shelf up"
                    className="flex h-4 w-4 items-center justify-center rounded bg-white/10 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ChevronUp className="h-2.5 w-2.5" />
                  </button>
                </ActionTooltip>
                <ActionTooltip label="Scroll laptop shelf down">
                  <button
                    type="button"
                    onClick={() => scrollLaptopList(68)}
                    aria-label="Scroll laptop shelf down"
                    className="flex h-4 w-4 items-center justify-center rounded bg-white/10 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ChevronDown className="h-2.5 w-2.5" />
                  </button>
                </ActionTooltip>
              </div>
              {focusedBook ? (
                <button
                  type="button"
                  onClick={() => onOpenBook(focusedBook)}
                  className="truncate rounded bg-cyan-400/20 px-1 py-0.5 font-mono text-[5.8px] font-bold text-cyan-200 hover:bg-cyan-400 hover:text-[#041320] cursor-pointer max-w-[65%]"
                >
                  Open →
                </button>
              ) : (
                <span className="font-mono text-[5.8px] uppercase text-white/75 truncate">
                  Scroll · Tap
                </span>
              )}
            </div>
          </div>

          {/* -------- CENTER MONITOR SCREEN (PDF Reader — straight-on under lamp) -------- */}
          <div
            aria-label="Center monitor PDF preview"
            style={{
              left: "38.55%",
              top: "37.6%",
              width: "22.4%",
              height: "23.1%",
            }}
            className={cn(
              "absolute z-10 overflow-hidden rounded-[5px] flex flex-col transition-all duration-200",
              isDocScreenActive
                ? "ring-2 ring-cyan-300 shadow-[0_0_28px_rgba(34,211,238,0.88)]"
                : "ring-1 ring-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.45)]",
            )}
          >
            <div className="relative flex h-full w-full flex-col bg-[#1b2030]">
              <div className="flex items-center justify-between gap-1 bg-[#121622] px-2.5 py-1 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#22d3ee]" aria-hidden="true" />
                  <span className="truncate font-mono text-[8.5px] font-semibold uppercase tracking-wider text-cyan-200">
                    PDF Reader
                  </span>
                </div>
                <span className="font-mono text-[8px] text-white/60 tabular-nums shrink-0">
                  {docBooks.length} {docBooks.length === 1 ? "doc" : "docs"}
                </span>
              </div>

              {activeDocPreview ? (
                <button
                  type="button"
                  onClick={() => onOpenBook(activeDocPreview)}
                  className="group relative flex flex-1 p-2 text-left cursor-pointer overflow-hidden"
                >
                  {/* Crisp open two-page paper preview matching the illustrated PDF monitor */}
                  <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-[4px] border border-[#1a1612] bg-[#faf5ea] p-2 text-[#171412] shadow-md overflow-hidden transition-transform duration-200 group-hover:scale-[1.015]">
                    <div className="flex flex-col justify-between border-r border-black/10 pr-1.5 min-w-0">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#dc2626] px-1 py-0.5 text-[7px] font-bold uppercase tracking-wider text-white">
                          <FileText className="h-2 w-2" />
                          PDF
                        </span>
                        <p className="comic-keep-clean font-serif text-[10px] lg:text-[11px] font-bold leading-snug text-[#14110f] line-clamp-3">
                          {activeDocPreview.title}
                        </p>
                      </div>
                      <span className="font-mono text-[7.5px] text-[#524a3e]">
                        {1 + (activeDocPreview.chapters?.length ?? 0)} ch.
                      </span>
                    </div>

                    <div className="flex flex-col justify-between pl-0.5 min-w-0">
                      <div className="space-y-1.5 pt-1" aria-hidden="true">
                        <div className="h-1.5 w-full rounded-full bg-[#e8d58c]/90" />
                        <div className="h-1.5 w-11/12 rounded-full bg-[#d6d3d1]" />
                        <div className="h-1.5 w-4/5 rounded-full bg-[#f5b4cf]/75" />
                        <div className="h-1.5 w-full rounded-full bg-[#d6d3d1]" />
                        <div className="h-1.5 w-3/4 rounded-full bg-[#b5e8f7]/80" />
                      </div>
                      <span className="text-right font-mono text-[8px] font-bold text-[#0f172a] group-hover:text-[#0284c7]">
                        Read →
                      </span>
                    </div>
                  </div>
                </button>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center p-2 text-center">
                  <FileText className="h-6 w-6 text-cyan-300/70 mb-1" />
                  <p className="text-[10.5px] font-bold text-white/90">No PDFs Yet</p>
                  {!readOnly && onAddBook && (
                    <button
                      type="button"
                      onClick={onAddBook}
                      className="mt-1.5 rounded-[4px] bg-[#fde047] px-2.5 py-0.5 text-[8.5px] font-bold text-[#120e08] border border-[#120e08] cursor-pointer"
                    >
                      + Add PDF
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* -------- RIGHT MONITOR (Video Playlist Preview — angled to bezel) -------- */}
          <div
            aria-label="Right monitor video playlist preview"
            style={{
              left: "64.25%",
              top: "36.1%",
              width: "26.25%",
              height: "26.6%",
              transform: "perspective(1400px) rotateY(-5deg) rotateZ(1.4deg)",
            }}
            className={cn(
              "absolute z-10 overflow-hidden rounded-[6px] flex flex-col transition-all duration-200 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.6),0_12px_32px_rgba(0,0,0,0.55)]",
              isMediaScreenActive
                ? "ring-2 ring-pink-400 shadow-[0_0_28px_rgba(236,72,153,0.88)]"
                : "ring-1 ring-white/20",
            )}
          >
            <div className="relative flex h-full w-full flex-col bg-[#141928] text-white">
              <div className="flex items-center justify-between gap-1.5 bg-[#0d1120] px-2.5 py-1 border-b border-white/10 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="flex h-3 w-4.5 items-center justify-center rounded-[2px] bg-[#ef4444] text-white shrink-0">
                    <Play className="h-2 w-2 fill-current ml-px" />
                  </span>
                  <span className="truncate font-mono text-[8.5px] font-semibold uppercase tracking-wider text-white/95">
                    {subjectName} · Playlists
                  </span>
                </div>
                <span className="font-mono text-[8px] text-white/60 tabular-nums shrink-0">
                  {mediaBooks.length}
                </span>
              </div>

              {activeMediaPreview ? (
                <div className="flex flex-1 min-h-0 flex-col gap-1.5 p-2 overflow-hidden bg-[#131826]">
                  {/* Featured video card */}
                  <button
                    type="button"
                    onClick={() => onOpenBook(activeMediaPreview)}
                    className="group relative flex-1 min-h-0 w-full overflow-hidden rounded-[5px] border border-white/12 bg-black text-left cursor-pointer"
                  >
                    {mediaThumb ? (
                      <img
                        src={mediaThumb}
                        alt={activeMediaPreview.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setThumbFailedMap((prev) => ({
                            ...prev,
                            [activeMediaPreview.id]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-[linear-gradient(135deg,#1e1b4b_0%,#3b0764_55%,#831843_100%)]" />
                    )}
                    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.78)_100%)]" />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500/90 text-white shadow-lg transition-transform group-hover:scale-110">
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      </span>
                    </span>
                    <div className="absolute inset-x-0 bottom-0 px-2 pb-1.5 pt-2 flex items-center justify-between gap-1.5">
                      <p className="comic-keep-clean truncate text-[9.5px] font-bold text-white">
                        {activeMediaPreview.title}
                      </p>
                      <span className="shrink-0 rounded bg-white/18 px-1.5 py-0.5 font-mono text-[7px] font-bold uppercase text-white backdrop-blur-xs">
                        Play
                      </span>
                    </div>
                  </button>

                  {/* Compact horizontal queue strip */}
                  {mediaBooks.length > 1 && (
                    <div className="grid grid-cols-3 gap-1 shrink-0 h-[32%]">
                      {mediaBooks.slice(0, 3).map((item, idx) => {
                        const t = !thumbFailedMap[item.id] ? getYouTubeThumbUrl(item) : null;
                        const isActive = item.id === activeMediaPreview.id;
                        return (
                          <button
                            key={`rm-${item.id}-${idx}`}
                            type="button"
                            onMouseEnter={() => setHoveredBookId(item.id)}
                            onMouseLeave={() => setHoveredBookId(null)}
                            onClick={() => onOpenBook(item)}
                            className={cn(
                              "relative h-full overflow-hidden rounded-[4px] border text-left cursor-pointer",
                              isActive
                                ? "border-pink-400 ring-1 ring-pink-400/60"
                                : "border-white/15 hover:border-cyan-300",
                            )}
                          >
                            {t ? (
                              <img
                                src={t}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover opacity-80"
                              />
                            ) : (
                              <div className="h-full w-full bg-[#1e293b]" />
                            )}
                            <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_10%,rgba(8,10,18,0.92)_100%)] p-1 flex items-end">
                              <span className="comic-keep-clean line-clamp-1 text-[7px] font-semibold text-white">
                                {item.title}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-center justify-center p-3 text-center text-white/90 bg-[#131826]">
                  <ListVideo className="h-7 w-7 text-rose-400/85 mb-1.5" />
                  <p className="text-[11px] font-bold">No Videos Yet</p>
                  <p className="text-[9px] text-slate-300 mt-0.5 max-w-[180px]">
                    Add a YouTube lecture or playlist to preview it here.
                  </p>
                  {!readOnly && onAddBook && (
                    <button
                      type="button"
                      onClick={onAddBook}
                      className="mt-2 rounded-md bg-rose-500 px-2.5 py-1 text-[9px] font-bold text-white hover:bg-rose-400 cursor-pointer"
                    >
                      + Add Playlist
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* -------- HEADPHONES HOTSPOT -> KAMIMO PLAYER CORNER POPUP -------- */}
          <button
            type="button"
            onClick={toggleCornerPopup}
            aria-label="Open KAMIMO Player from desk headphones"
            style={{ left: "39.8%", top: "70.2%", width: "10.0%", height: "11.2%" }}
            className={cn(
              "group absolute z-20 rounded-full border-2 transition-all duration-200 cursor-pointer flex items-start justify-center pt-0.5 focus-visible:outline-none",
              musicPlaying
                ? "border-[#fa243c]/85 bg-[#fa243c]/14 shadow-[0_0_30px_rgba(250,36,60,0.52)]"
                : "border-transparent hover:border-[#fa243c]/80 hover:bg-[#fa243c]/10 hover:shadow-[0_0_28px_rgba(250,36,60,0.42)]",
            )}
          >
            <span className="inline-flex items-center gap-1 rounded-full border border-[#fa243c]/65 bg-[rgba(24,18,22,0.92)] px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur-xs opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:scale-105 transition-all whitespace-nowrap">
              <Headphones className="h-2.5 w-2.5 text-[#fa243c]" />
              <span>{musicPlaying ? "Playing" : "KAMIMO Player"}</span>
            </span>
          </button>

          {/* -------- OPEN NOTEBOOK / NOTEPAD HOTSPOT -> NOTES & NOTION APPS -------- */}
          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            aria-label="Open Notepad, Notion, Google Keep, and Notes Apps from desk notebook"
            style={{ left: "49.5%", top: "71.8%", width: "11.5%", height: "9.2%" }}
            className="group absolute z-20 rounded-[12px] border-2 border-transparent hover:border-amber-300/80 hover:bg-amber-400/12 hover:shadow-[0_0_24px_rgba(251,191,36,0.4)] focus-visible:border-amber-300 focus-visible:outline-none transition-all duration-200 cursor-pointer flex items-start justify-center pt-0.5"
          >
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/65 bg-[rgba(18,14,10,0.9)] px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider text-amber-200 shadow-lg backdrop-blur-xs opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-hover:scale-105 transition-all whitespace-nowrap">
              <NotebookPen className="h-2.5 w-2.5 text-[#fde047]" />
              <span>Notes</span>
            </span>
          </button>
        </div>

        {/* Ultra-compact bottom floating pill bar when collapsed (gives huge open desk space!) */}
        {trayCollapsed ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex justify-center px-4">
            <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[rgba(12,10,22,0.88)] px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-md">
              <button
                type="button"
                onClick={() => setTrayCollapsed(false)}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white/10 px-3 font-mono text-[10px] font-bold uppercase text-cyan-200 hover:bg-white/20 cursor-pointer"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Books ({allBooksCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setLaptopExpanded(true)}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#fde047] px-3 font-mono text-[10px] font-bold uppercase text-[#120e08] hover:brightness-105 cursor-pointer"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Laptop</span>
              </button>

              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-white/8 px-2.5 font-mono text-[10px] font-bold uppercase text-amber-200 hover:bg-amber-400/20 cursor-pointer"
              >
                <NotebookPen className="h-3 w-3 text-[#fde047]" />
                <span>Notes</span>
              </button>

              <button
                type="button"
                onClick={toggleCornerPopup}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full px-2.5 font-mono text-[10px] font-bold uppercase cursor-pointer transition-colors",
                  musicPlaying
                    ? "bg-[#fa243c]/25 text-white border border-[#fa243c]/60"
                    : "bg-white/8 text-rose-200 hover:bg-[#fa243c]/20",
                )}
              >
                <Headphones className="h-3 w-3 text-[#fa243c]" />
                <span>{musicPlaying ? "Playing" : "Player"}</span>
              </button>
            </div>
          </div>
        ) : (
          /* Expanded docked book tray */
          <section
            aria-label="Shelf books tray"
            className="absolute inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[linear-gradient(180deg,rgba(12,10,22,0.88)_0%,rgba(10,8,18,0.96)_100%)] backdrop-blur-md px-4 py-2.5 sm:px-6 shadow-[0_-14px_38px_-12px_rgba(0,0,0,0.85)]"
          >
            <div className="mx-auto max-w-[1600px] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTrayCollapsed(true)}
                    className="inline-flex h-7 items-center gap-1 rounded-[5px] border border-white/15 bg-white/8 px-2 font-mono text-[10px] font-bold uppercase text-cyan-200 hover:bg-white/15 cursor-pointer"
                    aria-expanded="true"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Hide Tray</span>
                  </button>

                  <span
                    className="hidden sm:block h-4 w-px bg-white/15 mx-0.5"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={() => onShelfFilterChange("all")}
                    className={cn(
                      "px-2.5 py-1 text-[10px] rounded-[4px] transition-all cursor-pointer",
                      shelfFilter === "all"
                        ? "comic-caption-box-subtle text-[#120e08]"
                        : "font-mono font-bold uppercase text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    All ({allBooksCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => onShelfFilterChange("pdfs")}
                    className={cn(
                      "px-2.5 py-1 text-[10px] rounded-[4px] transition-all cursor-pointer",
                      shelfFilter === "pdfs"
                        ? "comic-caption-box-subtle text-[#120e08]"
                        : "font-mono font-bold uppercase text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    PDFs ({pdfCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => onShelfFilterChange("playlists")}
                    className={cn(
                      "px-2.5 py-1 text-[10px] rounded-[4px] transition-all cursor-pointer",
                      shelfFilter === "playlists"
                        ? "comic-caption-box-subtle text-[#120e08]"
                        : "font-mono font-bold uppercase text-white/75 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    Videos ({playlistCount})
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <div className="relative flex-1 sm:flex-initial sm:w-48">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-white/50" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Find book..."
                      aria-label="Filter books on this shelf"
                      className="comic-input-clean h-7 w-full rounded-[5px] border border-white/15 bg-[#0e1120] pl-7 pr-2 text-xs text-white placeholder:text-white/40 focus:border-cyan-300/70 focus:outline-none"
                    />
                  </div>

                  {allBooksCount > 1 && (
                    <Select
                      value={bookSort}
                      onValueChange={(v) => onBookSortChange(v as DeskBookSortMode)}
                    >
                      <SelectTrigger className="h-7 w-[118px] text-[10px] bg-[#0e1120] border-white/15 text-white">
                        <ArrowUpDown className="h-3 w-3 mr-1 text-white/60 shrink-0" />
                        <SelectValue placeholder="Sort" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="curated">Shelf Order</SelectItem>
                        <SelectItem value="title">Title (A–Z)</SelectItem>
                        <SelectItem value="recent">Recent</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              {visibleBooks.length === 0 ? (
                <div className="py-3 text-center flex items-center justify-center gap-3">
                  <BookOpen className="h-4 w-4 text-amber-200/75" />
                  <p className="comic-caption-text text-xs text-white">
                    {books.length === 0
                      ? "This shelf has no books yet"
                      : "No books match your filter"}
                  </p>
                  {!readOnly && onAddBook && books.length === 0 && (
                    <button
                      type="button"
                      onClick={onAddBook}
                      className="comic-caption-box px-3 py-1 text-[10px] gap-1 inline-flex items-center cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add First Book</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 holo-scrollbar">
                  {visibleBooks.map((book, idx) => {
                    const isPdf = isDirectDocumentBook(book);
                    const isPlaylist = book.kind === "playlist" || Boolean(book.playlist_id);
                    const isSelected = selectedBookId === book.id;
                    const coverColor = BOOK_COVER_PALETTE[idx % BOOK_COVER_PALETTE.length]!;
                    const ytThumb =
                      !isPdf && !thumbFailedMap[book.id] ? getYouTubeThumbUrl(book) : null;

                    return (
                      <div
                        key={`tray-${book.id}`}
                        onMouseEnter={() => setHoveredBookId(book.id)}
                        onMouseLeave={() => setHoveredBookId(null)}
                        className="relative group shrink-0 w-[142px]"
                      >
                        <button
                          type="button"
                          onClick={() => handleBookClick(book)}
                          onDoubleClick={() => onOpenBook(book)}
                          style={{ backgroundColor: coverColor }}
                          className={cn(
                            "desk-book-tile relative flex h-[84px] w-full flex-col justify-between overflow-hidden rounded-[6px] border-2 p-2 text-left transition-all duration-150 cursor-pointer",
                            isSelected
                              ? "border-[#fde047] -translate-y-0.5 shadow-[0_0_0_2px_#22d3ee,0_10px_20px_-6px_rgba(34,211,238,0.65)]"
                              : "border-[#120e08] hover:-translate-y-0.5 hover:border-cyan-300",
                          )}
                        >
                          {ytThumb && (
                            <>
                              <img
                                src={ytThumb}
                                alt=""
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setThumbFailedMap((prev) => ({ ...prev, [book.id]: true }))
                                }
                                className="absolute inset-0 h-full w-full object-cover opacity-55"
                              />
                              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(12,10,18,0.3)_0%,rgba(12,10,18,0.9)_100%)]" />
                            </>
                          )}
                          <div className="relative z-10 flex items-center justify-between gap-1">
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-[2px] px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-white",
                                isPdf ? "bg-[#dc2626]" : "bg-[#0891b2]",
                              )}
                            >
                              {isPdf ? (
                                <FileText className="h-2 w-2" />
                              ) : isPlaylist ? (
                                <ListVideo className="h-2 w-2" />
                              ) : (
                                <PlayCircle className="h-2 w-2" />
                              )}
                              {isPdf ? "PDF" : isPlaylist ? "LIST" : "VID"}
                            </span>
                            {book.watched && (
                              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#fde047] text-[#120e08] border border-[#120e08]">
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          <div className="relative z-10 mt-auto">
                            <p className="comic-keep-clean line-clamp-2 text-[10.5px] font-bold leading-tight text-[#fdf8ef] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                              {book.title}
                            </p>
                          </div>
                        </button>

                        {!readOnly && (
                          <div className="absolute top-1.5 right-1.5 z-20 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label={`Options for ${book.title}`}
                                  className="flex h-6 w-6 items-center justify-center rounded-[4px] border border-[#120e08] bg-[#161a2c]/90 text-white hover:bg-[#fde047] hover:text-[#120e08] cursor-pointer"
                                >
                                  <MoreVertical className="h-3 w-3" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-40">
                                <DropdownMenuItem onClick={() => onOpenBook(book)}>
                                  <BookOpen className="mr-2 h-3.5 w-3.5" />
                                  <span>Open</span>
                                </DropdownMenuItem>
                                {onToggleWatched && (
                                  <DropdownMenuItem onClick={() => void onToggleWatched(book)}>
                                    <Check className="mr-2 h-3.5 w-3.5" />
                                    <span>{book.watched ? "Mark unread" : "Mark read"}</span>
                                  </DropdownMenuItem>
                                )}
                                {onDeleteBook && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => setDeleteTarget(book)}
                                      className="text-destructive focus:text-destructive"
                                    >
                                      <Trash2 className="mr-2 h-3.5 w-3.5" />
                                      <span>Remove</span>
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!readOnly && onAddBook && (
                    <button
                      type="button"
                      onClick={onAddBook}
                      className="flex h-[84px] w-[104px] shrink-0 flex-col items-center justify-center gap-1 rounded-[6px] border-2 border-dashed border-white/25 bg-white/5 text-white/75 transition-colors hover:border-[#fde047] hover:bg-[#fde047]/12 hover:text-[#fde047] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      <span className="comic-caption-text text-[9px]">Add Book</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* =====================================================================
          EXPANDED BIG LAPTOP SCREEN MODAL (opens when tapping the desk laptop!)
         ===================================================================== */}
      {laptopExpanded && (
        <div
          ref={laptopDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${subjectName} expanded laptop library`}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#06050d]/82 backdrop-blur-md p-1.5 sm:p-6 animate-lossless-reveal"
          onClick={() => setLaptopExpanded(false)}
        >
          <div
            className="flex w-full max-w-5xl max-h-[94vh] sm:max-h-[88vh] flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Realistic sleek laptop screen bezel */}
            <div className="flex flex-col flex-1 min-h-0 rounded-t-[20px] rounded-b-[6px] border-[6px] sm:border-[10px] border-[#1c202c] bg-[#0f1322] shadow-[0_32px_90px_rgba(0,0,0,0.92),0_0_0_1px_rgba(255,255,255,0.14)] overflow-hidden">
              {/* Webcam bezel notch */}
              <div className="flex items-center justify-center bg-[#1c202c] pb-1.5 -mt-0.5 shrink-0">
                <span className="h-2 w-2 rounded-full bg-[#38bdf8]/45 ring-1 ring-white/15" />
              </div>

              {/* Inner Laptop OS Top Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/12 bg-[#14182b] px-4 py-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ActionTooltip label="Close expanded laptop (Esc)">
                      <button
                        type="button"
                        onClick={() => setLaptopExpanded(false)}
                        aria-label="Close expanded laptop"
                        className="h-3 w-3 rounded-full bg-[#ff5f56] hover:brightness-110 cursor-pointer"
                      />
                    </ActionTooltip>
                    <span className="h-3 w-3 rounded-full bg-[#ffbd2e]" aria-hidden="true" />
                    <span className="h-3 w-3 rounded-full bg-[#27c93f]" aria-hidden="true" />
                  </div>
                  <div className="h-4 w-px bg-white/15 mx-1" aria-hidden="true" />
                  <h2 className="font-serif text-base sm:text-lg font-bold text-white truncate">
                    {subjectName}
                  </h2>
                  <span className="hidden sm:inline font-mono text-[11px] text-cyan-300/85 tabular-nums">
                    ({visibleBooks.length})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!readOnly && onAddBook && (
                    <button
                      type="button"
                      onClick={onAddBook}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#fde047] px-3 text-xs font-bold text-[#120e08] hover:brightness-105 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Book</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setLaptopExpanded(false)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 text-xs font-medium text-white hover:bg-white/18 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Close</span>
                  </button>
                </div>
              </div>

              {/* Filters & Search Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 bg-[#111526] px-4 py-2.5 shrink-0">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { key: "all", label: `All (${allBooksCount})` },
                      { key: "pdfs", label: `PDFs (${pdfCount})` },
                      { key: "playlists", label: `Videos (${playlistCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => onShelfFilterChange(tab.key)}
                      className={cn(
                        "px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer",
                        shelfFilter === tab.key
                          ? "bg-cyan-400 text-[#051422]"
                          : "bg-white/5 text-white/75 hover:bg-white/12 hover:text-white",
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/65" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search books, PDFs, videos…"
                      className="h-8 w-full rounded-md border border-white/15 bg-[#0a0e1a] pl-8 pr-3 text-xs text-white placeholder:text-white/55 focus:border-cyan-300 focus:outline-none"
                    />
                  </div>
                  {allBooksCount > 1 && (
                    <Select
                      value={bookSort}
                      onValueChange={(v) => onBookSortChange(v as DeskBookSortMode)}
                    >
                      <SelectTrigger className="h-8 w-[124px] text-xs bg-[#0a0e1a] border-white/15 text-white">
                        <ArrowUpDown className="h-3 w-3 mr-1 text-white/60 shrink-0" />
                        <SelectValue placeholder="Sort" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="curated">Shelf Order</SelectItem>
                        <SelectItem value="title">Title (A–Z)</SelectItem>
                        <SelectItem value="recent">Recent</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>
              </div>

              {/* Spacious Books Grid */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 holo-scrollbar">
                {visibleBooks.length === 0 ? (
                  <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
                    <BookOpen className="h-10 w-10 text-cyan-300/60" />
                    <p className="text-sm font-semibold text-white">
                      {books.length === 0
                        ? "This shelf has no books yet"
                        : "No books match your search"}
                    </p>
                    {!readOnly && onAddBook && books.length === 0 && (
                      <button
                        type="button"
                        onClick={onAddBook}
                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-[#fde047] px-4 py-2 text-xs font-bold text-[#120e08] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Add First Book</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">
                    {visibleBooks.map((book, idx) => {
                      const isPdf = isDirectDocumentBook(book);
                      const isPlaylist = book.kind === "playlist" || Boolean(book.playlist_id);
                      const coverColor = BOOK_COVER_PALETTE[idx % BOOK_COVER_PALETTE.length]!;
                      const ytThumb =
                        !isPdf && !thumbFailedMap[book.id] ? getYouTubeThumbUrl(book) : null;

                      return (
                        <div key={`big-${book.id}`} className="relative group">
                          <button
                            type="button"
                            onClick={() => {
                              setLaptopExpanded(false);
                              onOpenBook(book);
                            }}
                            style={{ backgroundColor: coverColor }}
                            className="relative flex aspect-[3/4] w-full flex-col justify-between overflow-hidden rounded-xl border-2 border-black/60 p-3 text-left shadow-lg transition-all duration-150 hover:-translate-y-1 hover:border-[#fde047] hover:shadow-[0_14px_30px_-8px_rgba(34,211,238,0.55)] cursor-pointer"
                          >
                            {ytThumb && (
                              <>
                                <img
                                  src={ytThumb}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setThumbFailedMap((prev) => ({ ...prev, [book.id]: true }))
                                  }
                                  className="absolute inset-0 h-full w-full object-cover opacity-65 transition-transform duration-300 group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,10,20,0.28)_0%,rgba(8,10,20,0.92)_100%)]" />
                              </>
                            )}
                            <div className="relative z-10 flex items-center justify-between gap-1">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white",
                                  isPdf ? "bg-[#dc2626]" : "bg-[#0891b2]",
                                )}
                              >
                                {isPdf ? (
                                  <FileText className="h-2.5 w-2.5" />
                                ) : isPlaylist ? (
                                  <ListVideo className="h-2.5 w-2.5" />
                                ) : (
                                  <PlayCircle className="h-2.5 w-2.5" />
                                )}
                                {isPdf ? "PDF" : isPlaylist ? "Playlist" : "Video"}
                              </span>
                              {book.watched && (
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#fde047] text-[#120e08] border border-black/60">
                                  <Check className="h-3 w-3 stroke-[3]" />
                                </span>
                              )}
                            </div>

                            <div className="relative z-10 space-y-1">
                              <p className="comic-keep-clean line-clamp-3 text-xs sm:text-sm font-bold leading-snug text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                                {book.title}
                              </p>
                              <span className="font-mono text-[9.5px] text-white/75 block">
                                {1 + (book.chapters?.length ?? 0)} ch. · Open →
                              </span>
                            </div>
                          </button>

                          {!readOnly && (
                            <div className="absolute top-2 right-2 z-20 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    onClick={(e) => e.stopPropagation()}
                                    aria-label={`Options for ${book.title}`}
                                    className="flex h-7 w-7 items-center justify-center rounded-md border border-black/60 bg-[#0e1222]/90 text-white hover:bg-[#fde047] hover:text-[#120e08] cursor-pointer"
                                  >
                                    <MoreVertical className="h-3.5 w-3.5" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-40">
                                  <DropdownMenuItem
                                    onClick={() => {
                                      setLaptopExpanded(false);
                                      onOpenBook(book);
                                    }}
                                  >
                                    <BookOpen className="mr-2 h-3.5 w-3.5" />
                                    <span>Open</span>
                                  </DropdownMenuItem>
                                  {onToggleWatched && (
                                    <DropdownMenuItem onClick={() => void onToggleWatched(book)}>
                                      <Check className="mr-2 h-3.5 w-3.5" />
                                      <span>{book.watched ? "Mark unread" : "Mark read"}</span>
                                    </DropdownMenuItem>
                                  )}
                                  {onDeleteBook && (
                                    <>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        onClick={() => setDeleteTarget(book)}
                                        className="text-destructive focus:text-destructive"
                                      >
                                        <Trash2 className="mr-2 h-3.5 w-3.5" />
                                        <span>Remove</span>
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Metallic Laptop Base Lip */}
            <div
              aria-hidden="true"
              className="mx-auto h-3.5 w-[104%] -ml-[2%] rounded-b-[14px] bg-[linear-gradient(180deg,#cbd5e1_0%,#64748b_65%,#334155_100%)] shadow-[0_14px_30px_rgba(0,0,0,0.85)] flex items-start justify-center"
            >
              <span className="h-1.5 w-24 rounded-b-md bg-[#475569]/80" />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MOBILE FULL-WIDTH COMPACT VIEW (< md)
         ===================================================================== */}
      <div className="md:hidden relative min-h-[calc(100vh-3.5rem)] w-full flex flex-col">
        <img
          src={DESK_IMAGE_SRC}
          alt=""
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 top-14 h-full w-full object-cover opacity-35"
        />
        <div className="relative z-10 flex flex-1 flex-col gap-4 p-4">
          {headerSlot}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => activeDocPreview && onOpenBook(activeDocPreview)}
              disabled={!activeDocPreview}
              title={!activeDocPreview ? "Add a PDF book to open it from here" : undefined}
              className="rounded-[10px] border-2 border-cyan-400/55 bg-[rgba(14,18,32,0.88)] p-3 text-left flex items-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#dc2626] text-white">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-mono text-[9px] uppercase tracking-wider text-cyan-300 block">
                  Center Monitor · PDF
                </span>
                <p className="comic-keep-clean truncate text-xs font-bold text-white">
                  {activeDocPreview?.title || "No PDFs added yet"}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => activeMediaPreview && onOpenBook(activeMediaPreview)}
              disabled={!activeMediaPreview}
              title={
                !activeMediaPreview ? "Add a video or playlist to open it from here" : undefined
              }
              className="rounded-[10px] border-2 border-pink-400/55 bg-[rgba(14,18,32,0.88)] p-3 text-left flex items-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cyan-400/20 border border-cyan-300/60 text-cyan-200">
                <Play className="h-5 w-5 fill-current ml-0.5" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="font-mono text-[9px] uppercase tracking-wider text-pink-300 block">
                  Right Monitor · Video Playlist
                </span>
                <p className="comic-keep-clean truncate text-xs font-bold text-white">
                  {activeMediaPreview?.title || "No videos added yet"}
                </p>
              </div>
            </button>
          </div>

          {/* Mobile quick desk shortcuts: Notepad (Notes & Notion Apps) & Headphones (YouTube Music) */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setNotesOpen(true)}
              className="rounded-[10px] border border-amber-300/50 bg-[rgba(22,18,12,0.9)] p-2.5 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <NotebookPen className="h-4 w-4 text-[#fde047] shrink-0" />
              <div className="min-w-0">
                <span className="font-mono text-[9px] uppercase tracking-wider text-amber-200 block">
                  Notepad
                </span>
                <span className="text-xs font-bold text-white block truncate">
                  Notes &amp; Notion
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={toggleCornerPopup}
              className="rounded-[10px] border border-[#fa243c]/50 bg-[rgba(24,16,20,0.9)] p-2.5 text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Headphones className="h-4 w-4 text-[#fa243c] shrink-0" />
              <div className="min-w-0">
                <span className="font-mono text-[9px] uppercase tracking-wider text-rose-200 block">
                  Headphones
                </span>
                <span className="text-xs font-bold text-white block truncate">
                  {musicPlaying ? "Playing…" : "KAMIMO Player"}
                </span>
              </div>
            </button>
          </div>

          <section className="rounded-[12px] border border-white/15 bg-[rgba(12,10,22,0.9)] backdrop-blur-md p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/65" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find book..."
                  aria-label="Filter books on this shelf"
                  className="comic-input-clean h-8 w-full rounded-[6px] border border-white/15 bg-[#0e1120] pl-8 pr-2 text-xs text-white placeholder:text-white/55"
                />
              </div>
              {!readOnly && onAddBook && (
                <ActionTooltip label="Add book to shelf">
                  <button
                    type="button"
                    onClick={onAddBook}
                    aria-label="Add book"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/15 bg-white/8 text-white shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              )}
              <button
                type="button"
                onClick={() => setLaptopExpanded(true)}
                className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[#fde047] px-2.5 font-mono text-[10px] font-bold uppercase text-[#120e08] shrink-0 cursor-pointer"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Expand</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: "all", label: `All (${allBooksCount})` },
                    { key: "pdfs", label: `PDFs (${pdfCount})` },
                    { key: "playlists", label: `Videos (${playlistCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={`mob-f-${tab.key}`}
                    type="button"
                    onClick={() => onShelfFilterChange(tab.key)}
                    className={cn(
                      "rounded-md px-2 py-1 text-[10.5px] font-semibold cursor-pointer",
                      shelfFilter === tab.key
                        ? "bg-cyan-400 text-[#041320]"
                        : "bg-white/8 text-white/75",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {allBooksCount > 1 && (
                <Select
                  value={bookSort}
                  onValueChange={(v) => onBookSortChange(v as DeskBookSortMode)}
                >
                  <SelectTrigger className="h-7 w-[98px] text-[10px] bg-[#0e1120] border-white/15 text-white">
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="curated">Order</SelectItem>
                    <SelectItem value="title">A–Z</SelectItem>
                    <SelectItem value="recent">Recent</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>

            {visibleBooks.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/75">
                {books.length === 0 ? "This shelf has no books yet" : "No books match your filter"}
              </p>
            ) : (
              <div className="max-h-[380px] overflow-y-auto overscroll-contain pr-1 holo-scrollbar grid grid-cols-2 gap-2.5">
                {visibleBooks.map((book, idx) => {
                  const isPdf = isDirectDocumentBook(book);
                  const coverColor = BOOK_COVER_PALETTE[idx % BOOK_COVER_PALETTE.length]!;
                  return (
                    <button
                      key={`mob-${book.id}`}
                      type="button"
                      onClick={() => onOpenBook(book)}
                      style={{ backgroundColor: coverColor }}
                      className="flex h-[96px] flex-col justify-between rounded-[8px] border-2 border-[#120e08] p-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "w-fit rounded-[2px] px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-white",
                          isPdf ? "bg-[#dc2626]" : "bg-[#0891b2]",
                        )}
                      >
                        {isPdf ? "PDF" : "VIDEO"}
                      </span>
                      <span className="comic-keep-clean line-clamp-2 text-xs font-bold text-white">
                        {book.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{deleteTarget?.title}” from this shelf?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this book and any chapters tucked inside it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!deleteTarget || !onDeleteBook) return;
                const title = deleteTarget.title;
                try {
                  await onDeleteBook(deleteTarget.id);
                  toast.success(`Removed “${title}”`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Could not remove book");
                } finally {
                  setDeleteTarget(null);
                }
              }}
            >
              Remove book
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <NotesAppsModal
        open={notesOpen}
        onOpenChange={setNotesOpen}
        subjectId={subjectId}
        subjectName={subjectName}
      />
    </div>
  );
}
