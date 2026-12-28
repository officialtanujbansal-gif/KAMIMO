import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  FileText,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Share2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
import { type Material, type Subject, subjectProgress } from "@/lib/atheneum";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { recordRecentAccess } from "@/lib/sharedLibrary";
import { storagePathFromUrl } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export type VaultViewMode = "bookshelf" | "grid" | "list";
export type VaultTypeFilter = "all" | "pdfs" | "playlists" | "notes";

export function isDirectDocumentMaterial(book: Material): boolean {
  return book.kind === "document" && !book.playlist_id && !book.youtube_id;
}

export function materialMatchesFilter(m: Material, filter: VaultTypeFilter): boolean {
  if (filter === "all") return true;
  if (filter === "pdfs") return m.kind === "document";
  if (filter === "playlists") {
    return (
      m.kind === "playlist" || Boolean(m.playlist_id) || m.kind === "video" || Boolean(m.youtube_id)
    );
  }
  return (
    Boolean(m.notes?.trim()) ||
    (m.kind === "document" && /\.(md|txt|docx|rtf)$/i.test(m.title || ""))
  );
}

const VHS_SLEEVE_PALETTE = ["#2f7d8c", "#6e4278", "#b58c3e", "#9e444a", "#4c6b9b"];
const HARDCOVER_PALETTE = [
  "#6e3c6b",
  "#3b7689",
  "#466094",
  "#b89347",
  "#9c4349",
  "#557a62",
  "#5b4b7a",
  "#2f626e",
];

function shortLabel(title: string, maxLen = 28): string {
  const cleaned = title.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trim()}…`;
}

function formatExamShort(examDate?: string): string {
  if (!examDate) return "—";
  const parsed = new Date(examDate);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function filterBadgeWord(filter: VaultTypeFilter, count: number): string {
  if (filter === "pdfs") return count === 1 ? "PDF" : "PDFS";
  if (filter === "playlists") return count === 1 ? "VIDEO" : "VIDEOS";
  if (filter === "notes") return count === 1 ? "NOTE" : "NOTES";
  return count === 1 ? "ITEM" : "ITEMS";
}

interface IronCornerBracketProps {
  position: "tl" | "tr" | "bl" | "br";
}

function IronCornerBracket({ position }: IronCornerBracketProps) {
  const posClass =
    position === "tl"
      ? "top-0 left-0"
      : position === "tr"
        ? "top-0 right-0 -scale-x-100"
        : position === "bl"
          ? "bottom-0 left-0 -scale-y-100"
          : "bottom-0 right-0 -scale-x-100 -scale-y-100";

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      className={cn("pointer-events-none absolute z-20 h-9 w-9", posClass)}
    >
      <path d="M0 0 H34 L34 11 H11 L11 34 H0 Z" fill="#39404e" stroke="#14101c" strokeWidth="2.2" />
      <path d="M2 2 H31 V4.5 H4.5 V31 H2 Z" fill="rgba(226, 232, 240, 0.22)" />
      <circle cx="6.5" cy="6.5" r="2.2" fill="#1e2430" stroke="#94a3b8" strokeWidth="0.9" />
      <circle cx="25" cy="6.2" r="2" fill="#1e2430" stroke="#94a3b8" strokeWidth="0.9" />
      <circle cx="6.2" cy="25" r="2" fill="#1e2430" stroke="#94a3b8" strokeWidth="0.9" />
    </svg>
  );
}

interface HangingDeskLampProps {
  className?: string;
}

function HangingDeskLamp({ className }: HangingDeskLampProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none flex flex-col items-center select-none", className)}
    >
      <svg viewBox="0 0 64 34" className="h-8 w-16 drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]">
        {/* Brass mounting stem */}
        <rect
          x="28"
          y="0"
          width="8"
          height="7"
          rx="1.5"
          fill="#9a7130"
          stroke="#14101c"
          strokeWidth="1.6"
        />
        <path d="M32 7 L32 12" stroke="#14101c" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M32 7 L32 12" stroke="#d4a64a" strokeWidth="1.6" strokeLinecap="round" />
        {/* Warm brass hood */}
        <path
          d="M14 27 C16 14 23 11 32 11 C41 11 48 14 50 27 Z"
          fill="url(#i2LampBrass)"
          stroke="#14101c"
          strokeWidth="2"
        />
        <ellipse
          cx="32"
          cy="27"
          rx="18"
          ry="3.6"
          fill="#2c1d11"
          stroke="#14101c"
          strokeWidth="1.5"
        />
        {/* Glowing bulb */}
        <ellipse cx="32" cy="27.5" rx="9" ry="3.2" fill="#ffe799" />
        <ellipse cx="32" cy="27.5" rx="5" ry="2" fill="#fffbeb" />
        <defs>
          <linearGradient id="i2LampBrass" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8a5a2b" />
            <stop offset="35%" stopColor="#e4b45e" />
            <stop offset="68%" stopColor="#c48a38" />
            <stop offset="100%" stopColor="#6e441d" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

interface ShelfActionsMenuProps {
  subject: Subject;
  onOpenShelf: () => void;
  onEdit: () => void;
  onShare: () => void;
  onRequestDelete: () => void;
  tone?: "wood" | "surface";
}

function ShelfActionsMenu({
  subject,
  onOpenShelf,
  onEdit,
  onShare,
  onRequestDelete,
  tone = "wood",
}: ShelfActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Actions for ${subject.name}`}
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0",
            tone === "wood"
              ? "border-[#14101c] bg-[#2a1d14]/85 text-[#f3dfb0] hover:bg-[#3f2c1d]"
              : "border-border bg-card/80 text-muted-foreground hover:text-foreground hover:bg-accent",
          )}
        >
          <MoreVertical className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={onOpenShelf}>
          <BookOpen className="mr-2 h-3.5 w-3.5" />
          Open shelf
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="mr-2 h-3.5 w-3.5" />
          Edit shelf plaque
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onShare}>
          <Share2 className="mr-2 h-3.5 w-3.5" />
          Share subject
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onRequestDelete}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-3.5 w-3.5" />
          Remove shelf
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface SubjectModalsProps {
  subject: Subject;
  editOpen: boolean;
  setEditOpen: (v: boolean) => void;
  shareOpen: boolean;
  setShareOpen: (v: boolean) => void;
  deleteOpen: boolean;
  setDeleteOpen: (v: boolean) => void;
  onDelete: () => Promise<void> | void;
}

