import { useState, useMemo, useEffect, useCallback } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getRetrievedSharedSubjects,
  lookupSharedSubject,
  addRetrievedSubject,
  removeRetrievedSubject,
  recordCollaboratorAccess,
  evaluateUserSubjectAccess,
  generateShareCode,
  type SharedSubjectRecord,
} from "@/lib/sharedLibrary";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { subjectProgress } from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import { BackButton } from "@/components/BackButton";
import {
  Share2,
  BookOpen,
  Search,
  Shield,
  Layers,
  ArrowRight,
  Trash2,
  Copy,
  Loader2,
  CheckCircle2,
  MoreVertical,
  DownloadCloud,
  FileText,
} from "lucide-react";
import { toast } from "sonner";

interface SharedSearchParams {
  retrieve?: string;
  code?: string;
  id?: string;
  subjectId?: string;
}

export const Route = createFileRoute("/_authenticated/shared")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SharedSearchParams => {
    return {
      retrieve: typeof search.retrieve === "string" ? search.retrieve : undefined,
      code: typeof search.code === "string" ? search.code : undefined,
      id: typeof search.id === "string" ? search.id : undefined,
      subjectId: typeof search.subjectId === "string" ? search.subjectId : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Shared Library — Atheneum" },
      {
        name: "description",
        content:
          "Retrieve and study peer-shared curricula, lecture matrices, and academic materials.",
      },
    ],
  }),
  component: SharedLibraryPage,
});

