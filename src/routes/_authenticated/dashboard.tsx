import { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AddSubjectDialog } from "@/components/AddSubjectDialog";
import { SubjectCard } from "@/components/MaterialCard";
import { QuickResumeBanner } from "@/components/QuickResumeBanner";
import { DigitalClock } from "@/components/DigitalClock";
import { PomodoroTimer } from "@/components/PomodoroTimer";
import { ExamCountdownCard } from "@/components/ExamCountdownCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { subjectProgress, useAllMaterials, useDeleteSubject, useSubjects } from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { toast } from "sonner";
import {
  Plus,
  Sun,
  Sunset,
  Moon,
  Coffee,
  Sparkles,
  LayoutGrid,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Your Study Dashboard — Atheneum" },
      {
        name: "description",
        content:
          "Track subjects, lecture progress and reading in Atheneum, your personal study athenaeum.",
      },
      { property: "og:title", content: "Your Study Dashboard — Atheneum" },
      {
        property: "og:description",
        content: "Subjects, progress and materials gathered in one scholarly workspace.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const subjects = useSubjects();
  const materials = useAllMaterials();
  const removeSubject = useDeleteSubject();
  const { displayName } = useUserProfile();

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

  // Time-of-day dynamic greeting with Gen-Z vibe telemetry
  const { greeting, TimeIcon, timeColor, period, promptMessage, coordTag, stickerTag } =
    useMemo(() => {
      const hour = new Date().getHours();
      if (hour >= 5 && hour < 12) {
        return {
          greeting: "Rise & Grind, let's cook 👨‍🍳",
          TimeIcon: Sun,
          timeColor: "text-amber-500",
          period: "Morning Lock-In",
          coordTag: "SEC // 01-AM",
          stickerTag: "+1,000 AURA ⚡",
          promptMessage:
            "Your brain vault is primed. Let's stack those aura points and lock in on your morning reading. No cap.",
        };
      }
      if (hour >= 12 && hour < 17) {
        return {
          greeting: "Locked In Mode ⚡",
          TimeIcon: Sunset,
          timeColor: "text-orange-500",
          period: "Midday Grindset",
          coordTag: "SEC // 02-PM",
          stickerTag: "COOKING 🔥",
          promptMessage:
            "Midday slump? Not on our watch. Keep your lecture streak cooking across all study nodes.",
        };
      }
      if (hour >= 17 && hour < 22) {
        return {
          greeting: "No Cap Study Grind 🧠",
          TimeIcon: Moon,
          timeColor: "text-indigo-400",
          period: "Evening Flow State",
          coordTag: "SEC // 03-EVE",
          stickerTag: "MAIN CHARACTER 💅",
          promptMessage:
            "Main character energy tonight. Master your curricula and wrap up your notes before calling it.",
        };
      }
      return {
        greeting: "Late Night Flow State 🌙",
        TimeIcon: Coffee,
        timeColor: "text-violet-400",
        period: "Aura Farm Session",
        coordTag: "SEC // 04-NIGHT",
        stickerTag: "BIG BRAIN HOURS 👾",
        promptMessage:
          "Big brain hours detected. Quiet focus, zero distractions, pure academic weapon status.",
      };
    }, []);

  const all = materials.data ?? [];
  const overall = subjectProgress(all);

  return (
    <AppShell>
      <section className="mb-10 relative overflow-hidden rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs">
        {/* Subtle interior blueprint grid */}
        <div className="absolute inset-0 gridscape-bg-dense opacity-35 pointer-events-none" />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <span className="gridscape-coord text-[11px] text-primary font-semibold">
                [ {coordTag} // ATHENEUM-CORE ]
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground/80 shadow-2xs">
                <TimeIcon className={`h-3.5 w-3.5 ${timeColor}`} />
                <span>{period}</span>
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-2 gridscape-coord text-[10px] text-muted-foreground">
              <span>{subjects.data?.length ?? 0} ACTIVE SUBJECTS</span>
              <span>•</span>
              <span>{all.length} TOTAL NODES</span>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
            {/* Left Column: Greeting, Motivational Message & Mastery Progress Bar */}
            <div className="lg:col-span-5 xl:col-span-5 flex flex-col justify-between gap-4 min-w-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="inline-block transform -rotate-2 px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-400 text-black shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black uppercase tracking-wider">
                    {stickerTag}
                  </span>
                  <span className="inline-block transform rotate-1 px-2 py-0.5 rounded text-[10px] font-extrabold bg-pink-500 text-white shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black uppercase tracking-wider">
                    NO CAP 💅
                  </span>
                </div>
                <h1 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
                  {greeting}, <span className="text-primary">{displayName}</span>
                </h1>
                <p className="mt-2 text-xs sm:text-sm lg:text-base text-muted-foreground leading-relaxed font-body">
                  {promptMessage}
                </p>
              </div>

              {/* Gridscape Telemetry Progress Bar */}
              <div className="rounded-xl border border-border/70 bg-background/60 p-3.5 sm:p-4 backdrop-blur-xs shadow-2xs">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-subhead font-semibold text-foreground flex items-center gap-1.5 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">Curriculum Mastery (Its giving 4.0 GPA)</span>
                  </span>
                  <span className="gridscape-coord text-primary font-bold text-sm shrink-0 ml-2">
                    {overall.percent}% W
                  </span>
                </div>
                <Progress value={overall.percent} className="h-2" />
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] sm:text-[11px] text-muted-foreground mt-2 gridscape-coord">
                  <span>
                    {overall.done} / {overall.total} NODES COOKED
                  </span>
                  <span>ACROSS {subjects.data?.length ?? 0} CURRICULA</span>
                </div>
              </div>
            </div>

            {/* Right Column: Sleek Cohesive Control Cluster for Clock, Exam Countdown & Pomodoro */}
            <div
              id="hero-control-cluster"
              className="lg:col-span-7 xl:col-span-7 flex flex-col justify-between gap-2.5 w-full min-w-0"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full items-stretch">
                <DigitalClock />
                <ExamCountdownCard />
              </div>
              <PomodoroTimer />
            </div>
          </div>
        </div>
      </section>

      {/* Primary Quick Resume Banner */}
      <QuickResumeBanner subjects={subjects.data ?? []} materials={all} />

      {/* Subjects Card-Type Horizontal Strip Section */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary border border-primary/20">
            <LayoutGrid className="h-3.5 w-3.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading font-bold text-lg text-foreground tracking-tight leading-none">
                Subject Matrices
              </h2>
              <span className="inline-block transform -rotate-1 px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-400 text-black shadow-[1.5px_1.5px_0px_rgba(0,0,0,1)] border border-black uppercase">
                STUDY LORE 📚
              </span>
            </div>
            <span className="gridscape-coord text-[9px] text-muted-foreground">
              SCROLL // {subjects.data?.length ?? 0} ACTIVE CURRICULA
            </span>
          </div>
        </div>

        {/* Scroll Controls */}
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleScroll("left")}
            disabled={!canScrollLeft}
            className="h-8 w-8 rounded-lg lossless-press disabled:opacity-30 border-border/80 bg-card shadow-2xs"
            aria-label="Scroll subjects left"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => handleScroll("right")}
            disabled={!canScrollRight}
            className="h-8 w-8 rounded-lg lossless-press disabled:opacity-30 border-border/80 bg-card shadow-2xs"
            aria-label="Scroll subjects right"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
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
      ) : (subjects.data?.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-card/60 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-4">
            <LayoutGrid className="h-6 w-6" />
          </div>
          <h3 className="font-sans font-bold text-xl text-foreground">The matrix is empty</h3>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Begin by initializing your first subject, then organize YouTube courses, lectures, and
            documents within it.
          </p>
          <div className="mt-6">
            <AddSubjectDialog
              trigger={
                <Button className="lossless-press">
                  <Plus className="mr-2 h-4 w-4" /> Create a subject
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
            {subjects.data!.map((subject) => {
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
                    done={progress.done}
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

            {/* Quick Add Subject Tile Card at the end of the scroll track */}
            <div className="w-[220px] sm:w-[260px] shrink-0 snap-start flex-none">
              <AddSubjectDialog
                trigger={
                  <button
                    type="button"
                    className="lossless-card h-full min-h-[185px] w-full rounded-xl border border-dashed border-border/80 bg-card/40 hover:bg-card hover:border-primary/50 flex flex-col items-center justify-center p-6 text-center transition-all group/add cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 group-hover/add:bg-primary group-hover/add:text-primary-foreground group-hover/add:scale-110 transition-all duration-300 shadow-2xs mb-3">
                      <Plus className="h-5 w-5" />
                    </div>
                    <span className="font-sans font-bold text-sm text-foreground group-hover/add:text-primary transition-colors">
                      New Subject Matrix
                    </span>
                    <span className="gridscape-coord text-[9px] text-muted-foreground mt-1">
                      [ + INITIALIZE NODE ]
                    </span>
                  </button>
                }
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
