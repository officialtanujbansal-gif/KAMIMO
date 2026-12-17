import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  askStudyAssistant,
  fetchTutorQuota,
  flagAiMessageWrong,
  type TutorActionType,
} from "@/lib/ai.functions";
import {
  sendGeminiChat,
  type AllowedChatModel,
  type ChatTurnMessage,
  type SearchSourceLink,
  type TutorPersonaId,
} from "@/lib/geminiClient";
import { getActiveUserId } from "@/lib/userPrivateState";
import { getStoredMaterials, getStoredSubjects } from "@/lib/atheneum";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { AudioTranscriberWidget } from "@/components/AudioTranscriberWidget";
import { cn } from "@/lib/utils";
import {
  Bot,
  Loader2,
  Sparkles,
  AlertTriangle,
  Copy,
  Flag,
  FileQuestion,
  Layers,
  Clock,
  Lightbulb,
  Play,
  Brain,
  Globe,
  ExternalLink,
  Trash2,
} from "lucide-react";
import { useFeatureFlags } from "@/lib/featureFlags";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import { MarkdownContent } from "@/components/MarkdownContent";
import { SpacedRepetitionDialog } from "@/components/SpacedRepetitionDialog";
import { QuizModal } from "@/components/QuizModal";
import { toast } from "sonner";

interface PanelTurn {
  id: string;
  role: "user" | "model";
  text: string;
  modelUsed?: string;
  sources?: SearchSourceLink[];
  quizId?: string | null;
  flashcardCount?: number;
}