function SharedLibraryPage() {
  const navigate = useNavigate();
  const searchParams = useSearch({ from: "/_authenticated/shared" });
  const { user } = useAuth();
  const { displayName, email } = useUserProfile();

  const [retrievedList, setRetrievedList] = useState<SharedSubjectRecord[]>([]);
  const [retrieveInput, setRetrieveInput] = useState("");
  const [isRetrieving, setIsRetrieving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const refreshList = useCallback(() => {
    setRetrievedList(getRetrievedSharedSubjects());
  }, []);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  const handleRetrieveSubject = useCallback(
    async (overrideInput?: string) => {
      const rawTarget = (overrideInput || retrieveInput).trim();
      if (!rawTarget) {
        toast.error("Please enter a valid share link, code, or subject ID");
        return;
      }

      setIsRetrieving(true);
      try {
        const record = await lookupSharedSubject(rawTarget);
        if (!record) {
          toast.error("Subject not found. Please verify the share link or code.");
          return;
        }

        addRetrievedSubject(record);

        // Record user as collaborator on this subject
        recordCollaboratorAccess(record.id, {
          userId: user?.id,
          userName: displayName || user?.email?.split("@")[0] || "Peer Scholar",
          userEmail: user?.email || email,
        });

        refreshList();
        setRetrieveInput("");
        toast.success(`Successfully retrieved "${record.name}" shared by ${record.ownerName}!`);
      } catch {
        toast.error("Unable to retrieve subject. Please check the link and try again.");
      } finally {
        setIsRetrieving(false);
      }
    },
    [retrieveInput, refreshList, user?.id, user?.email, email, displayName],
  );

  // Handle auto-retrieval from URL search params (e.g. ?retrieve=SHR-XYZ or ?code=XYZ)
  useEffect(() => {
    const codeToRetrieve =
      searchParams.retrieve || searchParams.code || searchParams.id || searchParams.subjectId;
    if (codeToRetrieve) {
      setRetrieveInput(codeToRetrieve);
      handleRetrieveSubject(codeToRetrieve);
    }
  }, [
    searchParams.retrieve,
    searchParams.code,
    searchParams.id,
    searchParams.subjectId,
    handleRetrieveSubject,
  ]);

  const handleRemoveSubject = (subjectId: string, name: string) => {
    removeRetrievedSubject(subjectId);
    refreshList();
    toast.info(`"${name}" removed from your Shared Library.`);
  };

  const handleCopyLink = async (subject: SharedSubjectRecord) => {
    const code = subject.shareCode || generateShareCode(subject.id);
    const link =
      typeof window !== "undefined"
        ? `${window.location.origin}/shared?retrieve=${code}`
        : `/shared?retrieve=${code}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Share link copied to clipboard!");
    } catch {
      toast.error("Failed to copy link");
    }
  };

  // Filter items
  const filteredItems = useMemo(() => {
    return retrievedList.filter((item) => {
      const category = inferSubjectCategory(item.name, item.description);
      if (selectedCategory !== "All" && category.name !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          (item.description && item.description.toLowerCase().includes(q)) ||
          item.ownerName.toLowerCase().includes(q) ||
          category.name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [retrievedList, selectedCategory, searchQuery]);

  const categoriesList = [
    "All",
    "Language",
    "Law",
    "Practice",
    "STEM",
    "Humanities",
    "Medicine",
    "General",
  ];

  return (
    <AppShell>
      <BackButton label="Back to Studies" fallback="/dashboard" />
      {/* Header Banner */}
      <section className="mb-6 relative overflow-hidden rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs">
        <div className="absolute inset-0 gridscape-bg-dense opacity-30 pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-2">
            <span className="gridscape-coord text-[11px] text-primary font-semibold">
              [ SEC // 05-COMMUNITY // ATHENEUM-SHARED ]
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <Share2 className="h-3 w-3" />
              <span>Peer Curricula & Matrices</span>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mt-2">
            <div>
              <h1 className="font-sans text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
                Shared Library
              </h1>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
                Retrieve and study external peer-shared curricula, lecture matrices, and academic
                materials. All retrieved content is kept in strictly read-only mode to preserve
                authorial integrity.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="gridscape-coord text-xs text-muted-foreground">
                {retrievedList.length} RETRIEVED MATRICES
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Prominent Retrieve Shared Subject Box */}
      <section className="mb-8 rounded-2xl border border-border/80 bg-card/90 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
            <DownloadCloud className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-sans font-bold text-base text-foreground leading-tight">
              Retrieve Shared Subject
            </h2>
            <p className="text-xs text-muted-foreground">
              Paste a Share Link or Subject ID to populate it in your Shared Library view.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRetrieveSubject();
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1">
            <Input
              id="retrieve-shared-subject-input"
              value={retrieveInput}
              onChange={(e) => setRetrieveInput(e.target.value)}
              placeholder="Paste Share Link or Subject ID (e.g. SHR-MAT123 or https://.../shared?retrieve=...)"
              className="h-11 bg-background font-mono text-xs sm:text-sm pl-3 pr-8 border-border/80"
              disabled={isRetrieving}
            />
          </div>
          <Button
            type="submit"
            disabled={isRetrieving || !retrieveInput.trim()}
            className="h-11 px-5 font-semibold text-xs sm:text-sm shadow-scholar gap-2 shrink-0 lossless-press"
          >
            {isRetrieving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Retrieving…</span>
              </>
            ) : (
              <>
                <span>Retrieve Subject</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </section>

      {/* Search and Category Filters */}
      <div className="mb-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search retrieved subjects, authors, or topics…"
            className="pl-9 h-10 bg-card border-border/80"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {categoriesList.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                selectedCategory === cat
                  ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                  : "bg-card border border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Shared Matrices Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-3">
            <BookOpen className="h-6 w-6" />
          </div>
          <h3 className="font-sans font-bold text-lg text-foreground">
            {retrievedList.length === 0
              ? "No retrieved shared subjects yet"
              : "No subjects match your search"}
          </h3>
          <p className="mt-1.5 text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
            {retrievedList.length === 0
              ? "Paste a share link or code in the field above to add external peer courses and lecture matrices to your view."
              : "Try adjusting your search terms or category filter to locate retrieved subjects."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const category = inferSubjectCategory(item.name, item.description);
            const CategoryIcon = category.Icon;
            const materialsCount = item.materials?.length ?? 0;
            const progress = subjectProgress(item.materials ?? []);

            const access = evaluateUserSubjectAccess(item, {
              id: user?.id,
              email: user?.email || email,
              displayName: displayName || undefined,
            });

            return (
              <Card
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  navigate({
                    to: "/subjects/$subjectId",
                    params: { subjectId: item.id },
                    search: { shared: "1" },
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate({
                      to: "/subjects/$subjectId",
                      params: { subjectId: item.id },
                      search: { shared: "1" },
                    });
                  }
                }}
                className="lossless-card group relative flex flex-col justify-between overflow-hidden border-border/80 bg-card p-0 shadow-xs hover:shadow-md transition-all cursor-pointer select-none"
              >
                {/* Accent Color Band */}
                <span
                  className="absolute inset-y-0 left-0 w-1.5 transition-all group-hover:w-2 z-10"
                  style={{ backgroundColor: item.color }}
                />

                <CardHeader className="p-5 pb-3">
                  {/* Top Distinct Owner & Access Role Badge */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300 shadow-2xs">
                      <Shield className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      <span>
                        Shared by{" "}
                        <strong className="font-semibold">{item.ownerName || "Scholar"}</strong>
                      </span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-mono font-semibold uppercase border ${
                        access.isRevoked
                          ? "bg-red-500/10 border-red-500/30 text-red-600"
                          : "bg-muted/60 border-border/80 text-muted-foreground"
                      }`}
                    >
                      {access.isRevoked ? "Revoked" : access.role}
                    </span>
                  </div>

                  {/* Category Pill */}
                  <div className="flex items-center gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium border ${category.badgeBg} ${category.badgeBorder} ${category.badgeText}`}
                    >
                      <CategoryIcon className="h-3 w-3" />
                      <span>{category.name}</span>
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {materialsCount} materials
                    </span>
                  </div>

                  <h3
                    className="font-sans font-bold text-lg tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-1"
                    title={item.name}
                  >
                    {item.name}
                  </h3>

                  {item.description ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground/60 italic">
                      No description provided
                    </p>
                  )}
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-3">
                  {/* Progress info */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="gridscape-coord text-[10px]">
                        {progress.done} OF {progress.total} LECTURES / DOCS
                      </span>
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {progress.percent}%
                      </span>
                    </div>
                    <Progress value={progress.percent} className="h-1.5" />
                  </div>

                  {/* Card Actions Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs font-medium text-primary hover:text-primary px-2 gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate({
                          to: "/subjects/$subjectId",
                          params: { subjectId: item.id },
                          search: { shared: "1" },
                        });
                      }}
                    >
                      <span>Study Matrix</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>

                    <div onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            aria-label={`Options for ${item.name}`}
                          >
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuItem onClick={() => handleCopyLink(item)}>
                            <Copy className="mr-2 h-4 w-4 text-muted-foreground" />
                            <span>Copy share link</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onClick={() => handleRemoveSubject(item.id, item.name)}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            <span>Remove from library</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