function SubjectModals({
  subject,
  editOpen,
  setEditOpen,
  shareOpen,
  setShareOpen,
  deleteOpen,
  setDeleteOpen,
  onDelete,
}: SubjectModalsProps) {
  return (
    <>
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
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove “{subject.name}” shelf?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes the subject shelf and its study materials from your vault. Downloaded
              files on your PC are kept safe.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                await onDelete();
                toast.success(`Removed “${subject.name}” shelf`);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove Shelf
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export interface VaultBookcaseI2Props {
  subjects: Subject[];
  allMaterials: Material[];
  typeFilter: VaultTypeFilter;
  viewMode: VaultViewMode;
  onAddSubject: () => void;
  onDeleteSubject: (id: string) => Promise<void> | void;
}

export function VaultBookcaseI2({
  subjects,
  allMaterials,
  typeFilter,
  viewMode,
  onAddSubject,
  onDeleteSubject,
}: VaultBookcaseI2Props) {
  const navigate = useNavigate();

  const openShelf = (subject: Subject) => {
    recordRecentAccess({
      subjectId: subject.id,
      subjectName: subject.name,
      subjectColor: subject.color,
    });
    void navigate({
      to: "/subjects/$subjectId",
      params: { subjectId: subject.id },
    });
  };

  const openMaterial = (subject: Subject, mat: Material) => {
    recordRecentAccess({
      subjectId: subject.id,
      subjectName: subject.name,
      subjectColor: subject.color,
      materialId: mat.id,
    });

    if (isDirectDocumentMaterial(mat)) {
      const rawUrl = (mat.url || "").trim();
      const isDirectWebUrl =
        rawUrl.startsWith("http://") ||
        rawUrl.startsWith("https://") ||
        rawUrl.startsWith("blob:") ||
        rawUrl.startsWith("data:");
      const storedPath = !isDirectWebUrl
        ? storagePathFromUrl(rawUrl) || rawUrl || undefined
        : undefined;

      void navigate({
        to: "/viewer",
        search: {
          path: storedPath,
          url: isDirectWebUrl ? rawUrl : undefined,
          name: mat.title || "Document",
          subjectId: subject.id,
        },
      });
      return;
    }

    void navigate({
      to: "/subjects/$subjectId",
      params: { subjectId: subject.id },
      search: { book: mat.id },
    });
  };

  const shelfSummaries = useMemo(() => {
    return subjects.map((subject) => {
      const subjectItems = allMaterials.filter((m) => m.subject_id === subject.id);
      const filteredItems = subjectItems.filter((m) => materialMatchesFilter(m, typeFilter));
      const chapterCount = subjectItems.reduce((sum, b) => sum + 1 + (b.chapters?.length ?? 0), 0);
      const progress = subjectProgress(subjectItems);
      return { subject, subjectItems, filteredItems, chapterCount, percent: progress.percent };
    });
  }, [subjects, allMaterials, typeFilter]);

  /* ---------------- Empty State ---------------- */
  if (subjects.length === 0) {
    return (
      <div className="i2-bookcase-window-glow rounded-2xl p-1 sm:p-2">
        <div className="i2-bookcase-shell relative overflow-hidden rounded-[16px]">
          <IronCornerBracket position="tl" />
          <IronCornerBracket position="tr" />
          <IronCornerBracket position="bl" />
          <IronCornerBracket position="br" />

          {/* Top wooden cornice + warm desk lamps */}
          <div className="i2-wood-plank relative h-7 flex items-end justify-around px-10">
            <HangingDeskLamp className="translate-y-7 z-10" />
            <HangingDeskLamp className="translate-y-7 z-10 hidden sm:flex" />
          </div>

          <div className="p-4 sm:p-6">
            <div className="i2-bookcase-bay relative overflow-hidden rounded-lg px-6 pt-16 pb-14 text-center">
              <div
                aria-hidden="true"
                className="i2-lamp-cone pointer-events-none absolute inset-x-0 top-0 h-44"
              />
              <div className="relative z-10 mx-auto max-w-md flex flex-col items-center">
                <div className="i2-brass-plaque mb-5 inline-flex items-center gap-2 rounded-[4px] px-4 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#3b260c]" aria-hidden="true" />
                  <span>Vault Archive · Ready</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#3b260c]" aria-hidden="true" />
                </div>

                <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#f8f1e3] tracking-tight text-balance">
                  Your wooden bookcase is ready for its first shelf
                </h3>
                <p className="mt-2.5 text-sm text-[#e4d7c1]/85 leading-relaxed">
                  Create a subject shelf to stack your PDFs as ring binders, YouTube playlists as
                  sleeves, and notes as clothbound volumes.
                </p>

                <button
                  type="button"
                  onClick={onAddSubject}
                  className="i2-add-shelf-btn mt-6 inline-flex h-10 items-center gap-2 rounded-lg px-5 text-xs font-extrabold uppercase tracking-[0.08em] cursor-pointer"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  <span>Add First Subject Shelf</span>
                </button>
              </div>
            </div>
          </div>

          <div className="i2-wood-plank h-4" />
        </div>
      </div>
    );
  }

  /* ---------------- Grid View ---------------- */
  if (viewMode === "grid") {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {shelfSummaries.map(({ subject, filteredItems, chapterCount, percent }) => (
          <GridShelfCard
            key={subject.id}
            subject={subject}
            itemCount={filteredItems.length}
            typeFilter={typeFilter}
            chapterCount={chapterCount}
            percent={percent}
            onOpenShelf={() => openShelf(subject)}
            onDelete={() => onDeleteSubject(subject.id)}
          />
        ))}
        <button
          type="button"
          onClick={onAddSubject}
          className="group flex min-h-[196px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-card/45 p-6 text-center transition-colors hover:border-primary/65 hover:bg-card cursor-pointer"
        >
          <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
            <Plus className="h-4 w-4" />
          </span>
          <span className="font-serif text-base font-semibold text-foreground group-hover:text-primary">
            Add Subject Shelf
          </span>
          <span className="mt-1 text-xs text-muted-foreground">
            Create a new shelf bay in your vault
          </span>
        </button>
      </div>
    );
  }

  /* ---------------- List View ---------------- */
  if (viewMode === "list") {
    return (
      <div className="atheneum-bento-card overflow-hidden">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[2px] w-full" />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-mono uppercase tracking-[0.12em] text-muted-foreground">
                <th className="py-3 pl-5 pr-3 font-semibold">Subject Shelf</th>
                <th className="py-3 px-3 font-semibold">Items</th>
                <th className="py-3 px-3 font-semibold hidden sm:table-cell">Chapters</th>
                <th className="py-3 px-3 font-semibold hidden md:table-cell">Progress</th>
                <th className="py-3 px-3 font-semibold hidden sm:table-cell">Exam</th>
                <th className="py-3 pl-3 pr-5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {shelfSummaries.map(({ subject, filteredItems, chapterCount, percent }) => (
                <ListShelfRow
                  key={subject.id}
                  subject={subject}
                  itemCount={filteredItems.length}
                  typeFilter={typeFilter}
                  chapterCount={chapterCount}
                  percent={percent}
                  onOpenShelf={() => openShelf(subject)}
                  onDelete={() => onDeleteSubject(subject.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  /* ---------------- Physical Bookshelf View (I2 SVG Wood Bookcase) ---------------- */
  const showAddBay = subjects.length % 2 === 1;

  return (
    <div className="i2-bookcase-window-glow rounded-2xl p-1 sm:p-2">
      <div className="i2-bookcase-shell relative overflow-hidden rounded-[16px]">
        <IronCornerBracket position="tl" />
        <IronCornerBracket position="tr" />
        <IronCornerBracket position="bl" />
        <IronCornerBracket position="br" />

        {/* Top walnut cornice with mounted brass lamps */}
        <div className="i2-wood-plank relative h-7 flex items-end justify-around px-10">
          <HangingDeskLamp className="translate-y-7 z-10" />
          <HangingDeskLamp className="translate-y-7 z-10 hidden lg:flex" />
        </div>

        {/* Recessed walnut compartment bays */}
        <div className="p-3 sm:p-4 lg:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {shelfSummaries.map(({ subject, subjectItems, filteredItems, percent }) => (
              <BookcaseBay
                key={subject.id}
                subject={subject}
                totalCount={subjectItems.length}
                items={filteredItems}
                typeFilter={typeFilter}
                percent={percent}
                onOpenShelf={() => openShelf(subject)}
                onOpenMaterial={(mat) => openMaterial(subject, mat)}
                onDelete={() => onDeleteSubject(subject.id)}
              />
            ))}

            {showAddBay && (
              <div className="flex flex-col">
                <button
                  type="button"
                  onClick={onAddSubject}
                  className="i2-bookcase-bay group relative flex flex-1 min-h-[236px] flex-col items-center justify-center rounded-t-[6px] px-6 py-10 text-center transition-colors hover:border-[#22d3ee]/60 cursor-pointer"
                >
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#e4c67a]/55 bg-[#3c2919]/80 text-[#f3d68b] transition-transform group-hover:scale-105 group-hover:border-[#22d3ee] group-hover:text-[#22d3ee]">
                    <Plus className="h-5 w-5" />
                  </div>
                  <span className="font-serif text-lg font-semibold text-[#f8f1e3] group-hover:text-[#67e8f9] transition-colors">
                    Build Next Subject Shelf
                  </span>
                  <span className="mt-1 text-xs text-[#d6c7ae]/75 max-w-[240px]">
                    Add another wooden compartment for PDFs, playlists, and notes
                  </span>
                </button>
                <div className="i2-wood-plank h-3.5 rounded-b-[4px]" />
              </div>
            )}
          </div>
        </div>

        {/* Solid bottom wooden plinth */}
        <div className="i2-wood-plank h-4" />
      </div>
    </div>
  );
}

interface BookcaseBayProps {
  subject: Subject;
  totalCount: number;
  items: Material[];
  typeFilter: VaultTypeFilter;
  percent: number;
  onOpenShelf: () => void;
  onOpenMaterial: (mat: Material) => void;
  onDelete: () => Promise<void> | void;
}

function BookcaseBay({
  subject,
  totalCount,
  items,
  typeFilter,
  percent,
  onOpenShelf,
  onOpenMaterial,
  onDelete,
}: BookcaseBayProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const MAX_VISIBLE = 7;
  const visibleItems = items.slice(0, MAX_VISIBLE);
  const overflowCount = Math.max(0, items.length - MAX_VISIBLE);
  const badgeWord = filterBadgeWord(typeFilter, items.length);

  return (
    <article className="flex flex-col min-w-0">
      <div
        onClick={onOpenShelf}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenShelf();
          }
        }}
        role="button"
        tabIndex={0}
        className="i2-bookcase-bay relative flex min-h-[236px] flex-col justify-between rounded-t-[6px] px-3.5 pt-3.5 pb-0 overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22d3ee]"
      >
        {/* Warm overhead lamp glow wash */}
        <div
          aria-hidden="true"
          className="i2-lamp-cone pointer-events-none absolute inset-x-0 top-0 h-28"
        />

        {/* Top Row: Brass Nameplate Plaque + Corner Actions */}
        <div className="relative z-10 flex items-start justify-between gap-2 mb-3">
          <span className="h-7 w-7 shrink-0 hidden sm:block" aria-hidden="true" />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenShelf();
            }}
            className="i2-brass-plaque group/plaque inline-flex max-w-[calc(100%-3rem)] items-center gap-2 rounded-[4px] px-3 py-1 transition-transform hover:-translate-y-px cursor-pointer"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3b260c]" aria-hidden="true" />
            <span className="truncate font-mono text-[11px] font-bold uppercase tracking-[0.09em]">
              {subject.name}
            </span>
            <span className="shrink-0 font-mono text-[10px] font-semibold opacity-80 tabular-nums">
              [{items.length} {badgeWord}]
            </span>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3b260c]" aria-hidden="true" />
          </button>

          <ShelfActionsMenu
            subject={subject}
            onOpenShelf={onOpenShelf}
            onEdit={() => setEditOpen(true)}
            onShare={() => setShareOpen(true)}
            onRequestDelete={() => setDeleteOpen(true)}
          />
        </div>

        {/* Bottom-Aligned Shelf Contents Row */}
        <div className="relative z-10 mt-auto flex min-h-[146px] items-end justify-start gap-1.5 overflow-hidden px-1">
          {visibleItems.length === 0 ? (
            <div className="w-full pb-8 text-center">
              <p className="text-xs font-medium text-[#e7dcc5]/80">
                {totalCount === 0
                  ? "Empty shelf — open to place PDFs, playlists, or notes."
                  : `No matching ${typeFilter === "all" ? "items" : typeFilter} on this shelf.`}
              </p>
              <span className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#f3d68b]">
                Open Shelf <ArrowRight className="h-3 w-3" />
              </span>
            </div>
          ) : (
            <>
              {visibleItems.map((mat, idx) => (
                <ShelfItemSpine
                  key={mat.id}
                  material={mat}
                  index={idx}
                  onOpen={() => onOpenMaterial(mat)}
                />
              ))}

              {overflowCount > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenShelf();
                  }}
                  title={`Open ${subject.name} to view ${overflowCount} more`}
                  className="i2-shelf-item flex h-[108px] w-10 shrink-0 flex-col items-center justify-center rounded-t-[3px] border-[1.5px] border-dashed border-[#e8cfa0]/65 bg-[#362519]/85 text-[#f3d68b] font-mono text-xs font-bold tabular-nums cursor-pointer"
                >
                  +{overflowCount}
                </button>
              )}
            </>
          )}
        </div>

        {/* Quiet corner progress tag when shelf has items */}
        {totalCount > 0 && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-11 right-3 z-10 rounded-xs border border-[#14101c] bg-[#1a2234]/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#67e8f9] tabular-nums"
          >
            {percent}% read
          </span>
        )}
      </div>

      {/* Thick Wooden Shelf Plank Ledge */}
      <div className="i2-wood-plank h-3.5 rounded-b-[4px]" />

      <SubjectModals
        subject={subject}
        editOpen={editOpen}
        setEditOpen={setEditOpen}
        shareOpen={shareOpen}
        setShareOpen={setShareOpen}
        deleteOpen={deleteOpen}
        setDeleteOpen={setDeleteOpen}
        onDelete={onDelete}
      />
    </article>
  );
}

