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
    <div className="mb-6 overflow-hidden rounded-xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-card p-4 sm:p-5 shadow-sm transition-all hover:border-primary/50 relative group">
      {/* Corner crosshairs indicator */}
      <div className="absolute top-2 right-2 flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
        <span className="gridscape-coord text-[9px] text-primary font-semibold">
          [ QUICK RESUME MATRIX ]
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition-transform duration-300 group-hover:scale-105"
            style={{ backgroundColor: subject.color }}
          >
            {materialKind === "document" ? (
              <FileText className="h-6 w-6" />
            ) : materialKind === "playlist" ? (
              <ListVideo className="h-6 w-6" />
            ) : (
              <Play className="h-6 w-6 fill-current ml-0.5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-block transform -rotate-1 px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-pink-500 text-white shadow-[1px_1px_0px_rgba(0,0,0,1)] border border-black uppercase">
                RESUME GRINDSET 🔥
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border bg-background/80 text-foreground shadow-2xs">
                <Clock className="h-3 w-3 text-amber-500" />
                <span>Last Accessed Node</span>
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium border ${category.badgeBg} ${category.badgeBorder} ${category.badgeText}`}
              >
                <CategoryIcon className="h-3 w-3" />
                <span>{category.name}</span>
              </span>
            </div>

            <h3 className="font-heading font-bold text-base sm:text-lg text-foreground tracking-tight truncate">
              {materialTitle || subject.name}
            </h3>
            <p className="font-subhead text-xs text-muted-foreground truncate">
              Subject Matrix: <span className="font-medium text-foreground">{subject.name}</span>
            </p>
          </div>
        </div>

        <Button
          onClick={handleJumpIn}
          size="default"
          className="h-10 px-5 gap-2 shrink-0 shadow-md lossless-press group/btn w-full sm:w-auto font-subhead font-bold"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Lock Back In 🔒</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
        </Button>
      </div>
    </div>
  );
}
