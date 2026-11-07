import React, { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  FileEdit,
  Clock,
  Eye,
  Copy,
  Check,
  Download,
  Trash2,
  Maximize2,
  Minimize2,
  X,
  Sparkles,
  Bookmark,
  Radio,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import {
  getVideoTelemetry,
  getDocumentTelemetry,
  onVideoTelemetryChange,
  onDocumentTelemetryChange,
  recordSessionEndMarker,
  seekToVideoSession,
  formatTime,
  type VideoSessionState,
  type DocumentSessionState,
} from "@/lib/sessionTelemetry";
import { getActiveUserId } from "@/lib/userPrivateState";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  type ScratchpadEventDetail,
  SCRATCHPAD_EVENT_NAME,
  openStudyScratchpad,
} from "@/lib/scratchpadEvents";

export type { ScratchpadEventDetail };

export function FloatingScratchpad() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpandedWidth, setIsExpandedWidth] = useState(false);
  const [activeSubjectId, setActiveSubjectId] = useState<string>("global");
  const [activeSubjectName, setActiveSubjectName] = useState<string>("Study Vault");
  const [activeMediaTitle, setActiveMediaTitle] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [showPreview, setShowPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  // Live telemetry state
  const [liveVideo, setLiveVideo] = useState<VideoSessionState | null>(null);
  const [liveDoc, setLiveDoc] = useState<DocumentSessionState | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Helper to detect current subject from URL if not explicitly provided
  const detectCurrentContext = useCallback(() => {
    if (typeof window === "undefined") return;
    const path = window.location.pathname;
    const match = path.match(/\/subjects\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      setActiveSubjectId(match[1]);
      const heading = document.querySelector("h1")?.textContent?.trim();
      if (heading) {
        setActiveSubjectName(heading);
      }
    }
  }, []);

  // Listen for global trigger events
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const customEvent = e as CustomEvent<ScratchpadEventDetail>;
      if (customEvent.detail) {
        if (customEvent.detail.subjectId) setActiveSubjectId(customEvent.detail.subjectId);
        if (customEvent.detail.subjectName) setActiveSubjectName(customEvent.detail.subjectName);
        if (customEvent.detail.mediaTitle) setActiveMediaTitle(customEvent.detail.mediaTitle);
      } else {
        detectCurrentContext();
      }
      setIsOpen(true);
    };

    window.addEventListener(SCRATCHPAD_EVENT_NAME, handleOpen);
    return () => window.removeEventListener(SCRATCHPAD_EVENT_NAME, handleOpen);
  }, [detectCurrentContext]);

  // Subscribe to live video and document session telemetry
  useEffect(() => {
    setLiveVideo(getVideoTelemetry(activeSubjectId !== "global" ? activeSubjectId : undefined));
    setLiveDoc(getDocumentTelemetry(activeSubjectId !== "global" ? activeSubjectId : undefined));

    const unsubVideo = onVideoTelemetryChange((state) => {
      if (activeSubjectId === "global" || state.subjectId === activeSubjectId) {
        setLiveVideo(state);
      }
    });

    const unsubDoc = onDocumentTelemetryChange((state) => {
      setLiveDoc(state);
    });

    return () => {
      unsubVideo();
      unsubDoc();
    };
  }, [activeSubjectId]);

  // Sync notes from localStorage when activeSubjectId changes (Scoped by active user)
  const currentUserId = getActiveUserId();
  const noteStorageKey = `atheneum_workspace_notes_${currentUserId}_${activeSubjectId}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(noteStorageKey);
      if (saved) {
        setNotes(saved);
      } else {
        setNotes(
          `# Study Notes: ${activeSubjectName}\n\n- Date: ${new Date().toLocaleDateString()}\n- Topic: ${activeMediaTitle || "Curriculum & Lecture"}\n\n### Key Concepts & Takeaways\n1. \n\n### Questions & Flashcards\n- \n`,
        );
      }
    } catch {
      // Ignore storage error
    }
  }, [noteStorageKey, activeSubjectName, activeMediaTitle]);

  // Auto-save notes debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(noteStorageKey, notes);
      } catch {
        // Ignore storage error
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [notes, noteStorageKey]);

  // Capture current live video timestamp and video title into notes
  const handleCaptureTimestamp = useCallback(() => {
    let currentSeconds = 0;
    let videoTitle = "";
    let videoId = "";
    let lectureIndex = 0;

    if (liveVideo && liveVideo.currentTime > 0) {
      currentSeconds = liveVideo.currentTime;
      videoTitle = liveVideo.videoTitle;
      videoId = liveVideo.videoId;
      lectureIndex = liveVideo.playlistIndex || 0;
    } else {
      const videoEl = document.querySelector("video");
      if (videoEl && !isNaN(videoEl.currentTime)) {
        currentSeconds = videoEl.currentTime;
      }
    }

    const timeStr = formatTime(currentSeconds);
    const videoPrefix =
      lectureIndex > 0 ? `Lecture #${lectureIndex}` : videoTitle ? videoTitle : "";
    const stampTag = videoPrefix ? `\n- [${timeStr}] (${videoPrefix}) ` : `\n- [${timeStr}] `;

    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart || notes.length;
      const end = el.selectionEnd || notes.length;
      const nextNotes = notes.substring(0, start) + stampTag + notes.substring(end);
      setNotes(nextNotes);

      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + stampTag.length, start + stampTag.length);
      }, 50);
    } else {
      setNotes((prev) => prev + stampTag);
    }

    toast.success(`Captured live video timing [${timeStr}]`, {
      description: videoTitle
        ? `Linked to ${videoTitle}`
        : "Click timestamp in preview to jump playback.",
    });
  }, [notes, liveVideo]);

  // Insert comprehensive Session Endpoint Marker (Video timing, playlist mark & document page mark)
  const handleInsertSessionMarker = useCallback(() => {
    const marker = recordSessionEndMarker(activeSubjectId, activeSubjectName);
    const nowStr = new Date().toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short",
    });

    const videoLine = marker.video
      ? `- **Last Video**: ${marker.video.playlistIndex ? `Lecture #${marker.video.playlistIndex} — ` : ""}"${marker.video.videoTitle}" at \`[${formatTime(marker.video.currentTime)}]\` (${formatTime(marker.video.currentTime)} / ${formatTime(marker.video.duration || 0)})`
      : liveVideo
        ? `- **Last Video**: "${liveVideo.videoTitle}" at \`[${formatTime(liveVideo.currentTime)}]\``
        : "- **Video**: Not active during this checkpoint";

    const docLine = marker.document
      ? `- **Reading Mark**: "${marker.document.documentTitle}" (Page ${marker.document.currentPage} of ${marker.document.totalPages})`
      : liveDoc
        ? `- **Reading Mark**: "${liveDoc.documentTitle}" (Page ${liveDoc.currentPage} of ${liveDoc.totalPages})`
        : "- **Reading Mark**: No active manuscript";

    const checkpointMarkdown = `\n\n---\n### 📍 Session Endpoint Mark — ${nowStr}\n${videoLine}\n${docLine}\n- **Notes & Next Step**: \n---\n`;

    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart || notes.length;
      const end = el.selectionEnd || notes.length;
      const nextNotes = notes.substring(0, start) + checkpointMarkdown + notes.substring(end);
      setNotes(nextNotes);

      setTimeout(() => {
        el.focus();
        el.setSelectionRange(start + checkpointMarkdown.length, start + checkpointMarkdown.length);
      }, 50);
    } else {
      setNotes((prev) => prev + checkpointMarkdown);
    }

    toast.success("Session checkpoint & page marks saved!", {
      description: "Recorded current playlist lecture, timestamp, and document reading position.",
    });
  }, [notes, activeSubjectId, activeSubjectName, liveVideo, liveDoc]);

  const handleCopyNotes = async () => {
    try {
      await navigator.clipboard.writeText(notes);
      setCopied(true);
      toast.success("Study notes copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy notes");
    }
  };

  const handleDownloadNotes = () => {
    const blob = new Blob([notes], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSubjectName.replace(/\s+/g, "_")}_Study_Notes.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded study notes as Markdown file.");
  };

  const handleClearNotes = () => {
    if (window.confirm("Are you sure you want to reset your study notes?")) {
      const defaultText = `# Study Notes: ${activeSubjectName}\n\n- Date: ${new Date().toLocaleDateString()}\n- Topic: ${activeMediaTitle || "Curriculum & Lecture"}\n\n### Key Concepts & Takeaways\n1. \n`;
      setNotes(defaultText);
      toast.info("Notes reset to template.");
    }
  };

  // Jump playback to timestamp when clicked
  const handleJumpToTimestamp = (timeStr: string) => {
    const parts = timeStr.split(":").map(Number);
    let totalSec = 0;
    if (parts.length === 3) {
      totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
    } else if (parts.length === 2) {
      totalSec = parts[0] * 60 + parts[1];
    }

    seekToVideoSession({
      seconds: totalSec,
      videoId: liveVideo?.videoId,
      playlistIndex: liveVideo?.playlistIndex,
      autoPlay: true,
    });

    toast.info(`Jumping video player to [${timeStr}]`, {
      description: liveVideo?.videoTitle ? `Playing "${liveVideo.videoTitle}"` : undefined,
    });
  };

  // Helper to parse timestamp clicks in preview
  const renderPreviewWithTimestamps = (text: string) => {
    const lines = text.split("\n");
    return (
      <div className="prose prose-sm dark:prose-invert max-w-none text-xs leading-relaxed space-y-1.5 font-sans">
        {lines.map((line, idx) => {
          const match = line.match(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/);
          if (match) {
            const timeStr = match[1];
            const parts = line.split(`[${timeStr}]`);

            return (
              <p key={idx} className="my-1">
                {parts[0]}
                <button
                  type="button"
                  onClick={() => handleJumpToTimestamp(timeStr)}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-1 rounded-md bg-primary/10 text-primary font-mono text-[11px] font-semibold hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                  title={`Jump video playback to ${timeStr}`}
                >
                  <Clock className="h-3 w-3" />
                  <span>[{timeStr}]</span>
                </button>
                {parts[1]}
              </p>
            );
          }

          if (line.startsWith("# ")) {
            return (
              <h1 key={idx} className="text-base font-bold font-sans text-foreground mt-3 mb-1">
                {line.replace("# ", "")}
              </h1>
            );
          }
          if (line.startsWith("## ")) {
            return (
              <h2 key={idx} className="text-sm font-bold font-sans text-foreground mt-2.5 mb-1">
                {line.replace("## ", "")}
              </h2>
            );
          }
          if (line.startsWith("### ")) {
            return (
              <h3
                key={idx}
                className="text-xs font-bold font-sans text-foreground mt-2 mb-1 flex items-center gap-1.5"
              >
                {line.replace("### ", "")}
              </h3>
            );
          }
          if (line.startsWith("---")) {
            return <hr key={idx} className="my-2 border-border/80" />;
          }
          if (line.startsWith("- ")) {
            return (
              <li key={idx} className="ml-4 list-disc text-muted-foreground">
                {line.replace("- ", "")}
              </li>
            );
          }
          if (!line.trim()) {
            return <div key={idx} className="h-1" />;
          }
          return (
            <p key={idx} className="text-muted-foreground my-0.5">
              {line}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Floating Bottom-Left Scratchpad Launcher: Shows icon initially, reveals name only on hover */}
      {!isOpen && (
        <div className="fixed bottom-6 left-6 z-40 animate-lossless-reveal">
          <Button
            type="button"
            onClick={() => {
              detectCurrentContext();
              setIsOpen(true);
            }}
            className="group relative flex h-12 w-12 hover:w-auto items-center justify-center rounded-full p-0 hover:px-4 shadow-xl transition-all duration-300 hover:scale-105 border border-amber-500/40 hover:border-amber-500/80 bg-card/95 hover:bg-card text-foreground font-sans font-semibold text-xs tracking-tight lossless-press cursor-pointer backdrop-blur-md hover:shadow-amber-500/15 hover:shadow-2xl overflow-hidden"
            aria-label="Open Study Scratchpad Notes & Marginalia"
            title="Study Scratchpad"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/10 text-amber-500 transition-transform duration-200 group-hover:scale-110 shrink-0">
              <FileEdit className="h-4 w-4" />
            </div>
            <div className="flex items-center max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-48 group-hover:opacity-100 group-hover:ml-2 transition-all duration-300 ease-out">
              <span className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 bg-clip-text text-transparent font-bold">
                Scratchpad
              </span>
              {liveVideo && liveVideo.currentTime > 0 ? (
                <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-mono font-medium pl-1.5 ml-1.5 border-l border-border/60">
                  <Radio className="h-2.5 w-2.5 animate-pulse text-amber-500" />
                  <span>[{formatTime(liveVideo.currentTime)}]</span>
                </span>
              ) : liveDoc ? (
                <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-mono font-medium pl-1.5 ml-1.5 border-l border-border/60">
                  <BookOpen className="h-2.5 w-2.5 text-amber-500" />
                  <span>p.{liveDoc.currentPage}</span>
                </span>
              ) : null}
            </div>

            {/* Hover Tooltip Glow Indicator */}
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
            </span>
          </Button>
        </div>
      )}

      {/* Backdrop Overlay when Drawer is Open */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 transition-opacity animate-in fade-in-0 duration-200"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sliding Side-Drawer Docked to Left */}
      <div
        className={cn(
          "fixed top-0 left-0 bottom-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl border-r border-border/80 shadow-2xl transition-all duration-300 ease-in-out",
          isOpen ? "translate-x-0 opacity-100" : "-translate-x-full opacity-0 pointer-events-none",
          isExpandedWidth ? "w-full md:w-[680px]" : "w-full sm:w-[480px]",
        )}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-4 py-3.5 bg-card/70 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 shrink-0">
              <FileEdit className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-sans font-bold text-base text-foreground tracking-tight leading-none">
                  Study Scratchpad
                </span>
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 border-amber-500/30 text-amber-500"
                >
                  Live Telemetry
                </Badge>
              </div>
              <span className="gridscape-coord text-[9px] text-muted-foreground mt-0.5 truncate">
                {activeSubjectName} • SESSION MARKS & MARGINALIA
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Timestamp capture */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleCaptureTimestamp}
                  className="h-8 w-8 rounded-lg text-primary hover:bg-primary/10 lossless-press cursor-pointer"
                  aria-label="Capture Live Video Timestamp"
                >
                  <Clock className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Capture Current Live Video Timestamp</TooltipContent>
            </Tooltip>

            {/* Session Checkpoint Mark */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={handleInsertSessionMarker}
                  className="h-8 w-8 rounded-lg text-amber-500 hover:bg-amber-500/10 lossless-press cursor-pointer"
                  aria-label="Record Session Endpoint Checkpoint"
                >
                  <Bookmark className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Record Session Endpoint Mark (Video Time & Page)</TooltipContent>
            </Tooltip>

            {/* Preview / Edit Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPreview((prev) => !prev)}
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground lossless-press cursor-pointer"
                  aria-label={showPreview ? "Switch to Editor" : "Switch to Preview"}
                >
                  {showPreview ? <FileEdit className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {showPreview ? "Edit Markdown" : "Preview Markdown & Click Timestamps"}
              </TooltipContent>
            </Tooltip>

            {/* Expand Width Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsExpandedWidth((prev) => !prev)}
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hidden sm:flex lossless-press cursor-pointer"
                  aria-label={isExpandedWidth ? "Narrow Drawer" : "Wide Drawer"}
                >
                  {isExpandedWidth ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isExpandedWidth ? "Narrow Drawer" : "Wide Drawer"}</TooltipContent>
            </Tooltip>

            {/* Close Drawer: Highlighted cross button */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsOpen(false)}
              className="h-8 w-8 rounded-lg border-2 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-600 transition-all duration-200 shadow-xs cursor-pointer ml-1 group"
              aria-label="Close Scratchpad drawer"
              title="Close drawer"
            >
              <X className="h-4 w-4 transition-transform duration-200 group-hover:scale-125 stroke-[2.5]" />
            </Button>
          </div>
        </div>

        {/* Live Telemetry Info Banner */}
        {(liveVideo || liveDoc) && (
          <div className="border-b border-border/60 bg-muted/30 px-4 py-2 text-xs flex flex-col gap-1">
            {liveVideo && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="font-medium text-foreground truncate">
                    {liveVideo.playlistIndex ? `Lecture #${liveVideo.playlistIndex}: ` : ""}
                    {liveVideo.videoTitle}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0 font-mono text-primary font-semibold text-[11px]">
                  <span>[{formatTime(liveVideo.currentTime)}]</span>
                  {liveVideo.duration > 0 && (
                    <span className="text-muted-foreground font-normal">
                      / {formatTime(liveVideo.duration)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {liveDoc && (
              <div className="flex items-center justify-between gap-2 text-muted-foreground text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <BookOpen className="h-3 w-3 text-primary shrink-0" />
                  <span className="truncate">{liveDoc.documentTitle}</span>
                </div>
                <span className="font-mono text-foreground shrink-0">
                  Page {liveDoc.currentPage} / {liveDoc.totalPages}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-2 text-xs">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCaptureTimestamp}
              className="h-7 px-2.5 text-xs gap-1 border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary font-medium lossless-press"
              title="Capture live video playback timestamp"
            >
              <Clock className="h-3 w-3" />
              <span>
                {liveVideo && liveVideo.currentTime > 0
                  ? `+ [${formatTime(liveVideo.currentTime)}]`
                  : "+ Timestamp"}
              </span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleInsertSessionMarker}
              className="h-7 px-2.5 text-xs gap-1 border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 font-medium lossless-press"
              title="Save structured session marker with video and page marks"
            >
              <Bookmark className="h-3 w-3" />
              <span>Session Mark</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                openAiAssistant({
                  subject: activeSubjectName,
                  documentName: activeMediaTitle || liveVideo?.videoTitle || liveDoc?.documentTitle,
                  screenText: notes,
                  initialQuestion: `Summarize and generate key flashcards from my study notes for ${activeSubjectName}`,
                })
              }
              className="h-7 px-2.5 text-xs gap-1.5 text-primary hover:bg-primary/10 lossless-press"
              title="Review notes with AthenAI"
            >
              <AthenAiLogo size={14} className="shrink-0" />
              <span className="hidden sm:inline">AthenAI</span>
            </Button>
          </div>

          <div className="flex items-center gap-1">
            {liveVideo && liveVideo.currentTime > 5 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  seekToVideoSession({
                    seconds: liveVideo.currentTime,
                    videoId: liveVideo.videoId,
                    playlistIndex: liveVideo.playlistIndex,
                    autoPlay: true,
                  })
                }
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1 lossless-press"
                title="Resume at latest video position"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">Resume</span>
              </Button>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopyNotes}
              className="h-7 w-7 text-muted-foreground hover:text-foreground lossless-press"
              title="Copy notes"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleDownloadNotes}
              className="h-7 w-7 text-muted-foreground hover:text-foreground lossless-press"
              title="Export Markdown (.md)"
            >
              <Download className="h-3.5 w-3.5" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleClearNotes}
              className="h-7 w-7 text-muted-foreground hover:text-destructive lossless-press"
              title="Reset notes"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Note Content Area */}
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
          {showPreview ? (
            <div className="flex-1 overflow-y-auto rounded-xl border border-border/70 bg-card/60 p-4 text-foreground font-sans">
              {renderPreviewWithTimestamps(notes)}
            </div>
          ) : (
            <Textarea
              ref={textareaRef}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write markdown notes here. Use [MM:SS] timestamps to link video moments…"
              className="flex-1 resize-none font-mono text-xs leading-relaxed bg-background/60 border-border/70 p-4 focus-visible:ring-primary h-full"
            />
          )}
        </div>

        {/* Footer Status */}
        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-4 py-3 border-t border-border/70 bg-card/50 gridscape-coord">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>{notes.length} CHARS • AUTO-SAVED</span>
          </span>
          <span className="text-[10px]">
            {liveVideo
              ? `VIDEO SYNC [${formatTime(liveVideo.currentTime)}]`
              : "MARKDOWN & TIMESTAMPS"}
          </span>
        </div>
      </div>
    </>
  );
}
