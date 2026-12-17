import { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AddSubjectDialog } from "@/components/AddSubjectDialog";
import { SubjectCard } from "@/components/MaterialCard";
import { ContinueStudyingCard } from "@/components/ContinueStudyingCard";
import { OnboardingChecklistCard } from "@/components/OnboardingChecklistCard";
import { ExamCountdownCard } from "@/components/ExamCountdownCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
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
  useCreateSubject,
  useCreateMaterial,
} from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useSharedWithMe } from "@/lib/shares";
import { STARTER_PACK, updateOnboardingStep } from "@/lib/onboarding";
import { toast } from "sonner";
import {
  Plus,
  Sun,
  Sunset,
  Moon,
  Coffee,
  LayoutGrid,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Sparkles,
  ArrowUpDown,
  FileText,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Scholar Workspace — Atheneum" },
      {
        name: "description",
        content:
          "Track subjects, lecture progress, and Atelier PDF manuscripts in Atheneum, saved locally on your PC.",
      },
      { property: "og:title", content: "Scholar Workspace — Atheneum" },
      {
        property: "og:description",
        content: "Subjects, progress, and manuscripts gathered in one Atelier workspace.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const [sortMode, setSortMode] = useState<SubjectSortMode>("recent");
  const subjects = useSubjects(sortMode);
  const materials = useAllMaterials();
  const removeSubject = useDeleteSubject();
  const createSubject = useCreateSubject();
  const createMaterial = useCreateMaterial();
  const { displayName, userId } = useUserProfile();

  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [isSeedingStarter, setIsSeedingStarter] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollLeft(scrollLeft > 8);
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    checkScroll();
    el.addEventListener("scroll", checkScroll, { passive: true });
    window.addEventListener("resize", checkScroll);
    return () => {
      el.removeEventListener("scroll", checkScroll);
      window.removeEventListener("resize", checkScroll);
    };
  }, [checkScroll, subjects.data]);

  const handleScroll = (direction: "left" | "right") => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollAmount = 340;
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
  };

  // Time-of-day dynamic scholarly greeting
  const { greeting, TimeIcon, timeColor, period, promptMessage } = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      return {
        greeting: "Good Morning",
        TimeIcon: Sun,
        timeColor: "text-primary",
        period: "Morning Reading",
        promptMessage:
          "Your PC study vault is ready. Focus on morning lectures, primary manuscripts, and syllabus milestones.",
      };
    }
    if (hour >= 12 && hour < 17) {
      return {
        greeting: "Good Afternoon",
        TimeIcon: Sunset,
        timeColor: "text-primary",
        period: "Midday Seminar",
        promptMessage:
          "Maintain your reading cadence across course playlists and keep marginalia synced directly on your computer.",
      };
    }
    if (hour >= 17 && hour < 22) {
      return {
        greeting: "Good Evening",
        TimeIcon: Moon,
        timeColor: "text-primary",
        period: "Evening Colloquium",
        promptMessage:
          "Review completed lecture milestones, test your recall with quizzes, and annotate key PDFs for tomorrow.",
      };
    }
    return {
      greeting: "Late Night Focus",
      TimeIcon: Coffee,
      timeColor: "text-primary",
      period: "Nocturnal Reading Room",
      promptMessage:
        "Quiet midnight concentration. Annotate manuscripts calmly with your progress stored locally on this PC.",
    };
  }, []);

  const all = materials.data ?? [];
  const subjectList = subjects.data ?? [];
  const overall = subjectProgress(all);

  const handleLoadStarterPack = async () => {
    setIsSeedingStarter(true);
    try {
      for (const pack of STARTER_PACK) {
        const newSubject = await createSubject.mutateAsync({
          name: pack.name,
          description: pack.description,
          color: pack.color,
        });

        for (const mat of pack.materials) {
          await createMaterial.mutateAsync({
            subject_id: newSubject.id,
            title: mat.title,
            kind: mat.kind,
            url: `https://www.youtube.com/watch?v=${mat.youtube_id}`,
            youtube_id: mat.youtube_id,
            duration_seconds: mat.duration_seconds,
            notes: mat.notes,
          });
        }
      }

      updateOnboardingStep("subjectCreated", true, userId || undefined);
      updateOnboardingStep("materialAdded", true, userId || undefined);

      toast.success("Starter curriculum loaded onto your PC vault.");
    } catch (err) {
      console.error(err);
      toast.error("Could not load starter pack. Please try creating a subject manually.");
    } finally {
      setIsSeedingStarter(false);
    }
  };

  return (
    <AppShell>
      {/* 1. Scholar Hero Dashboard Banner */}
      <section className="mb-8 relative overflow-hidden rounded-2xl border border-border/80 bg-card p-5 sm:p-7">
        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-serif text-primary font-semibold">Atheneum Atelier</span>
              <span className="text-muted-foreground/50">·</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <TimeIcon className={`h-3.5 w-3.5 ${timeColor}`} />
                <span>{period}</span>
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] text-muted-foreground tabular-nums">
              <span>{subjectList.length} SUBJECTS</span>
              <span>·</span>
              <span>{all.length} STUDY ITEMS</span>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
            {/* Left Column: Greeting & Overall Progress */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-4 min-w-0">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  {greeting}, <span className="text-primary">{displayName}</span>
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed font-body">
                  {promptMessage}
                </p>
              </div>

              <div className="rounded-xl border border-border/70 bg-background/60 p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-serif font-semibold text-foreground flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="truncate">Overall Syllabus Completion</span>
                  </span>
                  <span className="font-mono text-primary font-bold text-sm shrink-0 ml-2 tabular-nums">
                    {overall.percent}%
                  </span>
                </div>
                <Progress value={overall.percent} className="h-2" />
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground mt-2 font-mono tabular-nums">
                  <span>
                    {overall.watched} OF {overall.total} MATERIALS COMPLETED
                  </span>
                  <span>{subjectList.length} SUBJECTS</span>
                </div>
              </div>
            </div>

            {/* Right Column: Exam Countdown & Quick Reader Entry */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 w-full min-w-0">
              <ExamCountdownCard />
              <div className="flex items-center gap-2">
                <Button asChild size="sm" className="flex-1 h-9 text-xs gap-1.5">
                  <Link
                    to="/viewer"
                    search={{
                      path: undefined,
                      url: undefined,
                      name: undefined,
                      subjectId: undefined,
                      token: undefined,
                    }}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Open Atelier PDF Reader</span>
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAddSubjectOpen(true)}
                  className="h-9 text-xs gap-1.5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Subject</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. First-Run Onboarding Checklist */}
      <OnboardingChecklistCard
        hasSubjects={subjectList.length > 0}
        hasMaterials={all.length > 0}
        onOpenAddSubject={() => setAddSubjectOpen(true)}
        userId={userId || undefined}
      />

      {/* 3. Prominent "Continue where you left off" Card */}
      <ContinueStudyingCard subjects={subjectList} materials={all} />

      {/* 4. Subject Curricula Carousel & Sort Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary border border-primary/20">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="font-serif font-bold text-lg text-foreground tracking-tight leading-none">
              Your Subject Curricula
            </h2>
            <span className="text-[11px] text-muted-foreground font-body tabular-nums">
              {subjectList.length} active courses and reading lists
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
            <Link to="/viewer">
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Open Atelier PDF</span>
            </Link>
          </Button>

          <Select value={sortMode} onValueChange={(v) => setSortMode(v as SubjectSortMode)}>
            <SelectTrigger className="h-8 w-[142px] text-xs bg-card border-border/80">
              <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
              <SelectValue placeholder="Sort subjects" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">Recent Activity</SelectItem>
              <SelectItem value="exam">Exam Date</SelectItem>
              <SelectItem value="alphabetical">Title (A–Z)</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleScroll("left")}
              disabled={!canScrollLeft}
              className="h-8 w-8 rounded-lg disabled:opacity-30 border-border/80 bg-card"
              aria-label="Scroll subjects left"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={() => handleScroll("right")}
              disabled={!canScrollRight}
              className="h-8 w-8 rounded-lg disabled:opacity-30 border-border/80 bg-card"
              aria-label="Scroll subjects right"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {subjects.isLoading ? (
        <div className="flex gap-4 overflow-x-hidden py-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton
              key={i}
              className="h-48 w-[280px] sm:w-[320px] shrink-0 rounded-xl flex-none"
            />
          ))}
        </div>
      ) : subjectList.length === 0 ? (
        /* Empty State with 1-Click Academic Starter Pack */
        <div className="rounded-xl border border-dashed border-border/80 bg-card/60 p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-4">
            <LayoutGrid className="h-6 w-6" />
          </div>
          <h3 className="font-serif font-bold text-xl text-foreground">
            Your Academic Library is Empty
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground leading-relaxed">
            Begin by organizing your university subjects, YouTube course playlists, and PDF
            manuscripts on your PC. Or load our sample curriculum with one click.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              onClick={handleLoadStarterPack}
              disabled={isSeedingStarter}
              className="gap-2 font-medium"
            >
              <Sparkles className="h-4 w-4" />
              <span>{isSeedingStarter ? "Loading Pack…" : "Load Academic Starter Pack"}</span>
            </Button>
            <AddSubjectDialog
              open={addSubjectOpen}
              onOpenChange={setAddSubjectOpen}
              trigger={
                <Button variant="outline">
                  <Plus className="mr-2 h-4 w-4" /> Create Custom Subject
                </Button>
              }
            />
          </div>
        </div>
      ) : (
        <div className="relative group/carousel -mx-4 px-4 sm:-mx-6 sm:px-6">
          {/* Edge fade indicators */}
          <div
            className={`pointer-events-none absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-background to-transparent z-20 transition-opacity duration-300 ${
              canScrollLeft ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            className={`pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background to-transparent z-20 transition-opacity duration-300 ${
              canScrollRight ? "opacity-100" : "opacity-0"
            }`}
          />

          {/* Left-to-Right Horizontal Scroll Track */}
          <div
            ref={scrollContainerRef}
            className="flex gap-4 sm:gap-5 overflow-x-auto pb-4 pt-1 px-1 scroll-smooth snap-x snap-mandatory focus:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none"
            style={{
              scrollbarWidth: "thin",
              WebkitOverflowScrolling: "touch",
            }}
          >
            {subjectList.map((subject) => {
              const progress = subjectProgress(all.filter((m) => m.subject_id === subject.id));
              return (
                <div
                  key={subject.id}
                  className="w-[280px] sm:w-[320px] shrink-0 snap-start flex-none"
                >
                  <SubjectCard
                    id={subject.id}
                    name={subject.name}
                    description={subject.description}
                    color={subject.color}
                    done={progress.watched}
                    total={progress.total}
                    percent={progress.percent}
                    onDelete={async () => {
                      await removeSubject.mutateAsync(subject.id);
                      toast.success("Subject deleted");
                    }}
                  />
                </div>
              );
            })}

            {/* Quick Add Subject Tile Card */}
            <div className="w-[220px] sm:w-[260px] shrink-0 snap-start flex-none">
              <AddSubjectDialog
                open={addSubjectOpen}
                onOpenChange={setAddSubjectOpen}
                trigger={
                  <button
                    type="button"
                    className="h-full min-h-[185px] w-full rounded-xl border border-dashed border-border/80 bg-card/40 hover:bg-card hover:border-primary/50 flex flex-col items-center justify-center p-6 text-center transition-all group/add cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 group-hover/add:bg-primary group-hover/add:text-primary-foreground transition-all duration-200 mb-3">
                      <Plus className="h-5 w-5" />
                    </div>
                    <span className="font-serif font-bold text-sm text-foreground group-hover/add:text-primary transition-colors">
                      New Subject
                    </span>
                    <span className="text-[11px] text-muted-foreground mt-1 font-body">
                      Add course or reading list
                    </span>
                  </button>
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. Shared with me section */}
      <SharedWithMeSection />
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
    <section className="mt-10 mb-6 border-t pt-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary border border-primary/20">
            <BookOpen className="h-3.5 w-3.5" />
          </div>
          <div>
            <h2 className="font-serif font-bold text-lg text-foreground tracking-tight leading-none">
              Shared with Me
            </h2>
            <span className="text-[11px] text-muted-foreground font-body tabular-nums">
              {sharedItems.length} courses and documents shared with you
            </span>
          </div>
        </div>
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
              className="group block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50"
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <span
                  className="h-2.5 w-2.5 rounded-full mt-1 shrink-0"
                  style={{ backgroundColor: item.color || "#2563EB" }}
                />
                <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                  {item.share.role}
                  {item.share.can_edit ? " · Edit" : ""}
                  {item.share.can_download ? " · Download" : ""}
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

              <div className="mt-4 pt-3 border-t flex items-center justify-between text-[11px] text-muted-foreground">
                <span>By {item.ownerName || "Scholar"}</span>
                <span className="uppercase text-[10px] font-mono font-medium tracking-wider text-primary">
                  {item.resourceType}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
