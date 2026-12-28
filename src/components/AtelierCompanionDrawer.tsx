import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { PlaylistViewer } from "@/components/PlaylistViewer";
import { type Material, type Subject, useAllMaterials, useSubjects } from "@/lib/atheneum";
import { syncVaultSnapshotToPcFolder } from "@/lib/pcStorage";
import { getActiveUserId } from "@/lib/userPrivateState";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  BookOpen,
  Copy,
  Download,
  FileQuestion,
  GraduationCap,
  Layers,
  Lightbulb,
  ListVideo,
  PenTool,
  PlayCircle,
  Send,
  Sparkles,
} from "lucide-react";

export type CompanionTab = "marginalia" | "lectures" | "athenai";

interface AtelierCompanionDrawerProps {
  activeTab: CompanionTab;
  onTabChange: (tab: CompanionTab) => void;
  docTitle: string;
  docKey: string;
  currentPage: number;
  totalPages: number;
  extractedPageText: string;
  subject?: Subject;
  selectedLecture?: Material | null;
  onSelectLecture: (material: Material) => void;
}

export function AtelierCompanionDrawer({
  activeTab,
  onTabChange,
  docTitle,
  docKey,
  currentPage,
  totalPages,
  extractedPageText,
  subject,
  selectedLecture,
  onSelectLecture,
}: AtelierCompanionDrawerProps) {
  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const allMaterials = useMemo(() => materialsQuery.data ?? [], [materialsQuery.data]);

  // Marginalia state auto-persisted per document on PC
  const notesStorageKey = `atheneum_marginalia_${encodeURIComponent(docKey || docTitle || "atelier")}`;
  const [notes, setNotes] = useState("");
  const [promptInput, setPromptInput] = useState("");

  useEffect(() => {
    try {
      setNotes(localStorage.getItem(notesStorageKey) ?? "");
    } catch {
      setNotes("");
    }
  }, [notesStorageKey]);

  const handleSaveNotes = (next: string) => {
    setNotes(next);
    try {
      localStorage.setItem(notesStorageKey, next);
      void syncVaultSnapshotToPcFolder(getActiveUserId());
    } catch {
      // ignore storage errors
    }
  };

  const handleInsertPageStamp = () => {
    const stamp = `\n[p.${currentPage}] `;
    handleSaveNotes(notes.trimEnd() ? notes.trimEnd() + stamp : `[p.${currentPage}] `);
  };

  const handleDownloadNotes = () => {
    const blob = new Blob(
      [
        `# Marginalia — ${docTitle}\n` +
          (subject ? `Subject: ${subject.name}\n` : "") +
          `Last active page: ${currentPage} of ${totalPages}\n\n` +
          notes,
      ],
      { type: "text/markdown;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(docTitle || "marginalia").replace(/[^a-zA-Z0-9._-]+/g, "_")}_notes.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Downloaded marginalia as Markdown");
  };

  // Lectures list for active subject or across all subjects
  const lecturesList = useMemo(() => {
    const isVideo = (m: Material) =>
      m.kind === "video" ||
      m.kind === "playlist" ||
      Boolean(m.playlist_id) ||
      Boolean(m.youtube_id);

    if (subject) {
      return allMaterials.filter((m) => m.subject_id === subject.id && isVideo(m));
    }
    return allMaterials.filter(isVideo);
  }, [allMaterials, subject]);

  const activeLecture = selectedLecture || lecturesList[0] || null;
  const activeLectureSubject = activeLecture
    ? subjects.find((s) => s.id === activeLecture.subject_id) || subject
    : subject;

  const launchAi = (
    action?: "summarise_notes" | "make_quiz" | "make_flashcards" | "explain_simply",
    customQuestion?: string,
  ) => {
    const screenTextParts: string[] = [];
    if (extractedPageText) {
      screenTextParts.push(
        `[Active PDF: ${docTitle} — Page ${currentPage}/${totalPages}]\n${extractedPageText.slice(0, 3200)}`,
      );
    }
    if (notes.trim()) {
      screenTextParts.push(`[Scholar Marginalia]\n${notes.slice(0, 1500)}`);
    }

    openAiAssistant({
      subjectId: subject?.id,
      subject: subject?.name || docTitle,
      documentName: docTitle,
      screenText: screenTextParts.join("\n\n") || undefined,
      action,
      initialQuestion: customQuestion,
    });
  };

  return (
    <aside className="w-80 lg:w-96 shrink-0 border-l border-border bg-card flex flex-col h-full overflow-hidden">
      {/* Companion Tab Switcher */}
      <div className="flex items-center border-b border-border px-2 pt-2 gap-1 bg-background/60 shrink-0">
        <button
          type="button"
          onClick={() => onTabChange("marginalia")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-medium border-b-2 transition-colors",
            activeTab === "marginalia"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <PenTool className="h-3.5 w-3.5 text-primary" />
          <span>Marginalia</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("lectures")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-medium border-b-2 transition-colors",
            activeTab === "lectures"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <ListVideo className="h-3.5 w-3.5 text-primary" />
          <span>Lectures</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("athenai")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-medium border-b-2 transition-colors",
            activeTab === "athenai"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>AI Apps</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-3.5">
        {activeTab === "marginalia" && (
          <div className="flex flex-col h-full gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif text-sm font-semibold text-foreground truncate">
                  {docTitle || "Reading Notes"}
                </h3>
                <p className="text-[11px] font-mono text-muted-foreground tabular-nums">
                  Page {currentPage} of {totalPages} · Auto-saved to PC
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2 text-[11px] font-mono shrink-0"
                onClick={handleInsertPageStamp}
              >
                + p.{currentPage}
              </Button>
            </div>

            <Textarea
              value={notes}
              onChange={(e) => handleSaveNotes(e.target.value)}
              placeholder="Write lecture reflections, theorem proofs, quotes, or page references…"
              className="flex-1 min-h-[240px] resize-none text-xs leading-relaxed bg-background font-sans"
            />

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60 text-[11px]">
              <span className="text-muted-foreground font-mono tabular-nums">
                {notes.length} chars
              </span>
              <div className="flex items-center gap-1.5">
                {notes.trim() && (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        void navigator.clipboard.writeText(notes);
                        toast.success("Copied notes to clipboard");
                      }}
                    >
                      <Copy className="mr-1 h-3 w-3" /> Copy
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={handleDownloadNotes}
                    >
                      <Download className="mr-1 h-3 w-3" /> .md
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "lectures" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-serif text-sm font-semibold text-foreground truncate">
                  {subject ? subject.name : "Course Lectures"}
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  {lecturesList.length} {lecturesList.length === 1 ? "lecture" : "lectures"} ready
                  beside your PDF
                </p>
              </div>
              {activeLectureSubject && (
                <Button asChild variant="outline" size="sm" className="h-7 px-2 text-[11px]">
                  <Link to="/subjects/$subjectId" params={{ subjectId: activeLectureSubject.id }}>
                    <BookOpen className="mr-1 h-3 w-3 text-primary" /> Open Subject
                  </Link>
                </Button>
              )}
            </div>

            {activeLecture ? (
              <div className="space-y-3">
                {activeLecture.playlist_id ? (
                  <PlaylistViewer
                    playlistId={activeLecture.playlist_id}
                    title={activeLecture.title}
                  />
                ) : (
                  <YouTubePlayer material={activeLecture} />
                )}

                {lecturesList.length > 1 && (
                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      Switch Lecture ({lecturesList.length})
                    </p>
                    <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                      {lecturesList.map((item) => {
                        const isCurrent = item.id === activeLecture.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectLecture(item)}
                            className={cn(
                              "w-full text-left rounded-md px-2.5 py-2 flex items-center gap-2 text-xs border transition-colors",
                              isCurrent
                                ? "border-primary/50 bg-primary/10 text-foreground font-medium"
                                : "border-border/60 bg-background hover:bg-muted text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {item.playlist_id ? (
                              <ListVideo className="h-3.5 w-3.5 text-primary shrink-0" />
                            ) : (
                              <PlayCircle className="h-3.5 w-3.5 text-primary shrink-0" />
                            )}
                            <span className="truncate">{item.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border bg-background/60 p-6 text-center space-y-2">
                <ListVideo className="mx-auto h-7 w-7 text-primary/60" />
                <p className="font-serif text-sm font-medium text-foreground">
                  No Lecture Videos Attached
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Add a YouTube lecture or playlist to any subject from your Dashboard or Library
                  rail to play it alongside your PDF here.
                </p>
                <Button asChild variant="outline" size="sm" className="h-7 text-xs mt-1">
                  <Link to="/dashboard">Go to Studies</Link>
                </Button>
              </div>
            )}
          </div>
        )}

        {activeTab === "athenai" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-background p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-primary">
                <span>ACTIVE PAGE CONTEXT</span>
                <span className="tabular-nums">
                  p.{currentPage}/{totalPages}
                </span>
              </div>
              <p className="font-serif text-sm font-medium text-foreground truncate">{docTitle}</p>
              <p className="text-[11px] text-muted-foreground line-clamp-3 leading-relaxed">
                {extractedPageText
                  ? extractedPageText
                  : "Open a PDF page to copy its text into Gemini, ChatGPT, Claude, or any AI app."}
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                One-Click Study Actions
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start h-8 text-xs gap-2 bg-background hover:border-primary/50"
                  onClick={() => launchAi("summarise_notes")}
                >
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  <span>Summarise Page &amp; Marginalia</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start h-8 text-xs gap-2 bg-background hover:border-primary/50"
                  onClick={() => launchAi("explain_simply")}
                >
                  <Lightbulb className="h-3.5 w-3.5 text-primary" />
                  <span>Explain Page Simply (Feynman)</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start h-8 text-xs gap-2 bg-background hover:border-primary/50"
                  onClick={() => launchAi("make_quiz")}
                >
                  <FileQuestion className="h-3.5 w-3.5 text-primary" />
                  <span>Generate Practice Quiz</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-start h-8 text-xs gap-2 bg-background hover:border-primary/50"
                  onClick={() => launchAi("make_flashcards")}
                >
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  <span>Create Recall Flashcards</span>
                </Button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!promptInput.trim()) {
                  launchAi(
                    undefined,
                    `Explain key takeaways on page ${currentPage} of ${docTitle}`,
                  );
                  return;
                }
                const q = promptInput.trim();
                setPromptInput("");
                launchAi(undefined, q);
              }}
              className="space-y-2 pt-2 border-t border-border"
            >
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Ask About This Page
              </p>
              <div className="flex items-center gap-1.5">
                <Input
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  placeholder={`Ask about page ${currentPage}…`}
                  className="h-8 text-xs bg-background"
                />
                <Button type="submit" size="icon" className="h-8 w-8 shrink-0" aria-label="Ask">
                  <Send className="h-3.5 w-3.5" />
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}
