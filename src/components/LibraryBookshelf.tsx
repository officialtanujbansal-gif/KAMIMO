import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  FileText,
  ListVideo,
  MoreVertical,
  Pencil,
  PlayCircle,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { EditSubjectDialog } from "@/components/EditSubjectDialog";
import { SubjectShareDialog } from "@/components/SubjectShareDialog";
import { BrassShelfPlaque, RealBookcaseFrame, WoodShelfPlank } from "@/components/RealWoodShelf";
import { type Material, type Subject, subjectProgress } from "@/lib/atheneum";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { recordRecentAccess } from "@/lib/sharedLibrary";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

/* -------------------------------------------------------------------------- */
/* LEVEL 1 — SubjectShelfWall (Home / Dashboard): Each Subject is a Real Shelf */
/* -------------------------------------------------------------------------- */

interface SubjectShelfWallProps {
  subjects: Subject[];
  materials: Material[];
  onAddSubject: () => void;
  onDeleteSubject: (id: string) => Promise<void> | void;
}

const BOOK_SPINE_PALETTE = [
  "#6e3c6b", // Deep plum / magenta spine
  "#3b7689", // Muted fjord teal
  "#466094", // Slate cobalt blue
  "#b89347", // Warm amber ochre
  "#9c4349", // Dusty brick crimson
  "#557a62", // Sage olive green
  "#5b4b7a", // Dusty violet
  "#2f626e", // Deep slate teal
];

function bookSpineColor(_mat: Material, _fallbackColor: string, idx: number): string {
  return BOOK_SPINE_PALETTE[idx % BOOK_SPINE_PALETTE.length]!;
}

