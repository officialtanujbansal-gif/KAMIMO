import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Play, FileText, ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { Subject, Material } from "@/lib/atheneum";
import { getRecentAccess } from "@/lib/sharedLibrary";
import { storagePathFromUrl } from "@/lib/viewer";

interface ContinueStudyingCardProps {
  subjects: Subject[];
  materials: Material[];
}

function formatTime(seconds?: number): string {
  if (!seconds || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}h ${remM}m`;
  }
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function ContinueStudyingCard({ subjects, materials }: ContinueStudyingCardProps) {
  const navigate = useNavigate();

  const target = useMemo(() => {
    const recent = getRecentAccess();
    if (recent) {
      const matchedMat = materials.find((m) => m.id === recent.materialId);
      const matchedSubject = subjects.find(
        (s) => s.id === (matchedMat?.subject_id || recent.subjectId),
      );
      if (matchedMat && matchedSubject) {
        return {
          material: matchedMat,
          subject: matchedSubject,
        };
      }
    }

    const inProgress = materials.find((m) => !m.watched && m.progress_seconds > 0);
    if (inProgress) {
      const matchedSubject = subjects.find((s) => s.id === inProgress.subject_id);
      if (matchedSubject) {
        return {
          material: inProgress,
          subject: matchedSubject,
        };
      }
    }

    const unfinished = materials.filter((m) => !m.watched);
    if (unfinished.length > 0) {
      const sorted = [...unfinished].sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
      );
      const first = sorted[0];
      if (first) {
        const matchedSubject = subjects.find((s) => s.id === first.subject_id);
        if (matchedSubject) {
          return {
            material: first,
            subject: matchedSubject,
          };
        }
      }
    }

    return null;
  }, [subjects, materials]);

  if (!target) {
    return null;
  }

  const { material, subject } = target;
  const isVideo =
    material.kind === "video" ||
    material.kind === "playlist" ||
    Boolean(material.youtube_id) ||
    Boolean(material.playlist_id);

  const duration = material.duration_seconds || 0;
  const progressSec = material.progress_seconds || 0;
  const percent =
    duration > 0
      ? Math.min(100, Math.round((progressSec / duration) * 100))
      : progressSec > 0
        ? 50
        : 0;

  const handleResume = () => {
    if (material.kind === "document") {
      const storedPath = storagePathFromUrl(material.url);
      const isDirectWeb =
        material.url &&
        (material.url.startsWith("http://") ||
          material.url.startsWith("https://") ||
          material.url.startsWith("blob:"));
      void navigate({
        to: "/viewer",
        search: {
          path: storedPath || (!isDirectWeb ? material.url : undefined),
          url: isDirectWeb ? material.url : undefined,
          name: material.title,
          subjectId: subject.id,
          token: undefined,
        },
      });
    } else {
      void navigate({
        to: "/subjects/$subjectId",
        params: { subjectId: subject.id },
      });
    }
  };

  return (
    <div className="relative mb-8 overflow-hidden rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="space-y-2 min-w-0 max-w-2xl flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
            <span className="font-mono font-semibold text-primary uppercase tracking-wider text-[10px]">
              Continue Where You Left Off
            </span>
            <span aria-hidden="true">·</span>
            <span
              className="inline-flex items-center gap-1.5 font-medium text-foreground"
              style={{ color: subject.color }}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>{subject.name}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{isVideo ? "Lecture Recording" : "Atelier Document"}</span>
          </div>

          <h3 className="font-serif font-semibold text-lg sm:text-xl text-foreground tracking-tight line-clamp-1">
            {material.title}
          </h3>

          <div className="flex items-center gap-3 pt-1">
            <div className="w-48 sm:w-64">
              <Progress value={percent} className="h-1.5" />
            </div>
            <span className="font-mono text-xs text-muted-foreground whitespace-nowrap tabular-nums">
              {duration > 0
                ? `${formatTime(progressSec)} / ${formatTime(duration)} (${percent}%)`
                : progressSec > 0
                  ? `${formatTime(progressSec)} elapsed`
                  : "Ready to begin"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
          <Button
            onClick={handleResume}
            className="w-full sm:w-auto gap-2 font-medium px-5 h-10 cursor-pointer"
          >
            {isVideo ? <Play className="h-4 w-4 fill-current" /> : <FileText className="h-4 w-4" />}
            <span>{isVideo ? "Resume Lecture" : "Open in Atelier PDF"}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
