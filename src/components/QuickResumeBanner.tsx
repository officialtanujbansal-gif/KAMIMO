import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { getRecentAccess } from "@/lib/sharedLibrary";
import type { Subject, Material } from "@/lib/atheneum";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import {
  Play,
  FileText,
  ListVideo,
  Sparkles,
  ArrowRight,
  Clock,
  BookOpen,
  CheckCircle2,
} from "lucide-react";

interface QuickResumeBannerProps {
  subjects: Subject[];
  materials: Material[];
}

export function QuickResumeBanner({ subjects, materials }: QuickResumeBannerProps) {
  const navigate = useNavigate();

  const resumeTarget = useMemo(() => {
    // 1. Check local storage recent access record
    const recent = getRecentAccess();
    if (recent) {
      const matchedSubject = subjects.find((s) => s.id === recent.subjectId);
      if (matchedSubject) {
        return {
          subject: matchedSubject,
          materialId: recent.materialId,
          materialTitle: recent.materialTitle,
          materialKind: recent.materialKind,
        };
      }
    }

    // 2. Fallback: Find the latest material in progress or active
    const inProgress = materials.find((m) => !m.watched && m.progress_seconds > 0);
    if (inProgress) {
      const matchedSubject = subjects.find((s) => s.id === inProgress.subject_id);
      if (matchedSubject) {
        return {
          subject: matchedSubject,
          materialId: inProgress.id,
          materialTitle: inProgress.title,
          materialKind: inProgress.kind,
        };
      }
    }

    // 3. Fallback: Pick the first subject with materials or the first subject
    if (subjects.length > 0) {
      const firstSubject = subjects[0];
      const subjectMaterials = materials.filter((m) => m.subject_id === firstSubject.id);
      const firstMat = subjectMaterials[0];
      return {
        subject: firstSubject,
        materialId: firstMat?.id,
        materialTitle: firstMat?.title,
        materialKind: firstMat?.kind,
      };
    }

    return null;
  }, [subjects, materials]);

  if (!resumeTarget) return null;

  const { subject, materialTitle, materialKind } = resumeTarget;
  const category = inferSubjectCategory(subject.name, subject.description);
  const CategoryIcon = category.Icon;

  const handleJumpIn = () => {
    navigate({
      to: "/subjects/$subjectId",
      params: { subjectId: subject.id },
    });
  };

  return (
    <div className="mb-6 overflow-hidden rounded-xl border border-border bg-card p-4 sm:p-5 transition-colors hover:border-primary/40">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ backgroundColor: subject.color }}
          >
            {materialKind === "document" ? (
              <FileText className="h-5 w-5" />
            ) : materialKind === "playlist" ? (
              <ListVideo className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5 fill-current ml-0.5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1 text-[11px] font-mono text-muted-foreground">
              <span className="inline-flex items-center gap-1 text-primary font-semibold uppercase tracking-wider">
                <Clock className="h-3 w-3" />
                Resume Study
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <CategoryIcon className="h-3 w-3" />
                <span>{category.name}</span>
              </span>
            </div>

            <h3 className="font-serif font-semibold text-base sm:text-lg text-foreground tracking-tight truncate">
              {materialTitle || subject.name}
            </h3>
            <p className="text-xs text-muted-foreground truncate">
              Subject: <span className="font-medium text-foreground">{subject.name}</span>
            </p>
          </div>
        </div>

        <Button
          onClick={handleJumpIn}
          size="default"
          className="h-9.5 px-5 gap-2 shrink-0 w-full sm:w-auto font-medium"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Continue Studying</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
