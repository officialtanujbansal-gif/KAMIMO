import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { BackButton } from "@/components/BackButton";
import { AddSubjectDialog } from "@/components/AddSubjectDialog";
import { LibraryBackdrop } from "@/components/LibraryBackdrop";
import {
  VaultBookcaseI2,
  materialMatchesFilter,
  type VaultTypeFilter,
  type VaultViewMode,
} from "@/components/VaultBookcaseI2";
import { ContinueStudyingCard } from "@/components/ContinueStudyingCard";
import { OnboardingChecklistCard } from "@/components/OnboardingChecklistCard";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  subjectProgress,
  type SubjectSortMode,
  useAllMaterials,
  useDeleteSubject,
  useSubjects,
} from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useSharedWithMe } from "@/lib/shares";
import { cn } from "@/lib/utils";
import { ArrowUpDown, BookOpen, LayoutGrid, Library, List, Plus } from "lucide-react";

const DASHBOARD_VIEW_STORAGE_KEY = "atheneum_dashboard_view";

function loadInitialViewMode(): VaultViewMode {
  if (typeof window === "undefined") return "bookshelf";
  try {
    const saved = window.localStorage.getItem(DASHBOARD_VIEW_STORAGE_KEY);
    if (saved === "bookshelf" || saved === "grid" || saved === "list") return saved;
  } catch {
    // ignore storage errors
  }
  return "bookshelf";
}

export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Library Vault — Kamimo" },
      {
        name: "description",
        content:
          "Browse your subjects as real wooden library shelves, open PDFs directly in the viewer, and explore YouTube playlists as VHS sleeves.",
      },
      { property: "og:title", content: "Library Vault — Kamimo" },
      {
        property: "og:description",
        content:
          "Full physical wooden library archive with shelves, binders, playlists, and notes.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const [sortMode, setSortMode] = useState<SubjectSortMode>("recent");
  const [viewMode, setViewMode] = useState<VaultViewMode>(loadInitialViewMode);
  const [typeFilter, setTypeFilter] = useState<VaultTypeFilter>("all");
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);

  const subjects = useSubjects(sortMode);
  const materials = useAllMaterials();
  const removeSubject = useDeleteSubject();
  const { userId } = useUserProfile();

  useEffect(() => {
    try {
      window.localStorage.setItem(DASHBOARD_VIEW_STORAGE_KEY, viewMode);
    } catch {
      // ignore storage errors
    }
  }, [viewMode]);

  const all = useMemo(() => materials.data ?? [], [materials.data]);
  const subjectList = subjects.data ?? [];
  const overall = subjectProgress(all);

  const filterCounts = useMemo(
    () => ({
      all: all.length,
      pdfs: all.filter((m) => materialMatchesFilter(m, "pdfs")).length,
      playlists: all.filter((m) => materialMatchesFilter(m, "playlists")).length,
      notes: all.filter((m) => materialMatchesFilter(m, "notes")).length,
    }),
    [all],
  );

  const filterOptions: Array<{ id: VaultTypeFilter; label: string; count: number }> = [
    { id: "all", label: "All", count: filterCounts.all },
    { id: "pdfs", label: "PDFs", count: filterCounts.pdfs },
    { id: "playlists", label: "YouTube Playlists", count: filterCounts.playlists },
    { id: "notes", label: "Notes", count: filterCounts.notes },
  ];

  return (
    <AppShell variant="fullbleed">
      <div className="comic-vault relative min-h-[calc(100vh-3.5rem)] w-full text-[#f8f3e8]">
        {/* Full-bleed illustrated rainy-window library room backdrop */}
        <LibraryBackdrop />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Complete Library Vault Archive — opens directly onto the Physical Archive */}
          <section
            id="library-vault-archive"
            aria-label="Library Vault Physical Archive"
            className="w-full"
          >
            {/* Back to Study Room navigation */}
            <div className="mb-3">
              <BackButton
                label="Back to Study Room"
                to="/home"
                className="comic-caption-box-subtle mb-0 px-3 py-1.5 text-[11px] hover:brightness-105"
              />
            </div>

            {/* Heading Row — classic Library Vault title retained */}
            <div className="flex flex-wrap items-end justify-between gap-4 mb-4 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              <div className="min-w-0">
                <h1 className="vault-classic-title font-mono text-xl sm:text-2xl font-bold uppercase tracking-[0.08em] text-[#fdf7ec] leading-tight">
                  Library Vault · Physical Archive
                </h1>
                <p className="vault-classic-title mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#e7dcc5]/90 tabular-nums">
                  {all.length} {all.length === 1 ? "material" : "materials"} · {subjectList.length}{" "}
                  {subjectList.length === 1 ? "shelf collection" : "shelf collections"}
                  {all.length > 0 ? ` · ${overall.percent}% stamped read` : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setAddSubjectOpen(true)}
                className="comic-caption-box inline-flex h-10 items-center gap-2 px-4 text-xs cursor-pointer shrink-0 transition-transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                <span>Add to Shelf</span>
              </button>
            </div>

            {/* Live View / Type Filter / Sort Toolbar harmonized with warm library wood */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e8cfa0]/25 bg-[#19121e]/82 p-2.5 backdrop-blur-md shadow-[0_14px_34px_-18px_rgba(0,0,0,0.85)]">
              <div className="flex flex-wrap items-center gap-2">
                {/* View Mode Toggle: Bookshelf / Grid / List */}
                <div
                  role="group"
                  aria-label="Shelf view mode"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-black/35 p-1"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("bookshelf")}
                    aria-pressed={viewMode === "bookshelf"}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.06em] transition-colors cursor-pointer",
                      viewMode === "bookshelf"
                        ? "i2-mode-active text-white"
                        : "border border-transparent text-[#d6cab8]/85 hover:text-white hover:bg-white/10",
                    )}
                  >
                    <Library className="h-3.5 w-3.5" />
                    <span>Physical Bookshelf</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    aria-pressed={viewMode === "grid"}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer",
                      viewMode === "grid"
                        ? "i2-mode-active text-white"
                        : "border border-transparent text-[#d6cab8]/85 hover:text-white hover:bg-white/10",
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    aria-pressed={viewMode === "list"}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] transition-colors cursor-pointer",
                      viewMode === "list"
                        ? "i2-mode-active text-white"
                        : "border border-transparent text-[#d6cab8]/85 hover:text-white hover:bg-white/10",
                    )}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>List</span>
                  </button>
                </div>

                <span className="hidden xl:block h-5 w-px bg-white/15" aria-hidden="true" />

                {/* Type Filters */}
                <div
                  role="group"
                  aria-label="Filter materials by type"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {filterOptions.map((opt) => {
                    const active = typeFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTypeFilter(opt.id)}
                        aria-pressed={active}
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-[3px] border px-2.5 text-[10.5px] transition-all cursor-pointer tabular-nums",
                          active
                            ? "comic-caption-box-subtle text-[#120e08]"
                            : "border-white/20 bg-black/35 text-[#fef3c7]/90 hover:text-white hover:border-[#fde047]/65",
                        )}
                      >
                        <span>{opt.label}</span>
                        <span className="opacity-80">[{opt.count}]</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort Dropdown */}
              <div className="shrink-0">
                <Select value={sortMode} onValueChange={(v) => setSortMode(v as SubjectSortMode)}>
                  <SelectTrigger className="h-8 w-[176px] text-xs bg-black/45 border-[#fde047]/35 text-[#fef9c3]">
                    <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-[#fde047] shrink-0" />
                    <SelectValue placeholder="Sort shelves" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="recent">Sort: Shelf Order</SelectItem>
                    <SelectItem value="exam">Sort: Exam Date</SelectItem>
                    <SelectItem value="alphabetical">Sort: Title (A–Z)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Full Illustrated SVG Wooden Bookcase / Grid / List */}
            {subjects.isLoading ? (
              <div className="i2-bookcase-shell rounded-[16px] p-4 sm:p-5">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[0, 1].map((i) => (
                    <Skeleton key={i} className="h-[250px] w-full rounded-md bg-white/10" />
                  ))}
                </div>
              </div>
            ) : (
              <VaultBookcaseI2
                subjects={subjectList}
                allMaterials={all}
                typeFilter={typeFilter}
                viewMode={viewMode}
                onAddSubject={() => setAddSubjectOpen(true)}
                onDeleteSubject={async (id) => {
                  await removeSubject.mutateAsync(id);
                }}
              />
            )}
          </section>

          {/* First-Run Checklist & Resume Book tucked cleanly beneath the bookcase */}
          <div className="mt-8 space-y-6">
            <OnboardingChecklistCard
              hasSubjects={subjectList.length > 0}
              hasMaterials={all.length > 0}
              onOpenAddSubject={() => setAddSubjectOpen(true)}
              userId={userId || undefined}
            />

            <ContinueStudyingCard subjects={subjectList} materials={all} />
          </div>

          {/* Shared with Me Shelf */}
          <SharedWithMeSection />
        </div>
      </div>

      {/* Controlled Add Subject Shelf Dialog */}
      <AddSubjectDialog open={addSubjectOpen} onOpenChange={setAddSubjectOpen} />
    </AppShell>
  );
}

