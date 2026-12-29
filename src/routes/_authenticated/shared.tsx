import { useState, useMemo, useEffect, useCallback } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  buildRetrieveShareUrl,
  getRetrievedSharedSubjects,
  lookupSharedSubject,
  addRetrievedSubject,
  removeRetrievedSubject,
  recordCollaboratorAccess,
  evaluateUserSubjectAccess,
  type SharedSubjectRecord,
} from "@/lib/sharedLibrary";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { subjectProgress } from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import { BackButton } from "@/components/BackButton";
import {
  BookOpen,
  Search,
  ArrowRight,
  Trash2,
  Copy,
  Loader2,
  MoreVertical,
  DownloadCloud,
} from "lucide-react";
import { toast } from "sonner";

interface SharedSearchParams {
  token?: string;
  retrieve?: string;
  code?: string;
  id?: string;
  subjectId?: string;
  pack?: string;
}

export const Route = createFileRoute("/_authenticated/shared")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SharedSearchParams => {
    return {
      token: typeof search.token === "string" ? search.token : undefined,
      retrieve: typeof search.retrieve === "string" ? search.retrieve : undefined,
      code: typeof search.code === "string" ? search.code : undefined,
      id: typeof search.id === "string" ? search.id : undefined,
      subjectId: typeof search.subjectId === "string" ? search.subjectId : undefined,
      pack: typeof search.pack === "string" ? search.pack : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Shared Library — Kamimo" },
      {
        name: "description",
        content:
          "Retrieve and study shared curricula, lecture playlists, and academic reading lists on your PC.",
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
          toast.error(
            "Subject not found. Paste the full minted share link or ask the owner for an updated link.",
          );
          return;
        }

        addRetrievedSubject(record);

        void recordCollaboratorAccess(record.id, {
          userId: user?.id,
          userName: displayName || user?.email?.split("@")[0] || "Peer Scholar",
          userEmail: user?.email || email,
        });

        refreshList();
        setRetrieveInput("");
        toast.success(`Saved "${record.name}" shared by ${record.ownerName} to your PC library.`);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Unable to retrieve subject. Please check the link and try again.",
        );
      } finally {
        setIsRetrieving(false);
      }
    },
    [retrieveInput, refreshList, user?.id, user?.email, email, displayName],
  );

  // Handle auto-retrieval from URL search params (passing full href so pack + code + token resolve together)
  useEffect(() => {
    const codeToRetrieve =
      searchParams.pack ||
      searchParams.code ||
      searchParams.retrieve ||
      searchParams.id ||
      searchParams.subjectId ||
      searchParams.token;
    if (codeToRetrieve) {
      const displayVal =
        searchParams.code ||
        searchParams.retrieve ||
        searchParams.id ||
        searchParams.subjectId ||
        "";
      if (displayVal) setRetrieveInput(displayVal);
      const lookupPayload = typeof window !== "undefined" ? window.location.href : codeToRetrieve;
      void handleRetrieveSubject(lookupPayload);
    }
  }, [
    searchParams.token,
    searchParams.retrieve,
    searchParams.code,
    searchParams.id,
    searchParams.subjectId,
    searchParams.pack,
    handleRetrieveSubject,
  ]);

  const handleRemoveSubject = (subjectId: string, name: string) => {
    removeRetrievedSubject(subjectId);
    refreshList();
    toast.info(`"${name}" removed from your Shared Library.`);
  };

  const handleCopyLink = async (subject: SharedSubjectRecord) => {
    const link = buildRetrieveShareUrl({
      record: subject,
      token: subject.shareToken,
    });
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Portable share link copied to clipboard!");
    } catch {
      toast.error("Failed to copy link");
    }
  };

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
      <BackButton label="Back to Library Vault" to="/dashboard" />
      {/* Header Banner */}
      <section className="atheneum-bento-card mb-6 overflow-hidden">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[2.5px] w-full" />
        <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
              Peer Study Packs
            </p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Shared Library
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground leading-relaxed">
              Retrieve and study shared curricula, lecture playlists, and reading materials. Saved
              shared subjects remain stored locally on your PC for quick reference.
            </p>
          </div>

          <span className="font-mono text-xs text-muted-foreground tabular-nums shrink-0">
            {retrievedList.length} saved {retrievedList.length === 1 ? "pack" : "packs"}
          </span>
        </div>
      </section>

      {/* Retrieve Shared Subject Box */}
      <section className="atheneum-bento-card mb-8 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/25">
            <DownloadCloud className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-serif font-semibold text-base text-foreground leading-tight">
              Retrieve Shared Subject
            </h2>
            <p className="text-xs text-muted-foreground">
              Paste a share link or subject code to add it to your local library.
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRetrieveSubject();
          }}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1">
            <Input
              id="retrieve-shared-subject-input"
              value={retrieveInput}
              onChange={(e) => setRetrieveInput(e.target.value)}
              placeholder="Paste Share Link or Subject Code (e.g. SHR-MAT123)"
              className="h-11 bg-background font-mono text-xs sm:text-sm pl-3 pr-8 border-border/80"
              disabled={isRetrieving}
            />
          </div>
          <Button
            type="submit"
            disabled={isRetrieving || !retrieveInput.trim()}
            className="atheneum-vault-btn h-11 px-6 rounded-full font-semibold text-xs sm:text-sm gap-2 shrink-0"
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
            placeholder="Search shared subjects, authors, or topics…"
            className="pl-9 h-10 bg-card border-border/80"
          />
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {categoriesList.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border ${
                selectedCategory === cat
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-card border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Shared Subjects Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/80 bg-card/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-3">
            <BookOpen className="h-6 w-6" />
          </div>
          <h3 className="font-serif font-semibold text-lg text-foreground">
            {retrievedList.length === 0
              ? "No retrieved shared subjects yet"
              : "No subjects match your search"}
          </h3>
          <p className="mt-1.5 text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
            {retrievedList.length === 0
              ? "Paste a share link or code in the field above to add shared courses and reading lists to your view."
              : "Try adjusting your search terms or category filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const category = inferSubjectCategory(item.name, item.description);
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
                  void navigate({
                    to: "/subjects/$subjectId",
                    params: { subjectId: item.id },
                    search: { shared: "1" },
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void navigate({
                      to: "/subjects/$subjectId",
                      params: { subjectId: item.id },
                      search: { shared: "1" },
                    });
                  }
                }}
                className="group relative flex flex-col justify-between overflow-hidden border-border/80 bg-card p-0 hover:border-primary/50 transition-colors cursor-pointer select-none"
              >
                <CardHeader className="p-5 pb-3">
                  <div className="flex items-center justify-between gap-2 mb-2 text-[11px] font-mono text-muted-foreground">
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color || "#2563EB" }}
                      />
                      <span className="truncate">{category.name}</span>
                      <span>·</span>
                      <span className="tabular-nums">{materialsCount} items</span>
                    </span>
                    <span
                      className={`uppercase text-[10px] font-semibold ${
                        access.isRevoked ? "text-destructive" : "text-primary"
                      }`}
                    >
                      {access.isRevoked ? "Revoked" : access.role}
                    </span>
                  </div>

                  <h3
                    className="font-serif font-semibold text-lg tracking-tight text-foreground group-hover:text-primary transition-colors line-clamp-1"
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

                  <p className="mt-2 text-[11px] text-muted-foreground">
                    Shared by{" "}
                    <strong className="text-foreground">{item.ownerName || "Scholar"}</strong>
                  </p>
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
                      <span className="text-[11px]">
                        {progress.watched} of {progress.total} items completed
                      </span>
                      <span className="font-semibold text-foreground">{progress.percent}%</span>
                    </div>
                    <Progress value={progress.percent} className="h-1.5" />
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs font-medium text-primary hover:text-primary px-2 gap-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        void navigate({
                          to: "/subjects/$subjectId",
                          params: { subjectId: item.id },
                          search: { shared: "1" },
                        });
                      }}
                    >
                      <span>Open Subject</span>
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
                          <DropdownMenuItem onClick={() => void handleCopyLink(item)}>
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