interface ShelfItemSpineProps {
  material: Material;
  index: number;
  onOpen: () => void;
}

function ShelfItemSpine({ material, index, onOpen }: ShelfItemSpineProps) {
  const isPdf = isDirectDocumentMaterial(material);
  const isPlaylist =
    material.kind === "playlist" ||
    Boolean(material.playlist_id) ||
    material.kind === "video" ||
    Boolean(material.youtube_id);

  const heightVariant = [132, 124, 138, 118, 128, 134, 122][index % 7] ?? 128;
  const label = shortLabel(material.title || "Untitled", 26);

  if (isPdf) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        title={`Open PDF: ${material.title}`}
        style={{ height: `${heightVariant}px` }}
        className="i2-pdf-binder i2-shelf-item relative flex w-[54px] shrink-0 flex-col items-center justify-between rounded-t-[3px] px-1.5 py-2 text-center cursor-pointer"
      >
        {/* Top binder ring pull hole */}
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 rounded-full border border-[#14101c] bg-[#241814]/85 shrink-0"
        />

        {/* Printed binder label */}
        <span className="my-1 w-full rounded-[2px] border border-[#14101c]/55 bg-[#f4f1ea] px-1 py-1.5 text-[8.5px] font-bold leading-[1.15] text-[#17151a] line-clamp-4 break-words">
          {label}
        </span>

        {/* Small red PDF badge */}
        <span className="flex h-4 w-5 items-center justify-center rounded-[2px] bg-[#dc2626] text-white shrink-0">
          <FileText className="h-2.5 w-2.5" />
        </span>
      </button>
    );
  }

  if (isPlaylist) {
    const sleeveColor = VHS_SLEEVE_PALETTE[index % VHS_SLEEVE_PALETTE.length]!;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        title={`Open playlist/video: ${material.title}`}
        style={{ backgroundColor: sleeveColor, height: `${Math.max(108, heightVariant - 12)}px` }}
        className="i2-vhs-sleeve i2-shelf-item relative flex w-[70px] shrink-0 flex-col items-center justify-between rounded-t-[3px] px-1.5 py-2 text-center text-[#fdf8ef] cursor-pointer"
      >
        <span className="w-full truncate border-b border-white/25 pb-1 font-mono text-[7.5px] font-bold uppercase tracking-[0.1em] opacity-90">
          {material.kind === "playlist" || material.playlist_id ? "PLAYLIST" : "VIDEO"}
        </span>

        <span className="my-auto text-[9px] font-extrabold leading-[1.15] line-clamp-3 break-words drop-shadow-[0_1px_1px_rgba(0,0,0,0.45)]">
          {label}
        </span>

        <span className="flex h-5 w-7 items-center justify-center rounded-[3px] border border-[#14101c] bg-[#ff3860] text-white shrink-0 shadow-[0_1px_0_rgba(0,0,0,0.4)]">
          <Play className="h-2.5 w-2.5 fill-current ml-px" />
        </span>
      </button>
    );
  }

  const spineColor = HARDCOVER_PALETTE[index % HARDCOVER_PALETTE.length]!;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title={`Open volume: ${material.title}`}
      style={{ backgroundColor: spineColor, height: `${heightVariant}px` }}
      className="i2-hardcover-spine i2-shelf-item relative flex w-[36px] shrink-0 flex-col items-center justify-between rounded-t-[3px] py-2 text-[#fdf6e7] cursor-pointer"
    >
      {/* Top gilt band */}
      <span aria-hidden="true" className="h-[2px] w-full bg-[#f3d68b]/75" />

      {/* Vertical spine title */}
      <span
        style={{ writingMode: "vertical-rl" }}
        className="my-1 rotate-180 max-h-[82px] overflow-hidden text-ellipsis whitespace-nowrap font-serif text-[9px] font-semibold tracking-wide drop-shadow-[0_1px_1px_rgba(0,0,0,0.5)]"
      >
        {label}
      </span>

      {/* Bottom catalog plate */}
      <span
        aria-hidden="true"
        className="h-2 w-4 rounded-[1px] bg-[#f3d68b]/80 border border-[#14101c]/50"
      />
    </button>
  );
}