function SharedWithMeSection() {
  const sharedQuery = useSharedWithMe();
  const sharedItems = sharedQuery.data ?? [];

  if (sharedItems.length === 0) {
    return null;
  }

  return (
    <section className="mt-14 mb-6 border-t border-white/15 pt-8">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <h2 className="comic-caption-box gap-2 px-3.5 py-1 text-base sm:text-lg leading-tight">
          <BookOpen className="h-4 w-4 shrink-0" />
          <span>Borrowed &amp; Shared Shelves...</span>
        </h2>
        <span className="comic-caption-box-subtle px-2.5 py-0.5 text-[11px] tabular-nums">
          {sharedItems.length} shared with you
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sharedItems.map((item) => {
          const isSubject = item.resourceType === "subject";
          const linkTarget = isSubject
            ? `/subjects/${item.resourceId}`
            : `/viewer?path=${encodeURIComponent(item.resourceId)}&name=${encodeURIComponent(item.title)}`;

          return (
            <Link
              key={item.share.id}
              to={linkTarget}
              className="atheneum-bento-card group block p-4"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <span
                  className="h-2.5 w-2.5 rounded-full mt-1 shrink-0"
                  style={{ backgroundColor: item.color || "#2563EB" }}
                />
                <span className="text-[11px] font-mono text-muted-foreground">
                  {item.share.role}
                  {item.share.can_edit ? " · Edit" : ""}
                </span>
              </div>

              <h3 className="font-serif font-semibold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
                {item.title}
              </h3>
              {item.description && (
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                  {item.description}
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>By {item.ownerName || "Scholar"}</span>
                <span className="font-mono text-primary">{item.resourceType}</span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
