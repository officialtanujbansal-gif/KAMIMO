import { useState, useEffect } from "react";
import { CheckCircle2, Circle, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  getOnboardingState,
  updateOnboardingStep,
  STARTER_PACK,
  type OnboardingState,
} from "@/lib/onboarding";
import { useCreateSubject, useCreateMaterial } from "@/lib/atheneum";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { toast } from "sonner";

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
  const [isSeeding, setIsSeeding] = useState(false);

  const createSubject = useCreateSubject();
  const createMaterial = useCreateMaterial();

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
      title: "Create your first subject matrix",
      desc: "Organize coursework by topic, syllabus, or academic semester.",
      done: state.subjectCreated || hasSubjects,
      action: onOpenAddSubject,
      actionLabel: "Create Subject",
    },
    {
      id: "material",
      title: "Add a lecture video or reading",
      desc: "Save a YouTube lecture, course playlist, or research PDF.",
      done: state.materialAdded || hasMaterials,
      action: onOpenAddSubject,
      actionLabel: "Add Material",
    },
    {
      id: "ai",
      title: "Ask AthenAI your first study question",
      desc: "Try active recall: ask for a lecture summary, 10 quiz questions, or flashcards.",
      done: state.aiAsked,
      action: () => {
        openAiAssistant();
        const next = updateOnboardingStep("aiAsked", true, userId);
        setState(next);
      },
      actionLabel: "Open AthenAI",
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const progressPercent = Math.round((completedCount / steps.length) * 100);

  const handleDismiss = () => {
    const next = updateOnboardingStep("dismissed", true, userId);
    setState(next);
    toast.info("Onboarding checklist hidden. You can access guides from the menu anytime.");
  };

  const handleLoadStarterPack = async () => {
    setIsSeeding(true);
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

      updateOnboardingStep("subjectCreated", true, userId);
      updateOnboardingStep("materialAdded", true, userId);
      setState(getOnboardingState(userId));

      toast.success("Starter curriculum loaded onto your PC vault.");
    } catch (err) {
      console.error(err);
      toast.error("Could not load starter pack. Please try creating a subject manually.");
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="relative mb-8 overflow-hidden rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-serif font-semibold text-base sm:text-lg text-foreground tracking-tight">
              Scholarly Workspace Setup
            </span>
            <span className="text-muted-foreground/50">·</span>
            <span className="text-[11px] font-mono text-primary tabular-nums">
              {completedCount} OF {steps.length} COMPLETE
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 font-body">
            Complete these 3 foundational steps to unlock persistent lecture sync and AI recall.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!hasSubjects && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleLoadStarterPack()}
              disabled={isSeeding}
              className="text-xs h-8 gap-1.5 border-border bg-background hover:border-primary/50 font-medium cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>{isSeeding ? "Loading Curriculum…" : "Load Starter Pack"}</span>
            </Button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors cursor-pointer"
            title="Dismiss checklist"
            aria-label="Dismiss checklist"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mb-4">
        <Progress value={progressPercent} className="h-1.5" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {steps.map((step, idx) => (
          <div
            key={step.id}
            className={`p-3.5 rounded-lg border transition-colors ${
              step.done
                ? "bg-background/90 border-primary/30"
                : "bg-background/50 hover:bg-background/80 border-border"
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
                <p className="text-[11px] text-muted-foreground mt-1 leading-snug line-clamp-2">
                  {step.desc}
                </p>

                {!step.done && (
                  <div className="mt-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={step.action}
                      className="text-[11px] h-7 px-2.5 font-medium"
                    >
                      {step.actionLabel} →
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