interface GridShelfCardProps {
  subject: Subject;
  itemCount: number;
  typeFilter: VaultTypeFilter;
  chapterCount: number;
  percent: number;
  onOpenShelf: () => void;
  onDelete: () => Promise<void> | void;
}

function GridShelfCard({
  subject,
  itemCount,
  typeFilter,
  chapterCount,
  percent,
  onOpenShelf,
  onDelete,
}: GridShelfCardProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const category = inferSubjectCategory(subject.name, subject.description);

  return (
    <article
      onClick={onOpenShelf}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenShelf();
        }
      }}
      role="button"
      tabIndex={0}
      className="atheneum-bento-card group flex min-h-[196px] flex-col overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div aria-hidden="true" className="atheneum-prismatic-rule h-[2.5px] w-full" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              {category.name}
            </span>
            <h3 className="mt-1 truncate font-serif text-lg font-bold text-foreground group-hover:text-primary transition-colors">
              {subject.name}
            </h3>
          </div>
          <ShelfActionsMenu
            subject={subject}
            tone="surface"
            onOpenShelf={onOpenShelf}
            onEdit={() => setEditOpen(true)}
            onShare={() => setShareOpen(true)}
            onRequestDelete={() => setDeleteOpen(true)}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
          <span>
            <strong className="text-foreground font-semibold">{itemCount}</strong>{" "}
            {filterBadgeWord(typeFilter, itemCount).toLowerCase()}
          </span>
          <span>
            <strong className="text-foreground font-semibold">{chapterCount}</strong> chapters
          </span>
          {subject.exam_date && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3 text-primary" />
              {formatExamShort(subject.exam_date)}
            </span>
          )}
        </div>

        <div className="mt-auto pt-5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">Shelf progress</span>
            <span className="font-mono font-semibold text-primary tabular-nums">{percent}%</span>
          </div>
          <Progress
            value={percent}
            className="h-1.5 [&>div]:bg-[linear-gradient(90deg,#06b6d4_0%,#6366f1_52%,#ec4899_100%)]"
          />
        </div>
      </div>

      <div onClick={(e) => e.stopPropagation()}>
        <SubjectModals
          subject={subject}
          editOpen={editOpen}
          setEditOpen={setEditOpen}
          shareOpen={shareOpen}
          setShareOpen={setShareOpen}
          deleteOpen={deleteOpen}
          setDeleteOpen={setDeleteOpen}
          onDelete={onDelete}
        />
      </div>
    </article>
  );
}

