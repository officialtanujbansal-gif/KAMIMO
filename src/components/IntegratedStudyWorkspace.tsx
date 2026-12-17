import React from "react";
import { toast } from "sonner";
import { AudioTranscriberWidget } from "@/components/AudioTranscriberWidget";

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
  children,
}: IntegratedStudyWorkspaceProps) {
  const handleVoiceTranscript = (transcript: string) => {
    try {
      const key = `atheneum_marginalia_${encodeURIComponent(subjectId)}`;
      const existing = localStorage.getItem(key) ?? "";
      const next = existing ? `${existing}\n\n${transcript}` : transcript;
      localStorage.setItem(key, next);
      toast.success("Transcript saved to your subject notes on this PC");
    } catch {
      toast.info(transcript);
    }
  };

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-end px-1">
        <AudioTranscriberWidget
          compact
          subjectId={subjectId}
          subjectName={subjectName}
          onTranscript={handleVoiceTranscript}
        />
      </div>

      <div className="w-full">{children}</div>
    </div>
  );
}