export function AiAssistantPanel({
  subject,
  subjectId,
  materialId,
}: {
  subject?: string;
  subjectId?: string;
  materialId?: string;
}) {
  const queryClient = useQueryClient();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<PanelTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isFlagged, setIsFlagged] = useState(false);
  const [searchGrounding, setSearchGrounding] = useState(false);
  const [persona, setPersona] = useState<TutorPersonaId>("tutor");
  const [selectedModel, setSelectedModel] = useState<AllowedChatModel>("gemini-4-hydrogen");

  const { isEnabled } = useFeatureFlags();
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [activeQuizId, setActiveQuizId] = useState<string | undefined>(undefined);
  const [flashcardModalOpen, setFlashcardModalOpen] = useState(false);

  const quotaQuery = useQuery({
    queryKey: ["tutor-quota"],
    queryFn: () => fetchTutorQuota(),
    refetchInterval: 30000,
  });

  const ask = useMutation({
    mutationFn: async (opts: { action?: TutorActionType; userPrompt: string }) => {
      const action = opts.action || "chat";
      const userId = getActiveUserId();
      const subjects = getStoredSubjects(userId);
      const matchedSubject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;
      const materials = getStoredMaterials(userId);
      const matchedMat = materialId ? materials.find((m) => m.id === materialId) : undefined;

      if (action === "make_quiz" || action === "make_flashcards") {
        const result = await askStudyAssistant({
          data: {
            question: opts.userPrompt || undefined,
            action,
            subjectId,
            subjectName: subject || matchedSubject?.name,
            materialId,
          },
        });
        if (result.answer) {
          return {
            userPrompt: opts.userPrompt,
            text: result.answer,
            modelUsed: "gemini-4-hydrogen",
            sources: [] as SearchSourceLink[],
            quizId: result.quizId,
            flashcardCount: result.flashcardCount || 0,
            messageId: result.messageId,
          };
        }
      }

      const history: ChatTurnMessage[] = turns.map((t) => ({
        role: t.role,
        text: t.text,
      }));
      history.push({ role: "user", text: opts.userPrompt });

      const res = await sendGeminiChat({
        messages: history,
        persona,
        model: searchGrounding ? "gemini-4-hydrogen" : selectedModel,
        useSearchGrounding: searchGrounding,
        subjectName: subject || matchedSubject?.name,
        subjectDescription: matchedSubject?.description || undefined,
        materialTitle: matchedMat?.title,
        notes: matchedMat?.notes,
        action,
      });

      return {
        userPrompt: opts.userPrompt,
        text: res.text,
        modelUsed: res.modelUsed,
        sources: res.sources,
        quizId: null,
        flashcardCount: 0,
        messageId: null,
      };
    },
    onSuccess: (result) => {
      setError(null);
      setIsFlagged(false);
      setTurns((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}`,
          role: "user",
          text: result.userPrompt,
        },
        {
          id: result.messageId || `m_${Date.now()}`,
          role: "model",
          text: result.text,
          modelUsed: result.modelUsed,
          sources: result.sources,
          quizId: result.quizId,
          flashcardCount: result.flashcardCount,
        },
      ]);
      setQuestion("");
      if (result.quizId) setActiveQuizId(result.quizId);

      void quotaQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      void queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const flagMutation = useMutation({
    mutationFn: async (messageId: string) => {
      return await flagAiMessageWrong({ data: { messageId } });
    },
    onSuccess: () => {
      setIsFlagged(true);
      toast.success("Feedback recorded. Marked as inaccurate.");
    },
  });

  const triggerAction = (action: TutorActionType) => {
    let prompt = "";
    if (action === "summarise_notes") {
      prompt = `Synthesize and summarize the key concepts and notes for ${subject || "this course"}.`;
    } else if (action === "make_quiz") {
      prompt = `Create 5 rigorous multiple-choice exam questions with answer keys for ${subject || "this subject"}.`;
    } else if (action === "make_flashcards") {
      prompt = `Generate 6 spaced-repetition flashcards (Term + Concise Answer) for ${subject || "this subject"}.`;
    } else if (action === "explain_simply") {
      prompt = `Explain the foundational ideas of ${subject || "this material"} simply using the Feynman technique.`;
    }
    if (prompt) {
      ask.mutate({ action, userPrompt: prompt });
    }
  };

  const quota = quotaQuery.data;

  return (
    <>
      <Card className="border-border/80 shadow-scholar">
        <CardHeader className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow flex items-center gap-2">
              <AthenAiLogo size={16} aria-hidden /> AthenAI Study Tutor
            </p>
            <div className="flex items-center gap-2">
              {turns.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setTurns([])}
                  className="h-7 text-xs gap-1 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() =>
                  openAiAssistant({
                    subject,
                    subjectId,
                    materialId,
                    initialQuestion: question || undefined,
                  })
                }
              >
                <AthenAiLogo size={14} />
                <span>Open Side Drawer</span>
              </Button>
            </div>
          </div>

          <h2 className="font-serif text-2xl">
            {subject ? `Study tutor for ${subject}` : "Academic study tutor"}
          </h2>
          <p className="text-sm text-muted-foreground">
            Multi-turn Gemini tutor grounded in your enrolled syllabus, study notes, and optional
            Google Search citations.
          </p>

          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Tutor Persona"
                value={persona}
                onChange={(e) => setPersona(e.target.value as TutorPersonaId)}
                className="h-7 rounded-md border border-border/80 bg-background px-2 text-xs text-foreground"
              >
                <option value="tutor">Study Tutor</option>
                <option value="socratic">Socratic Mentor</option>
                <option value="examiner">Exam Examiner</option>
                <option value="researcher">Research Synthesizer</option>
              </select>

              <select
                aria-label="Gemini Model"
                value={searchGrounding ? "gemini-4-hydrogen" : selectedModel}
                disabled={searchGrounding}
                onChange={(e) => setSelectedModel(e.target.value as AllowedChatModel)}
                className="h-7 rounded-md border border-border/80 bg-background px-2 text-xs font-mono text-foreground disabled:opacity-60"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setSearchGrounding((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                searchGrounding
                  ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>
                {searchGrounding ? "Web Search Grounding ON" : "Web Search Grounding OFF"}
              </span>
            </button>
          </div>

          {/* Academic Inaccuracy Disclaimer & Quota Bar */}
          <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Verify formulas and references against your primary course readings.</span>
            </div>
            {quota && (
              <div className="shrink-0 font-mono text-[11px] font-medium text-foreground">
                <span className="text-primary">
                  {quota.remaining} / {quota.limit} left today
                </span>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isEnabled("ai_tutor") ? (
            <div className="rounded-lg border border-border/80 bg-muted/40 p-4 text-center text-xs text-muted-foreground">
              <Sparkles className="mx-auto h-5 w-5 text-muted-foreground mb-1.5 opacity-60" />
              <p className="font-medium text-foreground">AI Study Assistant is currently paused</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={ask.isPending}
                  onClick={() => triggerAction("summarise_notes")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15 transition-all cursor-pointer"
                >
                  <Clock className="h-3 w-3" /> Summarise notes
                </button>
                {isEnabled("quiz_flashcards") && (
                  <>
                    <button
                      type="button"
                      disabled={ask.isPending}
                      onClick={() => triggerAction("make_quiz")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/30 bg-sky-500/5 px-3 py-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:bg-sky-500/15 transition-all cursor-pointer"
                    >
                      <FileQuestion className="h-3 w-3" /> Practice quiz
                    </button>
                    <button
                      type="button"
                      disabled={ask.isPending}
                      onClick={() => triggerAction("make_flashcards")}
                      className="inline-flex items-center gap-1.5 rounded-md border border-purple-500/30 bg-purple-500/5 px-3 py-1 text-xs font-medium text-purple-700 dark:text-purple-400 hover:bg-purple-500/15 transition-all cursor-pointer"
                    >
                      <Layers className="h-3 w-3" /> Make flashcards
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={ask.isPending}
                  onClick={() => triggerAction("explain_simply")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-500/15 transition-all cursor-pointer"
                >
                  <Lightbulb className="h-3 w-3" /> Explain simply
                </button>
              </div>

              {/* Conversation Thread */}
              {turns.length > 0 && (
                <div className="max-h-[420px] overflow-y-auto space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                  {turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={cn(
                        "rounded-lg p-3 text-sm",
                        turn.role === "user"
                          ? "bg-primary/10 border border-primary/20 ml-6"
                          : "bg-card border border-border/80 mr-2 space-y-2",
                      )}
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground mb-1">
                        <span className="font-semibold text-foreground">
                          {turn.role === "user" ? "You" : "AthenAI Tutor"}
                          {turn.modelUsed ? ` · ${turn.modelUsed}` : ""}
                        </span>
                        {turn.role === "model" && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(turn.text);
                                toast.success("Copied!");
                              }}
                              className="inline-flex items-center gap-1 hover:text-foreground cursor-pointer"
                            >
                              <Copy className="h-3 w-3" /> Copy
                            </button>
                            <button
                              type="button"
                              disabled={isFlagged || flagMutation.isPending}
                              onClick={() => flagMutation.mutate(turn.id)}
                              className="inline-flex items-center gap-1 hover:text-destructive cursor-pointer"
                            >
                              <Flag className="h-3 w-3" /> Flag
                            </button>
                          </div>
                        )}
                      </div>

                      {turn.role === "model" ? (
                        <MarkdownContent content={turn.text} />
                      ) : (
                        <p className="whitespace-pre-wrap">{turn.text}</p>
                      )}

                      {turn.sources && turn.sources.length > 0 && (
                        <div className="pt-2 border-t border-border/60 flex flex-wrap gap-1.5">
                          {turn.sources.map((src) => (
                            <a
                              key={src.uri}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-border/80 bg-muted/50 px-2 py-0.5 text-[11px] hover:text-sky-600 dark:hover:text-sky-400"
                            >
                              <Globe className="h-3 w-3 text-sky-500" />
                              <span className="max-w-[200px] truncate">{src.title}</span>
                              <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                            </a>
                          ))}
                        </div>
                      )}

                      {(turn.quizId || (turn.flashcardCount ?? 0) > 0) && (
                        <div className="pt-2 border-t flex flex-wrap gap-2">
                          {turn.quizId && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setActiveQuizId(turn.quizId!);
                                setQuizModalOpen(true);
                              }}
                              className="h-7 text-xs bg-primary text-primary-foreground gap-1"
                            >
                              <Play className="h-3 w-3" /> Take Quiz
                            </Button>
                          )}
                          {(turn.flashcardCount ?? 0) > 0 && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setFlashcardModalOpen(true)}
                              className="h-7 text-xs gap-1"
                            >
                              <Brain className="h-3 w-3 text-primary" /> Review Flashcards
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <form
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const trimmed = question.trim();
                  if (!trimmed || ask.isPending) return;
                  setError(null);
                  ask.mutate({ action: "chat", userPrompt: trimmed });
                }}
              >
                <Textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                  placeholder={
                    subject
                      ? `Ask any conceptual or follow-up question for ${subject}…`
                      : "Ask a question, enable Web Search for sources, or record a voice prompt…"
                  }
                  aria-label="Question for the AI study assistant"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" disabled={ask.isPending || !question.trim()}>
                      {ask.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Synthesizing…
                        </>
                      ) : (
                        <>
                          <Bot className="mr-2 h-4 w-4" /> Ask Tutor
                        </>
                      )}
                    </Button>

                    <AudioTranscriberWidget
                      compact
                      subjectId={subjectId}
                      subjectName={subject}
                      onTranscript={(text) =>
                        setQuestion((prev) => (prev ? `${prev} ${text}` : text))
                      }
                    />
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      openAiAssistant({
                        subject,
                        subjectId,
                        materialId,
                        initialQuestion: question || undefined,
                      })
                    }
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5 text-primary" /> Expand Drawer
                  </Button>
                </div>
              </form>

              {error && (
                <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                  {error}
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <SpacedRepetitionDialog
        open={flashcardModalOpen}
        onOpenChange={setFlashcardModalOpen}
        subjectId={subjectId}
        materialId={materialId}
      />

      <QuizModal
        open={quizModalOpen}
        onOpenChange={setQuizModalOpen}
        quizId={activeQuizId}
        subjectId={subjectId}
        materialId={materialId}
      />
    </>
  );
}
