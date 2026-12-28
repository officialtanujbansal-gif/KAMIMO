import { useState, useEffect } from "react";
import { CheckCircle2, Circle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getOnboardingState, updateOnboardingStep, type OnboardingState } from "@/lib/onboarding";
import { openAiAssistant } from "@/lib/aiAssistantEvents";

interface OnboardingChecklistCardProps {
  hasSubjects: boolean;
  hasMaterials: boolean;
  onOpenAddSubject: () => void;
  userId?: string;
}

export function OnboardingChecklistCard({
  hasSubjects,
  hasMaterials,
  onOpenAddSubject,
  userId,
}: OnboardingChecklistCardProps) {
  const [state, setState] = useState<OnboardingState>(() => getOnboardingState(userId));

  useEffect(() => {
    if (hasSubjects && !state.subjectCreated) {
      const next = updateOnboardingStep("subjectCreated", true, userId);
      setState(next);
    }
    if (hasMaterials && !state.materialAdded) {
      const next = updateOnboardingStep("materialAdded", true, userId);
      setState(next);
    }
  }, [hasSubjects, hasMaterials, state.subjectCreated, state.materialAdded, userId]);

  if (state.dismissed) {
    return null;
  }

  const steps = [
    {
      id: "subject",
      title: "Bind your first subject book",
      desc: "Add a course or topic so it appears on your library shelf.",
      done: state.subjectCreated || hasSubjects,
      action: onOpenAddSubject,
      actionLabel: "Create Subject",
    },
    {
      id: "material",
      title: "Add a chapter inside the book",
      desc: "Upload a PDF, Word file, or paste a lecture link inside your subject.",
      done: state.materialAdded || hasMaterials,
      action: onOpenAddSubject,
      actionLabel: "Start a Book",
    },
    {
      id: "ai",
      title: "Explore AI Apps for studying",
      desc: "Quick-launch Gemini, ChatGPT, Claude, Perplexity, or NotebookLM with one click.",
      done: state.aiAsked,
      action: () => {
        openAiAssistant();
        const next = updateOnboardingStep("aiAsked", true, userId);
        setState(next);
      },
      actionLabel: "Open AI Apps",
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  if (completedCount === steps.length) {
    return null;
  }

  const handleDismiss = () => {
    const next = updateOnboardingStep("dismissed", true, userId);
    setState(next);
  };

  return (
    <div className="relative mb-8 rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-serif font-semibold text-base sm:text-lg text-foreground tracking-tight">
              Setting up your library
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-xs font-mono text-primary tabular-nums">
              {completedCount} of {steps.length} done
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 font-body">
            Your library starts empty so every book and chapter belongs to you.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors cursor-pointer shrink-0"
          title="Dismiss checklist"
          aria-label="Dismiss checklist"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-4">
        <Progress value={progressPercent} className="h-1.5" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {steps.map((step, idx) => (
          <div
            key={step.id}
            className={`p-3.5 rounded-lg border transition-colors ${
              step.done ? "bg-background/90 border-primary/30" : "bg-background/50 border-border"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <span
                  className={`text-xs font-semibold font-serif leading-tight block ${
                    step.done ? "line-through text-muted-foreground" : "text-foreground"
                  }`}
                >
                  {idx + 1}. {step.title}
                </span>
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug">{step.desc}</p>

                {!step.done && (
                  <div className="mt-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={step.action}
                      className="text-[11px] h-7 px-2.5 font-medium cursor-pointer"
                    >
                      {step.actionLabel}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
