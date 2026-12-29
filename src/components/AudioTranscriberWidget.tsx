import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Upload,
  Loader2,
  Check,
  Copy,
  FileAudio,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { cn } from "@/lib/utils";
import { blobToBase64, transcribeAudioWithGemini } from "@/lib/geminiClient";
import {
  listLocalTranscriptions,
  saveLocalTranscription,
  type StoredTranscription,
} from "@/lib/localTranscriptions";
import { getActiveUserId } from "@/lib/userPrivateState";
import { toast } from "sonner";

export interface AudioTranscriberWidgetProps {
  subjectId?: string;
  subjectName?: string;
  compact?: boolean;
  onTranscript: (transcript: string) => void;
  className?: string;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "audio/webm";
}

export function AudioTranscriberWidget({
  subjectId,
  subjectName,
  compact = false,
  onTranscript,
  className,
}: AudioTranscriberWidgetProps) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [recentHistory, setRecentHistory] = useState<StoredTranscription[]>([]);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastAudioRef = useRef<{ blob: Blob; rawMime: string; label: string } | null>(null);

  useEffect(() => {
    if (!compact) {
      const userId = getActiveUserId();
      setRecentHistory(listLocalTranscriptions(userId).slice(0, 4));
    }
  }, [compact]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const runTranscription = async (blob: Blob, rawMime: string, label: string) => {
    lastAudioRef.current = { blob, rawMime, label };
    setTranscribing(true);
    setErrorMessage(null);
    try {
      const cleanMime = rawMime.split(";")[0] || "audio/webm";
      const base64 = await blobToBase64(blob);
      const res = await transcribeAudioWithGemini({
        audioBase64: base64,
        mimeType: cleanMime,
        subjectName,
      });

      lastAudioRef.current = null;
      setLastTranscript(res.transcript);
      onTranscript(res.transcript);
      toast.success("Audio transcribed with Gemini");

      const userId = getActiveUserId();
      const id = `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const savedEntry = saveLocalTranscription(userId, {
        id,
        subjectId: subjectId ?? null,
        title: label,
        transcript: res.transcript,
        mimeType: cleanMime,
      });

      if (!compact) {
        setRecentHistory((prev) => [
          savedEntry,
          ...prev.filter((item) => item.id !== id).slice(0, 3),
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not transcribe audio.";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setTranscribing(false);
    }
  };

  const retryLastTranscription = () => {
    const attempt = lastAudioRef.current;
    if (!attempt || transcribing) return;
    void runTranscription(attempt.blob, attempt.rawMime, attempt.label);
  };

  const startRecording = async () => {
    if (recording || transcribing) return;
    setErrorMessage(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      const msg =
        "Microphone capture is unavailable in this browser. Upload an audio file instead.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickSupportedMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        if (blob.size > 0) {
          void runTranscription(
            blob,
            mimeType,
            `Voice Note (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`,
          );
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setElapsedSeconds(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission denied. Upload an audio file or allow mic access."
          : "Could not start microphone recording.";
      setErrorMessage(msg);
      toast.error(msg);
    }
  };

  const stopRecording = () => {
    if (!recording || !recorderRef.current) return;
    setRecording(false);
    recorderRef.current.stop();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Please select an audio clip under 15 MB.");
      return;
    }
    const mime = file.type || "audio/mp3";
    void runTranscription(file, mime, file.name);
  };

  const hiddenFileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="audio/*,.mp3,.wav,.webm,.m4a,.ogg"
      onChange={handleFileSelected}
      className="hidden"
    />
  );

  if (compact) {
    return (
      <div className={cn("inline-flex items-center gap-1", className)}>
        {hiddenFileInput}
        <Button
          type="button"
          variant={recording ? "destructive" : "outline"}
          size="sm"
          disabled={transcribing}
          onClick={recording ? stopRecording : startRecording}
          title={
            recording
              ? "Stop recording and transcribe with Gemini"
              : "Record voice question or lecture clip (Gemini 3.5 Transcribe)"
          }
          className={cn(
            "h-8 px-2.5 text-xs gap-1.5 cursor-pointer",
            recording ? "font-mono tabular-nums" : "border-border/80 bg-background hover:bg-muted",
          )}
        >
          {transcribing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          ) : recording ? (
            <Square className="h-3 w-3 fill-current" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-primary" />
          )}
          <span className="hidden sm:inline">
            {transcribing
              ? "Transcribing…"
              : recording
                ? formatDuration(elapsedSeconds)
                : "Voice Note"}
          </span>
        </Button>

        <ActionTooltip
          label={
            recording
              ? "Stop recording before uploading an audio file"
              : transcribing
                ? "Wait for current transcription to finish"
                : "Upload audio file (.mp3, .wav, .m4a, .webm) to transcribe"
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={recording || transcribing}
            onClick={() => fileInputRef.current?.click()}
            aria-label="Upload audio file to transcribe"
            title={
              recording
                ? "Stop recording first"
                : transcribing
                  ? "Transcription in progress…"
                  : "Upload audio file"
            }
            className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
          </Button>
        </ActionTooltip>

        {errorMessage && lastAudioRef.current && (
          <ActionTooltip label={`Transcription failed (${errorMessage}) — click to retry`}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={transcribing}
              onClick={retryLastTranscription}
              className="h-7 px-2 text-[11px] gap-1 text-destructive border-destructive/40"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </Button>
          </ActionTooltip>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-lg border border-border/80 bg-card p-4 space-y-3 font-sans",
        className,
      )}
    >
      {hiddenFileInput}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileAudio className="h-4 w-4 text-primary" />
          <div>
            <p className="text-xs font-semibold text-foreground">Audio & Lecture Transcriber</p>
            <p className="text-[11px] text-muted-foreground">
              Record a study summary or upload lecture audio via Gemini Speech
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={recording ? "destructive" : "default"}
            size="sm"
            disabled={transcribing}
            title={transcribing ? "Transcription in progress…" : undefined}
            onClick={recording ? stopRecording : startRecording}
            className="h-8 text-xs gap-1.5 cursor-pointer"
          >
            {transcribing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : recording ? (
              <Square className="h-3 w-3 fill-current" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
            <span className="tabular-nums">
              {transcribing
                ? "Transcribing…"
                : recording
                  ? `Stop (${formatDuration(elapsedSeconds)})`
                  : "Record Voice"}
            </span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={recording || transcribing}
            title={
              recording
                ? "Stop recording first before uploading audio"
                : transcribing
                  ? "Transcription in progress…"
                  : undefined
            }
            onClick={() => fileInputRef.current?.click()}
            className="h-8 text-xs gap-1.5 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Audio</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/35 bg-destructive/10 p-2.5 text-xs text-destructive"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          {lastAudioRef.current && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={transcribing}
              onClick={retryLastTranscription}
              className="h-7 px-2.5 text-[11px] gap-1 border-destructive/40 bg-background text-destructive hover:bg-destructive/10 shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Retry
            </Button>
          )}
        </div>
      )}

      {lastTranscript && (
        <div className="rounded-md border border-border/70 bg-muted/40 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Latest Transcript
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(lastTranscript);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <p className="text-xs leading-relaxed text-foreground whitespace-pre-wrap">
            {lastTranscript}
          </p>
        </div>
      )}

      {recentHistory.length > 0 && (
        <div className="pt-2 border-t border-border/60 space-y-1.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Saved Voice Notes
          </p>
          <div className="space-y-1">
            {recentHistory.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setLastTranscript(item.transcript);
                  onTranscript(item.transcript);
                }}
                className="w-full text-left rounded border border-border/50 bg-background/70 px-2.5 py-1.5 text-xs hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between font-medium text-foreground">
                  <span className="truncate">{item.title}</span>
                  <span className="text-[10px] text-muted-foreground ml-2 shrink-0">Insert</span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {item.transcript}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
