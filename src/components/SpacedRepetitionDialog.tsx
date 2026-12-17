import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { reviewFlashcard, getFlashcards } from "@/lib/ai.functions";
import { toast } from "sonner";
import {
  RotateCcw,
  Sparkles,
  Layers,
  CheckCircle2,
  Calendar,
  Zap,
  ArrowRight,
  Brain,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface SpacedRepetitionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId?: string;
  materialId?: string;
}

export function SpacedRepetitionDialog({
  open,
  onOpenChange,
  subjectId,
  materialId,
}: SpacedRepetitionDialogProps) {
  const queryClient = useQueryClient();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["flashcards", subjectId, materialId],
    queryFn: async () => {
      try {
        const res = await getFlashcards({ data: { subjectId, materialId } });
        return res ?? { flashcards: [] };
      } catch (err) {
        console.warn("[getFlashcards] Note:", err);
        return { flashcards: [] };
      }
    },
    enabled: open,
  });

  const cards = data?.flashcards ?? [];
  const currentCard = cards[currentIndex];

  useEffect(() => {
    if (open) {
      setCurrentIndex(0);
      setFlipped(false);
      void refetch();
    }
  }, [open, refetch]);

  const reviewMutation = useMutation({
    mutationFn: async ({
      flashcardId,
      rating,
    }: {
      flashcardId: string;
      rating: "again" | "hard" | "good" | "easy";
    }) => {
      return await reviewFlashcard({ data: { flashcardId, rating } });
    },
    onSuccess: (_, vars) => {
      toast.success(
        vars.rating === "again" ? "Card marked for review soon" : `Card reviewed (${vars.rating})`,
      );
      setFlipped(false);
      if (currentIndex < cards.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        toast.success("Deck completed! Well done on your spaced study session.");
        void queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to record review");
    },
  });

  const progress = cards.length > 0 ? Math.round(((currentIndex + 1) / cards.length) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg border-border/80 shadow-2xl bg-background/95 backdrop-blur-md">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <Brain className="h-4 w-4" />
              </div>
              <DialogTitle className="font-serif text-xl">Spaced Repetition Review</DialogTitle>
            </div>
            {cards.length > 0 && (
              <Badge variant="outline" className="text-xs font-mono">
                {currentIndex + 1} / {cards.length}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Active recall using the Leitner/SM-2 spaced schedule (Again, Hard, Good, Easy).
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-muted-foreground gap-2">
            <RotateCcw className="h-6 w-6 animate-spin text-primary" />
            <p className="text-xs">Loading flashcards…</p>
          </div>
        ) : cards.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
              <Layers className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-foreground">No flashcards found yet</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Click <strong>"Make flashcards"</strong> on any study material or in the AthenAI tutor
              to generate cards automatically!
            </p>
          </div>
        ) : currentIndex >= cards.length ? (
          <div className="py-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="font-serif text-lg font-bold text-foreground">Session Complete!</h3>
              <p className="text-xs text-muted-foreground mt-1">
                You reviewed {cards.length} card{cards.length === 1 ? "" : "s"}. Your next review
                dates have been scheduled.
              </p>
            </div>
            <Button
              onClick={() => {
                setCurrentIndex(0);
                setFlipped(false);
              }}
              variant="outline"
              size="sm"
            >
              <RotateCcw className="mr-2 h-3.5 w-3.5" /> Review Again
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Progress value={progress} className="h-1.5" />

            {/* Flip Card Card Area */}
            <div
              onClick={() => setFlipped((prev) => !prev)}
              className={cn(
                "group relative min-h-[220px] rounded-xl border border-border/90 p-6 flex flex-col justify-between cursor-pointer transition-all duration-300 shadow-sm hover:shadow-md select-none",
                flipped ? "bg-card/90 border-primary/30" : "bg-muted/40 hover:bg-muted/60",
              )}
            >
              <div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-3">
                  <span className="font-semibold uppercase tracking-wider text-[10px]">
                    {flipped ? "Answer (Back)" : "Prompt / Question (Front)"}
                  </span>
                  <span className="text-[10px] text-primary group-hover:underline">
                    {flipped ? "Click to see prompt" : "Click to reveal answer"}
                  </span>
                </div>
                <div className="font-serif text-base sm:text-lg text-foreground leading-relaxed pt-2">
                  {flipped ? currentCard?.back : currentCard?.front}
                </div>
              </div>

              <div className="pt-4 border-t border-border/40 flex items-center justify-between text-[11px] text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary/70" />
                  <span>
                    Interval: <strong>{currentCard?.interval_days ?? 1}d</strong>
                  </span>
                </div>
                <span>Reps: {currentCard?.repetitions ?? 0}</span>
              </div>
            </div>

            {/* Repetition Rating Buttons: only enabled after flipped or anytime */}
            <div className="space-y-2">
              <p className="text-center text-[11px] text-muted-foreground">
                {flipped
                  ? "How well did you recall this answer?"
                  : "Flip the card to verify your recall, then rate your retention:"}
              </p>
              <div className="grid grid-cols-4 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    currentCard &&
                    reviewMutation.mutate({ flashcardId: currentCard.id, rating: "again" })
                  }
                  className="flex flex-col h-auto py-2 px-1 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 text-xs"
                >
                  <span className="font-bold text-rose-600 dark:text-rose-400">Again</span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">&lt; 1 day</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    currentCard &&
                    reviewMutation.mutate({ flashcardId: currentCard.id, rating: "hard" })
                  }
                  className="flex flex-col h-auto py-2 px-1 border-amber-500/30 hover:bg-amber-500/10 hover:text-amber-600 text-xs"
                >
                  <span className="font-bold text-amber-600 dark:text-amber-400">Hard</span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">
                    {Math.max(1, Math.round((currentCard?.interval_days || 1) * 1.2))}d
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    currentCard &&
                    reviewMutation.mutate({ flashcardId: currentCard.id, rating: "good" })
                  }
                  className="flex flex-col h-auto py-2 px-1 border-sky-500/30 hover:bg-sky-500/10 hover:text-sky-600 text-xs"
                >
                  <span className="font-bold text-sky-600 dark:text-sky-400">Good</span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">
                    {Math.round(
                      (currentCard?.interval_days || 1) * (Number(currentCard?.ease_factor) || 2.5),
                    )}
                    d
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={reviewMutation.isPending}
                  onClick={() =>
                    currentCard &&
                    reviewMutation.mutate({ flashcardId: currentCard.id, rating: "easy" })
                  }
                  className="flex flex-col h-auto py-2 px-1 border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-600 text-xs"
                >
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">Easy</span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">
                    {Math.round(
                      (currentCard?.interval_days || 1) *
                        (Number(currentCard?.ease_factor) || 2.5) *
                        1.3,
                    )}
                    d
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