export function SubjectShelfWall({
  subjects,
  materials,
  onAddSubject,
  onDeleteSubject,
}: SubjectShelfWallProps) {
  const navigate = useNavigate();

  if (subjects.length === 0) {
    return (
      <RealBookcaseFrame innerClassName="px-6 pt-12 pb-10 sm:px-10 text-center">
        <div className="relative z-10 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#e7d8b9]/35 bg-[#f7eedc]/12 mb-4">
            <BookOpen className="h-5 w-5 text-[#f0dca8]" />
          </div>

          <span className="inline-flex items-center rounded-xs border border-[#f0dca8]/45 bg-[#2a1d13]/70 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f3e1b2] mb-3">
            New Library Pass
          </span>

          <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#f8f1e3] tracking-tight text-balance">
            Your library wall is ready for its first shelf
          </h3>
          <p className="mt-2.5 max-w-md text-sm text-[#e4d7c1]/85 leading-relaxed">
            Create a subject shelf below. Open any shelf to place PDFs and YouTube playlists as
            hardcover books, then tuck further readings inside each book as chapters.
          </p>

          <Button
            type="button"
            size="lg"
            onClick={onAddSubject}
            className="mt-6 h-11 px-6 gap-2 text-sm font-semibold bg-[#e6d5a4] hover:bg-[#f0e2ba] text-[#21170e] border border-[#1a120b] cursor-pointer shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Create First Subject Shelf</span>
          </Button>
        </div>
      </RealBookcaseFrame>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
      {subjects.map((subject, idx) => {
        const shelfBooks = materials.filter((m) => m.subject_id === subject.id);
        const chapterCount = shelfBooks.reduce((sum, b) => sum + 1 + (b.chapters?.length ?? 0), 0);
        const progress = subjectProgress(shelfBooks);

        return (
          <SubjectShelfBayCard
            key={subject.id}
            subject={subject}
            shelfNumber={idx + 1}
            books={shelfBooks}
            chapterCount={chapterCount}
            percent={progress.percent}
            onOpenShelf={() => {
              recordRecentAccess({
                subjectId: subject.id,
                subjectName: subject.name,
                subjectColor: subject.color,
              });
              void navigate({
                to: "/subjects/$subjectId",
                params: { subjectId: subject.id },
              });
            }}
            onDelete={() => onDeleteSubject(subject.id)}
          />
        );
      })}

      {/* Add Next Subject Shelf Bay Slot */}
      <button
        type="button"
        onClick={onAddSubject}
        className="group relative flex flex-col items-center justify-center min-h-[218px] rounded-[14px] border-2 border-dashed border-border hover:border-primary/60 bg-card/50 hover:bg-card p-6 text-center transition-colors cursor-pointer"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors mb-3">
          <Plus className="h-5 w-5" />
        </div>
        <span className="font-serif text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
          Add a Subject Shelf
        </span>
        <span className="mt-1 text-xs text-muted-foreground max-w-xs">
          Build a new shelf bay to hold PDFs, playlists, and chapters
        </span>
      </button>
    </div>
  );
}

function SubjectShelfBayCard({
  subject,
  shelfNumber,
  books,
  chapterCount,
  percent,
  onOpenShelf,
  onDelete,
}: {
  subject: Subject;
  shelfNumber: number;
  books: Material[];
  chapterCount: number;
  percent: number;
  onOpenShelf: () => void;
  onDelete: () => Promise<void> | void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const category = inferSubjectCategory(subject.name, subject.description);
  const previewSpines = books.slice(0, 7);

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpenShelf}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenShelf();
          }
        }}
        aria-label={`Open ${subject.name} shelf`}
        className="atheneum-book-spine-glow group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-[15px]"
      >
        <RealBookcaseFrame innerClassName="px-4 sm:px-5 pt-4 pb-0 flex flex-col justify-between min-h-[192px]">
          {/* Shelf Header Plaque & Controls */}
          <div className="relative z-30 flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              <BrassShelfPlaque
                label={subject.name}
                sublabel={`S-${String(shelfNumber).padStart(2, "0")}`}
                accentColor={subject.color}
              />
              <p className="inline-block max-w-full text-[11px] font-mono font-medium text-[#f1e6d2] bg-[#2a1d13]/85 px-2 py-0.5 rounded-[3px] border border-[#1a120b] truncate shadow-xs">
                {category.name} · {books.length} {books.length === 1 ? "book" : "books"} ·{" "}
                {chapterCount} {chapterCount === 1 ? "ch." : "ch."}
              </p>
            </div>

            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {percent >= 100 && books.length > 0 && (
                <span className="inline-flex items-center rounded-xs border border-[#9fd4a3]/60 bg-[#1f3b22]/85 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-widest text-[#b6eab9] mr-1 hidden sm:inline-flex">
                  Stamped
                </span>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 bg-[#2a1d13]/75 hover:bg-[#1f150d] text-[#f3e9d6] border border-[#140e09] rounded-md"
                    aria-label={`Options for ${subject.name} shelf`}
                    title={`Options for ${subject.name} shelf`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-44"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenShelf();
                    }}
                  >
                    <BookOpen className="mr-2 h-4 w-4 text-primary" />
                    <span>Open shelf</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditOpen(true);
                    }}
                  >
                    <Pencil className="mr-2 h-4 w-4 text-muted-foreground" />
                    <span>Edit shelf plaque</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={(e) => {
                      e.stopPropagation();
                      setShareOpen(true);
                    }}
                  >
                    <Share2 className="mr-2 h-4 w-4 text-primary" />
                    <span>Share subject</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive focus:bg-destructive/10"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteOpen(true);
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    <span>Remove shelf</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Standing Illustrated Clothbound Books on This Shelf */}
          <div className="mt-5 flex items-end justify-between gap-4">
            {previewSpines.length === 0 ? (
              <div className="flex items-end gap-2.5 pb-2">
                <div className="h-14 w-16 rounded-t-xs border-2 border-dashed border-[#e5d5b6]/35 bg-[#2a1d13]/40 flex items-center justify-center text-[10px] font-mono text-[#e5d5b6]/75">
                  Empty
                </div>
                <span className="text-[11px] text-[#e5d5b6]/80 pb-2">
                  Open shelf to add PDF or playlist books
                </span>
              </div>
            ) : (
              <div className="flex items-end gap-[5px] min-w-0 overflow-hidden">
                {previewSpines.map((book, idx) => {
                  const heightClasses = [
                    "h-[96px]",
                    "h-[82px]",
                    "h-[90px]",
                    "h-[76px]",
                    "h-[94px]",
                  ];
                  const widthClasses = ["w-7 sm:w-8", "w-6 sm:w-7", "w-8 sm:w-9"];
                  const tiltClass =
                    idx === previewSpines.length - 1 && previewSpines.length > 2
                      ? "rotate-[5deg] origin-bottom-left ml-0.5"
                      : idx === 2 && previewSpines.length > 4
                        ? "-rotate-[2deg] origin-bottom"
                        : "";
                  const spineBg = bookSpineColor(book, subject.color, idx);
                  return (
                    <div
                      key={book.id}
                      title={book.title}
                      className={cn(
                        "illustrated-book-spine relative rounded-t-[2px] transition-transform duration-200 group-hover:-translate-y-1 flex flex-col items-center justify-between py-1.5 text-[#f7f0df]",
                        heightClasses[idx % heightClasses.length],
                        widthClasses[idx % widthClasses.length],
                        tiltClass,
                      )}
                      style={{ backgroundColor: spineBg }}
                    >
                      {/* Top decorative gilt/cream band */}
                      <span className="h-[2px] w-4/5 bg-[#e8d9b4]/55" aria-hidden="true" />
                      <span className="text-[8px] font-mono uppercase tracking-wider text-[#f8f2e4]/90 [writing-mode:vertical-rl] rotate-180 truncate max-h-[48px]">
                        {book.title.slice(0, 12)}
                      </span>
                      {/* Bottom dark catalog label plate matching reference spines */}
                      <span
                        className="h-2.5 w-4/5 rounded-[1px] bg-[#2a221c]/65 border-y border-[#1b140f]/80"
                        style={{ opacity: book.watched ? 1 : 0.72 }}
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}
                {books.length > previewSpines.length && (
                  <span className="font-mono text-[10px] text-[#e8d9bc] pb-2 pl-1.5">
                    +{books.length - previewSpines.length}
                  </span>
                )}
              </div>
            )}

            <div className="pb-2.5 shrink-0 flex items-center gap-1 text-[11px] font-semibold text-[#f1e5cd] group-hover:text-[#ffd985] transition-colors">
              <span className="hidden sm:inline">Open</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </div>
          </div>
        </RealBookcaseFrame>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{subject.name}” shelf?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes this subject shelf and all {books.length}{" "}
              {books.length === 1 ? "book" : "books"} on it. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (e) => {
                e.stopPropagation();
                try {
                  await onDelete();
                  toast.success("Subject shelf removed");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Could not remove shelf");
                }
              }}
            >
              Remove shelf
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EditSubjectDialog
        id={subject.id}
        initialName={subject.name}
        initialDescription={subject.description}
        initialColor={subject.color}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <SubjectShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        subjectId={subject.id}
        subjectName={subject.name}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* LEVEL 2 — LibraryBookshelf (Inside Subject): Books on a Real Wooden Shelf  */
/* -------------------------------------------------------------------------- */

interface LibraryBookshelfProps {
  books: Material[];
  shelfColor: string;
  readOnly?: boolean;
  onAddBook?: () => void;
  onOpenBook: (book: Material) => void;
  onDeleteBook?: (id: string) => Promise<void> | void;
  onToggleWatched?: (book: Material) => Promise<void> | void;
}

const SHELF_CAPACITY = 4;

export function LibraryBookshelf({
  books,
  shelfColor,
  readOnly = false,
  onAddBook,
  onOpenBook,
  onDeleteBook,
  onToggleWatched,
}: LibraryBookshelfProps) {
  const [openingId, setOpeningId] = useState<string | null>(null);

  const shelves = useMemo(() => {
    const groups: Array<Array<Material | "ADD_SLOT">> = [];
    for (let i = 0; i < books.length; i += SHELF_CAPACITY) {
      groups.push(books.slice(i, i + SHELF_CAPACITY));
    }
    if (groups.length === 0) return [];
    if (!readOnly && onAddBook) {
      const last = groups[groups.length - 1]!;
      if (last.length < SHELF_CAPACITY) {
        last.push("ADD_SLOT");
      } else {
        groups.push(["ADD_SLOT"]);
      }
    }
    return groups;
  }, [books, readOnly, onAddBook]);

  const handleOpen = (book: Material) => {
    if (openingId) return;
    setOpeningId(book.id);

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const delay = prefersReduced ? 0 : 440;

    window.setTimeout(() => {
      setOpeningId(null);
      onOpenBook(book);
    }, delay);
  };

  if (books.length === 0) {
    return (
      <RealBookcaseFrame innerClassName="px-6 pt-12 pb-10 sm:px-10 text-center">
        <div className="relative z-10 flex flex-col items-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#e7d8b9]/35 bg-[#f7eedc]/12 mb-4">
            <BookOpen className="h-5 w-5 text-[#f0dca8]" />
          </div>
          <h3 className="comic-caption-text text-2xl font-bold text-[#f8f1e3] tracking-tight">
            This shelf has no books yet
          </h3>
          <p className="comic-keep-clean mt-2 max-w-md text-sm text-[#e4d7c1]/85 leading-relaxed">
            Place a PDF, YouTube playlist, or reading link onto this shelf as a hardcover book. Open
            any book later to add extra chapters inside.
          </p>
          {!readOnly && onAddBook && (
            <button
              type="button"
              onClick={onAddBook}
              className="comic-caption-box mt-6 inline-flex h-11 px-6 items-center gap-2 text-xs cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Place First Book on Shelf</span>
            </button>
          )}
        </div>
      </RealBookcaseFrame>
    );
  }

  return (
    <RealBookcaseFrame innerClassName="pt-6 pb-2" showBottomPlank={false}>
      <div className="space-y-10">
        {shelves.map((row, shelfIdx) => (
          <section
            key={`row-${shelfIdx}`}
            aria-label={`Shelf Row ${shelfIdx + 1}`}
            className="library-shelf-surface shelf-row-textured-border mx-2 sm:mx-3 pt-4 rounded-[10px] overflow-hidden"
          >
            {/* Row brass plate */}
            <div className="flex items-center justify-between px-4 sm:px-5 mb-4">
              <BrassShelfPlaque
                label={`Row ${String(shelfIdx + 1).padStart(2, "0")}`}
                sublabel={(() => {
                  const count = row.filter((r) => r !== "ADD_SLOT").length;
                  return `${count} ${count === 1 ? "book" : "books"}`;
                })()}
                accentColor={shelfColor}
              />
            </div>

            {/* Hardcover Books Standing on the Shelf */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-7 items-end px-3 sm:px-7 relative z-10">
              {row.map((entry, idx) => {
                if (entry === "ADD_SLOT") {
                  return (
                    <button
                      key={`add-book-${shelfIdx}`}
                      type="button"
                      onClick={onAddBook}
                      className="group flex flex-col items-center justify-center h-[232px] sm:h-[252px] w-full rounded-t-xs border-2 border-dashed border-[#e5d5b6]/35 hover:border-[#f0dca8]/75 bg-[#2a1d13]/45 hover:bg-[#2a1d13]/70 transition-colors px-4 text-center cursor-pointer"
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e5d5b6]/40 bg-[#463324] text-[#f5ebd6] group-hover:border-[#f0dca8] group-hover:bg-[#e6d5a4] group-hover:text-[#21170e] transition-colors mb-3">
                        <Plus className="h-4 w-4" />
                      </div>
                      <span className="comic-caption-text font-bold text-sm text-[#f5ebd6] group-hover:text-[#fde047] transition-colors">
                        Add a Book
                      </span>
                      <span className="mt-1 text-[11px] text-[#e0d1b8]/75">
                        PDF, playlist, or link
                      </span>
                    </button>
                  );
                }

                const globalIdx = shelfIdx * SHELF_CAPACITY + idx;
                return (
                  <HardcoverBookVolume
                    key={entry.id}
                    book={entry}
                    bookNumber={globalIdx + 1}
                    coverColor={bookSpineColor(entry, shelfColor, globalIdx)}
                    isOpening={openingId === entry.id}
                    readOnly={readOnly}
                    onOpen={() => handleOpen(entry)}
                    onDelete={onDeleteBook ? () => onDeleteBook(entry.id) : undefined}
                    onToggleWatched={onToggleWatched ? () => onToggleWatched(entry) : undefined}
                  />
                );
              })}
            </div>

            {/* Real Oak / Walnut Wooden Plank Supporting This Row */}
            <WoodShelfPlank className="-mt-[2px]" />
          </section>
        ))}
      </div>
    </RealBookcaseFrame>
  );
}

function HardcoverBookVolume({
  book,
  bookNumber,
  coverColor,
  isOpening,
  readOnly,
  onOpen,
  onDelete,
  onToggleWatched,
}: {
  book: Material;
  bookNumber: number;
  coverColor: string;
  isOpening: boolean;
  readOnly: boolean;
  onOpen: () => void;
  onDelete?: () => Promise<void> | void;
  onToggleWatched?: () => Promise<void> | void;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isPlaylist = book.kind === "playlist" || Boolean(book.playlist_id);
  const isVideo = book.kind === "video" || Boolean(book.youtube_id);
  const KindIcon = isPlaylist ? ListVideo : isVideo ? PlayCircle : FileText;
  const kindLabel = isPlaylist ? "Playlist Book" : isVideo ? "Lecture Book" : "PDF / File Book";

  const extraChapters = book.chapters?.length ?? 0;
  const chapterCount = 1 + extraChapters;
  const heightVariants = [
    "h-[246px] sm:h-[268px]",
    "h-[234px] sm:h-[256px]",
    "h-[252px] sm:h-[272px]",
    "h-[238px] sm:h-[260px]",
  ];
  const volumeHeight = heightVariants[(bookNumber - 1) % heightVariants.length];

  return (
    <>
      <div className={cn("library-book-stage relative w-full", volumeHeight)}>
        {/* Bookmark ribbon peeking beneath cover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-2 right-7 w-3 h-6 z-0"
          style={{
            backgroundColor: book.watched ? "#EAB308" : "#DC2626",
            clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 76%, 0 100%)",
            opacity: book.watched ? 1 : 0.72,
          }}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={onOpen}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onOpen();
            }
          }}
          aria-label={`Open book ${book.title}`}
          className={cn(
            "library-book-3d atheneum-book-spine-glow group relative h-full w-full cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-r-md rounded-l-xs",
            isOpening && "is-opening",
          )}
        >
          {/* Interior Cream Page Block revealed when cover swings open */}
          <div className="absolute inset-0 rounded-r-md rounded-l-xs bg-[#FAF7F1] dark:bg-[#F1EFE9] text-[#141416] border border-black/15 shadow-inner flex flex-col justify-between p-4 pr-6 overflow-hidden">
            <div className="library-book-pages absolute inset-y-[3px] right-0 w-2.5 rounded-r-xs border-l border-black/10" />
            <div>
              <p className="font-mono text-[9px] uppercase tracking-widest text-neutral-500">
                Book {String(bookNumber).padStart(2, "0")}
              </p>
              <p className="mt-2 font-serif text-sm font-semibold leading-snug line-clamp-3">
                {book.title}
              </p>
              <div className="mt-3 h-px w-8 bg-neutral-300" />
              <p className="mt-2 text-[10px] text-neutral-600">
                {isPlaylist
                  ? "Playlist chapters inside"
                  : `${chapterCount} chapter${chapterCount === 1 ? "" : "s"} inside`}
              </p>
            </div>
            <div className="font-serif italic text-[10px] text-neutral-500">Opening book…</div>
          </div>

          {/* Front Clothbound Hardcover Binding (swings open on click) */}
          <div
            className="library-book-cover-front library-book-cloth absolute inset-0 rounded-r-[4px] rounded-l-[2px] shadow-[4px_6px_16px_rgba(18,12,8,0.44)] dark:shadow-[6px_10px_24px_rgba(0,0,0,0.72)] flex flex-col justify-between p-4 pl-6 text-[#f8f2e4] overflow-hidden border-[1.5px] border-[#1c140e]"
            style={{ backgroundColor: coverColor }}
          >
            {/* Spine crease ridge + raised binding bands */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-black/38 via-white/12 to-transparent border-r border-[#1c140e]/60"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-3 h-[3px] bg-[#e9dab4]/28 border-y border-[#1c140e]/35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-11 h-[6px] bg-[#241b15]/32 border-y border-[#1c140e]/35"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2.5 left-5 rounded-r-[2px] border border-[#f5e8c8]/22"
            />
            {/* Thin stacked cream page edge peeking at right fore-edge */}
            <div
              aria-hidden="true"
              className="library-book-pages pointer-events-none absolute inset-y-[3px] right-0 w-[5px] opacity-90 border-l border-[#1c140e]/40"
            />

            {/* Top metadata & menu */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-mono text-[10px] tracking-widest uppercase text-white/80 block">
                  Book {String(bookNumber).padStart(2, "0")}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-white/75 mt-0.5">
                  <KindIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">{kindLabel}</span>
                </span>
              </div>

              {!readOnly && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                  className="shrink-0 -mr-1.5 -mt-1.5"
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-white/85 hover:text-white hover:bg-white/15 rounded-md"
                        aria-label={`Options for ${book.title}`}
                        title={`Options for ${book.title}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="w-44"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen();
                        }}
                      >
                        <BookOpen className="mr-2 h-4 w-4 text-primary" />
                        <span>Open book</span>
                      </DropdownMenuItem>
                      {onToggleWatched && (
                        <DropdownMenuItem
                          onClick={(e) => {
                            e.stopPropagation();
                            void onToggleWatched();
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4 text-muted-foreground" />
                          <span>{book.watched ? "Mark unread" : "Stamp as read"}</span>
                        </DropdownMenuItem>
                      )}
                      {onDelete && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteOpen(true);
                            }}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            <span>Remove from shelf</span>
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>

            {/* Embossed Center Bookplate Title */}
            <div className="relative z-10 rounded-[3px] border-2 border-[#120e08] bg-[#fef08a]/92 px-3 py-2.5 my-auto shadow-[-2px_2px_0_#ef4444,1.5px_-1.5px_0_#22d3ee]">
              <h3
                className="comic-caption-text text-[12px] sm:text-[13px] font-bold leading-snug tracking-wide text-[#120e08] line-clamp-3 [text-shadow:none]"
                title={book.title}
              >
                {book.title}
              </h3>
            </div>

            {/* Footer Chapter & Stamp Status */}
            <div className="relative z-10 flex items-center justify-between pt-2 border-t border-white/20 text-[10px] font-mono text-white/85">
              <span>
                {isPlaylist
                  ? extraChapters > 0
                    ? `Playlist + ${extraChapters} ch.`
                    : "Playlist ch."
                  : `${chapterCount} ${chapterCount === 1 ? "ch." : "ch."}`}
              </span>
              {book.watched ? (
                <span className="rounded-xs border border-white/70 px-1.5 py-0.5 text-[9px] tracking-widest uppercase">
                  Read
                </span>
              ) : (
                <span className="opacity-75">Open →</span>
              )}
            </div>

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-1.5 bg-gradient-to-l from-black/25 to-transparent"
            />
          </div>
        </div>
      </div>

      {onDelete && (
        <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AlertDialogContent onClick={(e) => e.stopPropagation()}>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove “{book.title}” from this shelf?</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes this book and any chapters tucked inside it.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={async (e) => {
                  e.stopPropagation();
                  try {
                    await onDelete();
                    toast.success("Book removed from shelf");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not remove book");
                  }
                }}
              >
                Remove book
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  );
}
