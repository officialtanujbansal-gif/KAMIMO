import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Clock, FileEdit } from "lucide-react";
import { openStudyScratchpad } from "@/lib/scratchpadEvents";

interface IntegratedStudyWorkspaceProps {
  subjectId: string;
  subjectName: string;
  activeMediaTitle?: string | undefined;
  getCurrentTimestamp?: (() => number) | undefined;
  onSeekToTimestamp?: ((seconds: number) => void) | undefined;
  children: React.ReactNode;
  readOnly?: boolean | undefined;
}

export function IntegratedStudyWorkspace({
  subjectId,
  subjectName,
  activeMediaTitle,
  getCurrentTimestamp,
  children,
}: IntegratedStudyWorkspaceProps) {
  const handleOpenScratchpad = () => {
    openStudyScratchpad({
      subjectId,
      subjectName,
      mediaTitle: activeMediaTitle,
      timestamp: getCurrentTimestamp ? getCurrentTimestamp() : undefined,
    });
  };

  const handleCaptureTimestamp = () => {
    openStudyScratchpad({
      subjectId,
      subjectName,
      mediaTitle: activeMediaTitle,
      timestamp: getCurrentTimestamp ? getCurrentTimestamp() : undefined,
    });
  };

  return (
    <div className="w-full space-y-4">
      {/* Workspace Quick Actions Bar */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenScratchpad}
            className="h-8 px-3 text-xs gap-2 border-border/80 bg-card/80 hover:bg-card text-foreground shadow-2xs lossless-press group"
          >
            <FileEdit className="h-3.5 w-3.5 text-amber-500 group-hover:scale-110 transition-transform" />
            <span className="font-semibold">Study Scratchpad</span>
            <Badge
              variant="secondary"
              className="text-[10px] px-1.5 py-0 bg-amber-500/10 text-amber-500 font-mono"
            >
              SYNCED
            </Badge>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCaptureTimestamp}
            className="h-8 px-2.5 text-xs gap-1.5 text-muted-foreground hover:text-foreground lossless-press hidden sm:inline-flex"
            title="Capture current video timestamp into notes"
          >
            <Clock className="h-3.5 w-3.5 text-primary" />
            <span>Capture Timestamp</span>
          </Button>
        </div>
      </div>

      {/* Full-width Media / Playlist Viewer */}
      <div className="w-full">{children}</div>
    </div>
  );
}
