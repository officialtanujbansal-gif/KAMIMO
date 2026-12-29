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
import { getQuizzes, submitQuizScore, type QuizQuestion } from "@/lib/ai.functions";
import { toast } from "sonner";
import {
  FileQuestion,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  Trophy,
  ArrowRight,
  ListOrdered,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface QuizModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quizId?: string;
  subjectId?: string;
  materialId?: string;
}

export function QuizModal({ open, onOpenChange, quizId, subjectId, materialId }: QuizModalProps) {
  const queryClient = useQueryClient();
  const [selectedQuizId, setSelectedQuizId] = useState<string | undefined>(quizId);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submittedCurrent, setSubmittedCurrent] = useState(false);
  const [score, setScore] = useState(0);
  const [isFinished, setIsFinished] = useState(false);

  useEffect(() => {
    if (quizId) setSelectedQuizId(quizId);
  }, [quizId]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["quizzes", subjectId, materialId, selectedQuizId],
    queryFn: async () => {
      const res = await getQuizzes({
        data: {
          quizId: selectedQuizId,
          subjectId: selectedQuizId ? undefined : subjectId,
          materialId: selectedQuizId ? undefined : materialId,
        },
      });
      return res ?? { quizzes: [] };
    },
    enabled: open,
  });

  const quizzes = data?.quizzes ?? [];
  const activeQuiz =
    quizzes.find((q) => (selectedQuizId ? q.id === selectedQuizId : true)) || quizzes[0];
  const rawQuestions = (activeQuiz?.questions as unknown as QuizQuestion[]) || [];
  const questions: QuizQuestion[] = Array.isArray(rawQuestions) ? rawQuestions : [];
  const currentQuestion = questions[currentIndex];

  useEffect(() => {
    if (open) {
      setCurrentIndex(0);
      setSelectedOption(null);
      setSubmittedCurrent(false);
      setScore(0);
      setIsFinished(false);
    }
  }, [open, selectedQuizId]);

  const saveScoreMutation = useMutation({
    mutationFn: async ({
      id,
      finalScore,
      total,
    }: {
      id: string;
      finalScore: number;
      total: number;
    }) => {
      return await submitQuizScore({ data: { quizId: id, score: finalScore, total } });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    },
  });

  const handleSelectOption = (idx: number) => {
    if (submittedCurrent) return;
    setSelectedOption(idx);
  };

  const handleConfirmAnswer = () => {
    if (selectedOption === null || !currentQuestion) return;
    setSubmittedCurrent(true);

    const isCorrect = selectedOption === currentQuestion.correctIndex;
    const newScore = isCorrect ? score + 1 : score;
    if (isCorrect) setScore(newScore);

    if (currentIndex === questions.length - 1) {
      setIsFinished(true);
      if (activeQuiz) {
        saveScoreMutation.mutate({
          id: activeQuiz.id,
          finalScore: newScore,
          total: questions.length,
        });
      }
    }
  };

  const handleNext = () => {
    setSelectedOption(null);
    setSubmittedCurrent(false);
    setCurrentIndex((prev) => prev + 1);
  };

  const progress =
    questions.length > 0 ? Math.round(((currentIndex + 1) / questions.length) * 100) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl border-border/80 shadow-2xl bg-background/95 backdrop-blur-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <FileQuestion className="h-4 w-4" />
              </div>
              <DialogTitle className="font-serif text-xl line-clamp-1">
                {activeQuiz?.title || "Academic Quiz"}
              </DialogTitle>
            </div>
            {questions.length > 0 && !isFinished && (
              <Badge variant="outline" className="text-xs font-mono">
                {currentIndex + 1} / {questions.length}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Test your mastery with instant answer explanations and score tracking.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center text-muted-foreground gap-2">
            <RotateCcw className="h-6 w-6 animate-spin text-primary" />
            <p className="text-xs">Loading quiz questions…</p>
          </div>
        ) : isError ? (
          <div className="py-10 text-center space-y-3" role="alert">
            <div className="mx-auto h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center text-destructive">
              <XCircle className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-foreground">Could not load quiz questions</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              {error instanceof Error ? error.message : "Something went wrong loading this quiz."}
            </p>
            <Button size="sm" variant="outline" onClick={() => void refetch()} className="gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        ) : !activeQuiz || questions.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
              <HelpCircle className="h-6 w-6" />
            </div>
            <p className="text-sm font-medium text-foreground">No quiz found yet</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Click <strong>"Make 10 quiz questions"</strong> on any study material or in the Kamimo
              AI tutor to generate a new quiz!
            </p>
          </div>
        ) : isFinished ? (
          <div className="py-8 text-center space-y-4">
            <div className="mx-auto h-16 w-16 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center shadow-xs">
              <Trophy className="h-9 w-9" />
            </div>
            <div>
              <h3 className="font-serif text-2xl font-bold text-foreground">Quiz Finished!</h3>
              <p className="text-sm text-muted-foreground mt-1">
                You scored{" "}
                <strong className="text-foreground text-base">
                  {score} / {questions.length}
                </strong>{" "}
                ({Math.round((score / questions.length) * 100)}%)
              </p>
            </div>

            <div className="p-3 bg-muted/40 rounded-lg text-xs text-muted-foreground max-w-md mx-auto">
              {score >= questions.length * 0.8
                ? "Outstanding scholarly performance! You have demonstrated comprehensive command of these concepts."
                : score >= questions.length * 0.5
                  ? "Good foundational grasp. Review the explanations for incorrect questions and test yourself again."
                  : "Keep studying. Focus on your private notes and try creating targeted flashcards for this material."}
            </div>

            <Button
              onClick={() => {
                setCurrentIndex(0);
                setSelectedOption(null);
                setSubmittedCurrent(false);
                setScore(0);
                setIsFinished(false);
              }}
              variant="outline"
              size="sm"
            >
              <RotateCcw className="mr-2 h-3.5 w-3.5" /> Retake Quiz
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Progress value={progress} className="h-1.5" />

            <div className="rounded-xl border border-border/80 p-4 bg-card/60">
              <h3 className="font-serif text-base sm:text-lg font-semibold text-foreground leading-snug">
                {currentQuestion.question}
              </h3>
            </div>

            {/* Options */}
            <div className="space-y-2">
              {currentQuestion.options.map((opt, idx) => {
                const isSelected = selectedOption === idx;
                const isCorrect = idx === currentQuestion.correctIndex;
                let optStyle =
                  "border-border/80 bg-background/80 hover:bg-muted/60 text-foreground";

                if (submittedCurrent) {
                  if (isCorrect) {
                    optStyle =
                      "border-emerald-500/80 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium";
                  } else if (isSelected && !isCorrect) {
                    optStyle = "border-rose-500/80 bg-rose-500/10 text-rose-700 dark:text-rose-300";
                  }
                } else if (isSelected) {
                  optStyle = "border-primary bg-primary/10 text-primary font-medium";
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={submittedCurrent}
                    onClick={() => handleSelectOption(idx)}
                    className={cn(
                      "w-full text-left p-3 rounded-lg border text-xs sm:text-sm transition-all duration-200 flex items-start gap-2.5 cursor-pointer shadow-2xs",
                      optStyle,
                    )}
                  >
                    <span className="font-mono font-semibold text-xs shrink-0 mt-0.5">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span className="flex-1 leading-relaxed">{opt.replace(/^[A-D]\)\s*/, "")}</span>
                    {submittedCurrent && isCorrect && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    {submittedCurrent && isSelected && !isCorrect && (
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Explanation card after submit */}
            {submittedCurrent && (
              <div className="rounded-lg border border-border/80 bg-muted/40 p-3.5 space-y-1.5 animate-in fade-in duration-200">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <HelpCircle className="h-3.5 w-3.5 text-primary" />
                  <span>Scholarly Explanation:</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {currentQuestion.explanation}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-border/60">
              <span className="text-xs text-muted-foreground">
                Score: <strong>{score}</strong> / {currentIndex + (submittedCurrent ? 1 : 0)}
              </span>

              {!submittedCurrent ? (
                <Button
                  size="sm"
                  disabled={selectedOption === null}
                  title={selectedOption === null ? "Select an answer option first" : undefined}
                  onClick={handleConfirmAnswer}
                  className="gap-1.5"
                >
                  Confirm Answer
                </Button>
              ) : (
                <Button size="sm" onClick={handleNext} className="gap-1.5">
                  {currentIndex === questions.length - 1 ? "Finish Quiz" : "Next Question"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