interface ListShelfRowProps {
  subject: Subject;
  itemCount: number;
  typeFilter: VaultTypeFilter;
  chapterCount: number;
  percent: number;
  onOpenShelf: () => void;
  onDelete: () => Promise<void> | void;
}

function ListShelfRow({
  subject,
  itemCount,
  typeFilter,
  chapterCount,
  percent,
  onOpenShelf,
  onDelete,
}: ListShelfRowProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <tr onClick={onOpenShelf} className="group cursor-pointer transition-colors hover:bg-muted/40">
      <td className="py-3.5 pl-5 pr-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="h-2.5 w-2.5 rounded-xs shrink-0"
            style={{ backgroundColor: subject.color || "#2563EB" }}
            aria-hidden="true"
          />
          <span className="truncate font-serif text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
            {subject.name}
          </span>
        </div>
      </td>
      <td className="py-3.5 px-3 font-mono text-xs text-foreground tabular-nums">
        {itemCount}{" "}
        <span className="text-muted-foreground text-[10px]">
          {filterBadgeWord(typeFilter, itemCount).toLowerCase()}
        </span>
      </td>
      <td className="py-3.5 px-3 font-mono text-xs text-muted-foreground tabular-nums hidden sm:table-cell">
        {chapterCount}
      </td>
      <td className="py-3.5 px-3 hidden md:table-cell">
        <div className="flex items-center gap-2.5 max-w-[140px]">
          <Progress
            value={percent}
            className="h-1.5 flex-1 [&>div]:bg-[linear-gradient(90deg,#06b6d4_0%,#6366f1_52%,#ec4899_100%)]"
          />
          <span className="font-mono text-[11px] font-semibold text-primary tabular-nums w-8 text-right">
            {percent}%
          </span>
        </div>
      </td>
      <td className="py-3.5 px-3 font-mono text-xs text-muted-foreground tabular-nums hidden sm:table-cell">
        {formatExamShort(subject.exam_date)}
      </td>
      <td className="py-3.5 pl-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
        <div className="inline-flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onOpenShelf();
            }}
            className="h-7 px-2 text-xs text-primary"
          >
            Open
          </Button>
          <ShelfActionsMenu
            subject={subject}
            tone="surface"
            onOpenShelf={onOpenShelf}
            onEdit={() => setEditOpen(true)}
            onShare={() => setShareOpen(true)}
            onRequestDelete={() => setDeleteOpen(true)}
          />
        </div>

        <SubjectModals
          subject={subject}
          editOpen={editOpen}
          setEditOpen={setEditOpen}
          shareOpen={shareOpen}
          setShareOpen={setShareOpen}
          deleteOpen={deleteOpen}
          setDeleteOpen={setDeleteOpen}
          onDelete={onDelete}
        />
      </td>
    </tr>
  );
}
