import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useSubjects, useAllMaterials, subjectProgress } from "@/lib/atheneum";
import { Sparkles, BookOpen, Upload, ArrowRight, Sun, Moon, Sunset, Coffee } from "lucide-react";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { Link, useLocation } from "@tanstack/react-router";

const SCHOLAR_QUOTES = [
  {
    quote: "Study without desire spoils the memory, and it retains nothing that it takes in.",
    author: "Leonardo da Vinci",
  },
  {
    quote: "Live as if you were to die tomorrow. Learn as if you were to live forever.",
    author: "Mahatma Gandhi",
  },
  {
    quote: "The roots of education are bitter, but the fruit is sweet.",
    author: "Aristotle",
  },
  {
    quote: "A room without books is like a body without a soul.",
    author: "Cicero",
  },
  {
    quote: "To learn and never be filled is wisdom; to teach and never be weary is love.",
    author: "Confucius",
  },
];

// In-memory flag so the popup shows once per page load/restart when landing on the library
let hasShownForCurrentPageRun = false;

export function WelcomeDialog() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const { displayName: userDisplayName } = useUserProfile();
  const subjects = useSubjects();
  const materials = useAllMaterials();
  const [quoteIndex, setQuoteIndex] = useState(0);

  // Time-of-day greeting calculation
  const { timeGreeting, TimeIcon, timeColor, period } = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      return {
        timeGreeting: "Good morning",
        TimeIcon: Sun,
        timeColor: "text-primary",
        period: "Morning Reading",
      };
    }
    if (hour >= 12 && hour < 17) {
      return {
        timeGreeting: "Good afternoon",
        TimeIcon: Sunset,
        timeColor: "text-primary",
        period: "Afternoon Study",
      };
    }
    if (hour >= 17 && hour < 22) {
      return {
        timeGreeting: "Good evening",
        TimeIcon: Moon,
        timeColor: "text-primary",
        period: "Evening Session",
      };
    }
    return {
      timeGreeting: "Night study hours",
      TimeIcon: Coffee,
      timeColor: "text-primary",
      period: "Quiet Reading",
    };
  }, []);

  useEffect(() => {
    // Check if current route is the library/subject selection page (/dashboard)
    const isLibraryLanding = location.pathname === "/dashboard";
    if (!isLibraryLanding) {
      setOpen(false);
      return;
    }

    // Show on initial landing after page start/restart
    if (!hasShownForCurrentPageRun) {
      hasShownForCurrentPageRun = true;
      setQuoteIndex(Math.floor(Math.random() * SCHOLAR_QUOTES.length));
      const timer = setTimeout(() => {
        setOpen(true);
      }, 500);

      return () => clearTimeout(timer);
    }
    return undefined;
  }, [location.pathname]);

  const handleDismiss = () => {
    hasShownForCurrentPageRun = true;
    setOpen(false);
  };

  const allItems = materials.data ?? [];
  const overall = subjectProgress(allItems);
  const subjectList = subjects.data ?? [];

  const selectedQuote = SCHOLAR_QUOTES[quoteIndex] || SCHOLAR_QUOTES[0]!;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden border-border bg-card shadow-2xl">
        {/* Top atmospheric banner with BIG greeting */}
        <div className="relative bg-card p-5 sm:p-6 border-b border-border">
          <div className="space-y-2.5">
            {/* Small eyebrow & period indicator */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-primary">
                <span className="flex items-center justify-center shrink-0">
                  <AtheneumLogo size={16} />
                </span>
                <span>Kamimo Studies</span>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground">
                <TimeIcon className={`h-3.5 w-3.5 ${timeColor}`} />
                {period}
              </span>
            </div>

            {/* BIG Prominent Greeting Headline */}
            <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-foreground leading-[1.15]">
              {timeGreeting},<br />
              <span className="text-primary">{userDisplayName}</span>
            </h2>
          </div>

          {/* Small Inspiring Quote */}
          <div className="mt-3.5 rounded-lg bg-background/70 border border-border/60 p-3.5 text-[11px]">
            <div className="min-w-0">
              <p className="italic text-foreground/85 leading-relaxed font-serif">
                &ldquo;{selectedQuote.quote}&rdquo;
              </p>
              <p className="mt-1 text-right font-sans text-[10px] text-muted-foreground font-medium">
                — {selectedQuote.author}
              </p>
            </div>
          </div>
        </div>

        {/* Compact Middle Progress & Actions */}
        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Small Overall Progress */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span className="font-medium flex items-center gap-1 text-muted-foreground">
                <Sparkles className="h-3 w-3 text-primary" /> Study Progress
              </span>
              <span className="font-semibold text-primary">{overall.percent}%</span>
            </div>
            <Progress value={overall.percent} className="h-1.5" />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>
                {overall.watched} of {overall.total} chapters done
              </span>
              <span>
                {subjectList.length} {subjectList.length === 1 ? "book" : "books"}
              </span>
            </div>
          </div>

          {/* Small Quick Jump to Subjects */}
          {subjectList.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Your Subjects
              </p>
              <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                {subjectList.slice(0, 4).map((sub) => (
                  <Link
                    key={sub.id}
                    to="/subjects/$subjectId"
                    params={{ subjectId: sub.id }}
                    onClick={handleDismiss}
                    className="flex items-center gap-1.5 rounded-md border border-border/60 bg-card/60 p-1.5 text-left text-[11px] hover:bg-accent/40 transition-colors"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="truncate font-medium">{sub.name}</span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Small Quick Start Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-full text-[11px] h-7.5 justify-center px-2"
              onClick={handleDismiss}
            >
              <Link to="/documents">
                <BookOpen className="mr-1 h-3 w-3 text-primary" /> Library Vault
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="w-full text-[11px] h-7.5 justify-center px-2"
              onClick={handleDismiss}
            >
              <Link to="/documents/upload">
                <Upload className="mr-1 h-3 w-3" /> Import Files
              </Link>
            </Button>
          </div>
        </div>

        {/* Small Refined Footer */}
        <DialogFooter className="bg-muted/30 px-4 sm:px-5 py-2.5 border-t flex flex-row items-center justify-between sm:justify-between">
          <button
            type="button"
            className="text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            onClick={handleDismiss}
          >
            Dismiss
          </button>
          <Button size="sm" onClick={handleDismiss} className="h-7.5 px-3 text-xs gap-1">
            <span>Enter Library</span>
            <ArrowRight className="h-3 w-3" />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
