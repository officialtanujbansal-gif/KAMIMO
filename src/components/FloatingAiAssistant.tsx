import React, { useEffect, useRef, useState, useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useUserProfile } from "@/hooks/useUserProfile";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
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
import { cn } from "@/lib/utils";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import { MarkdownContent } from "@/components/MarkdownContent";
import { AudioTranscriberWidget } from "@/components/AudioTranscriberWidget";
import { SpacedRepetitionDialog } from "@/components/SpacedRepetitionDialog";
import { QuizModal } from "@/components/QuizModal";
import {
  Send,
  Loader2,
  Trash2,
  X,
  Copy,
  Eye,
  EyeOff,
  BookOpen,
  Lightbulb,
  FileQuestion,
  Clock,
  Layers,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Flag,
  Play,
  Brain,
  Globe,
  ExternalLink,
} from "lucide-react";
import { useFeatureFlags } from "@/lib/featureFlags";
import { toast } from "sonner";
import {
  type AiContextPayload,
  OPEN_AI_ASSISTANT_EVENT,
  extractOnScreenContext,
} from "@/lib/aiAssistantEvents";

export type { AiContextPayload };

interface DisplayMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  actionType?: string | null;
  isFlaggedWrong?: boolean;
  quizId?: string | null;
  flashcardCount?: number;
  modelUsed?: string;
  sources?: SearchSourceLink[];
  webSearchQueries?: string[];
}

const PERSONA_OPTIONS: Array<{ id: TutorPersonaId; label: string }> = [
  { id: "tutor", label: "Study Tutor" },
  { id: "socratic", label: "Socratic Mentor" },
  { id: "examiner", label: "Exam Examiner" },
  { id: "researcher", label: "Research Synthesizer" },
];

const INITIAL_WELCOME: DisplayMessage = {
  id: "intro",
  role: "assistant",
  content:
    "Greetings! I am **AthenAI**, your scholarly Gemini tutor. Ask multi-turn questions grounded in your notes, enable **Web Search** for cited academic references, or dictate a voice note directly below.",
  timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
};

export function FloatingAiAssistant() {
  const { displayName } = useUserProfile();
  const queryClient = useQueryClient();

  const [isOpen, setIsOpen] = useState(false);
  const [isExpandedWidth, setIsExpandedWidth] = useState(false);
  const [input, setInput] = useState("");
  const [screenAccessEnabled, setScreenAccessEnabled] = useState(true);
  const [searchGroundingEnabled, setSearchGroundingEnabled] = useState(false);
  const [persona, setPersona] = useState<TutorPersonaId>("tutor");
  const [selectedModel, setSelectedModel] = useState<AllowedChatModel>("gemini-4-hydrogen");
  const [activeContext, setActiveContext] = useState<AiContextPayload | null>(null);
  const [currentScreenData, setCurrentScreenData] = useState<{
    title: string;
    source: string;
    text: string;
    hasSelection: boolean;
  }>({ title: "", source: "", text: "", hasSelection: false });

  const { isEnabled } = useFeatureFlags();
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [activeQuizId, setActiveQuizId] = useState<string | undefined>(undefined);
  const [flashcardModalOpen, setFlashcardModalOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const threadStorageKey = `atheneum_gemini_chat_${getActiveUserId()}_${activeContext?.subjectId || "global"}`;

  const [messages, setMessages] = useState<DisplayMessage[]>([INITIAL_WELCOME]);

  // Restore saved multi-turn history when switching subjects/opening drawer
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(threadStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as DisplayMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }
    setMessages([INITIAL_WELCOME]);
  }, [threadStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(threadStorageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore storage errors
    }
  }, [messages, threadStorageKey]);

  const quotaQuery = useQuery({
    queryKey: ["tutor-quota"],
    queryFn: () => fetchTutorQuota(),
    refetchInterval: 30000,
  });

  const refreshScreenContext = useCallback(() => {
    const extracted = extractOnScreenContext();
    setCurrentScreenData(extracted);
  }, []);

  const askMutation = useMutation({
    mutationFn: async ({
      question,
      action,
      overrideContext,
      historySnapshot,
    }: {
      question?: string;
      action?: TutorActionType;
      overrideContext?: AiContextPayload;
      historySnapshot: DisplayMessage[];
    }) => {
      const ctx = overrideContext || activeContext;
      const screenSnippet =
        screenAccessEnabled && currentScreenData.text ? currentScreenData.text : undefined;

      // Read local subject & material context for crisp Gemini grounding
      const userId = getActiveUserId();
      const subjects = getStoredSubjects(userId);
      const matchedSubject = ctx?.subjectId
        ? subjects.find((s) => s.id === ctx.subjectId)
        : undefined;
      const materials = getStoredMaterials(userId);
      const matchedMat = ctx?.materialId
        ? materials.find((m) => m.id === ctx.materialId)
        : undefined;

      if (action === "make_quiz" || action === "make_flashcards") {
        const sbRes = await askStudyAssistant({
          data: {
            question: question || undefined,
            action,
            subjectId: ctx?.subjectId,
            subjectName:
              ctx?.subject || matchedSubject?.name || currentScreenData.title || undefined,
            materialId: ctx?.materialId,
            screenContext: ctx?.screenText || screenSnippet,
          },
        });
        if (sbRes.answer) {
          return {
            text: sbRes.answer,
            modelUsed: "gemini-4-hydrogen",
            sources: [] as SearchSourceLink[],
            webSearchQueries: [] as string[],
            quizId: sbRes.quizId,
            flashcardCount: sbRes.flashcardCount,
            messageId: sbRes.messageId,
          };
        }
      }

      const turnMessages: ChatTurnMessage[] = historySnapshot
        .filter((m) => m.id !== "intro" && m.id !== "intro-reset")
        .map((m) => ({
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          text: m.content,
        }));

      let userTurnText = question?.trim() || "";
      if (action === "summarise_notes") {
        userTurnText = `Synthesize and summarize my study notes for "${matchedMat?.title || ctx?.subject || matchedSubject?.name || "this course"}" with key definitions and review checkpoints.`;
      } else if (action === "explain_simply") {
        userTurnText = `Explain the core concepts of "${matchedMat?.title || ctx?.subject || matchedSubject?.name || "this topic"}" intuitively using the Feynman technique and concrete analogies.`;
      } else if (action === "make_quiz") {
        userTurnText = `Create 5 rigorous multiple-choice exam practice questions with answer keys and explanations for "${matchedMat?.title || ctx?.subject || matchedSubject?.name || "this material"}".`;
      } else if (action === "make_flashcards") {
        userTurnText = `Create 6 high-yield active-recall flashcards (Term / Prompt + Concise Answer) for "${matchedMat?.title || ctx?.subject || matchedSubject?.name || "this topic"}".`;
      }

      turnMessages.push({ role: "user", text: userTurnText });

      const geminiRes = await sendGeminiChat({
        messages: turnMessages,
        persona,
        model: searchGroundingEnabled ? "gemini-4-hydrogen" : selectedModel,
        useSearchGrounding: searchGroundingEnabled,
        subjectName: ctx?.subject || matchedSubject?.name || currentScreenData.title || undefined,
        subjectDescription: matchedSubject?.description || undefined,
        materialTitle: matchedMat?.title || undefined,
        notes: matchedMat?.notes || undefined,
        screenContext: ctx?.screenText || screenSnippet,
        action: action || "chat",
      });

      return {
        text: geminiRes.text,
        modelUsed: geminiRes.modelUsed,
        sources: geminiRes.sources,
        webSearchQueries: geminiRes.webSearchQueries,
        quizId: null,
        flashcardCount: 0,
        messageId: null,
      };
    },
    onSuccess: (data, vars) => {
      const assistantMessage: DisplayMessage = {
        id: data.messageId || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: "assistant",
        content: data.text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        actionType: vars.action,
        quizId: data.quizId,
        flashcardCount: data.flashcardCount,
        modelUsed: data.modelUsed,
        sources: data.sources,
        webSearchQueries: data.webSearchQueries,
      };
      setMessages((prev) => [...prev, assistantMessage]);

      if (data.quizId) {
        setActiveQuizId(data.quizId);
        toast.success("10-question quiz saved to your library!");
      }
      if (data.flashcardCount && data.flashcardCount > 0) {
        toast.success(`${data.flashcardCount} flashcards saved to your spaced repetition deck!`);
      }

      void quotaQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ["flashcards"] });
      void queryClient.invalidateQueries({ queryKey: ["quizzes"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Could not reach AthenAI.");
      const errMessage: DisplayMessage = {
        id: `err_${Date.now()}`,
        role: "assistant",
        content: `Note: ${err.message || "Could not reach Gemini study tutor. Please check your configuration and try again."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errMessage]);
    },
  });

  const handleActionTrigger = useCallback(
    (action: TutorActionType, overrideContext?: AiContextPayload) => {
      if (askMutation.isPending) return;

      let actionLabel = "Study Action";
      if (action === "summarise_notes") actionLabel = "Summarise my notes";
      if (action === "explain_simply") actionLabel = "Explain simply (Feynman technique)";
      if (action === "make_quiz") actionLabel = "Generate practice quiz questions";
      if (action === "make_flashcards") actionLabel = "Create active-recall flashcards";

      const userMessage: DisplayMessage = {
        id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: "user",
        content: actionLabel,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        actionType: action,
      };

      const snapshot = [...messages];
      setMessages((prev) => [...prev, userMessage]);
      askMutation.mutate({ action, overrideContext, historySnapshot: snapshot });
    },
    [askMutation, messages],
  );

  useEffect(() => {
    const handleOpen = (e: Event) => {
      const customEvent = e as CustomEvent<AiContextPayload>;
      setIsOpen(true);
      refreshScreenContext();

      if (customEvent.detail) {
        setActiveContext(customEvent.detail);
        if (customEvent.detail.action) {
          handleActionTrigger(customEvent.detail.action, customEvent.detail);
        } else if (customEvent.detail.initialQuestion) {
          setInput(customEvent.detail.initialQuestion);
        }
      }
      setTimeout(() => inputRef.current?.focus(), 150);
    };

    window.addEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
  }, [refreshScreenContext, handleActionTrigger]);

  useEffect(() => {
    if (isOpen) {
      refreshScreenContext();
      const interval = setInterval(refreshScreenContext, 5000);
      return () => clearInterval(interval);
    }
  }, [isOpen, refreshScreenContext]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  const flagMutation = useMutation({
    mutationFn: async (messageId: string) => {
      return await flagAiMessageWrong({ data: { messageId } });
    },
    onSuccess: (_, messageId) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isFlaggedWrong: true } : m)),
      );
      toast.success("Feedback recorded for tutor refinement.");
    },
    onError: () => {
      toast.error("Could not record feedback.");
    },
  });

  const handleSendMessage = (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || askMutation.isPending) return;

    const userMessage: DisplayMessage = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      actionType: "chat",
    };

    const snapshot = [...messages];
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    askMutation.mutate({ question: query, action: "chat", historySnapshot: snapshot });
  };

  const handleClearChat = () => {
    const resetMsg: DisplayMessage = {
      id: "intro-reset",
      role: "assistant",
      content: "Conversation reset. What concept or question shall we explore next?",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };
    setMessages([resetMsg]);
    toast.info("AthenAI conversation view reset");
  };

  const quota = quotaQuery.data;

  return (
    <>
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-40 animate-lossless-reveal">
          <Button
            onClick={() => {
              setIsOpen(true);
              refreshScreenContext();
            }}
            className="group relative flex h-12 w-12 hover:w-auto items-center justify-center rounded-full p-0 hover:px-4 shadow-xl transition-all duration-300 hover:scale-105 border border-primary/40 bg-card/90 hover:bg-card text-foreground font-sans font-semibold text-xs tracking-tight lossless-press cursor-pointer backdrop-blur-md overflow-hidden"
            aria-label="Open AthenAI Study Tutor"
            title="AthenAI Study Tutor"
          >
            <AthenAiLogo
              size={22}
              className="shrink-0 transition-transform duration-200 group-hover:scale-110"
            />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-28 group-hover:opacity-100 group-hover:ml-2 transition-all duration-300 ease-out text-primary font-semibold">
              AthenAI Tutor
            </span>
          </Button>
        </div>
      )}

      {/* Sliding Side-Drawer Overlay */}
      <div
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl border-l border-border/80 shadow-2xl transition-all duration-300 ease-in-out",
          isOpen ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none",
          isExpandedWidth ? "w-full md:w-[720px]" : "w-full sm:w-[490px]",
        )}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-4 py-3 bg-card/80 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center justify-center shrink-0">
              <AthenAiLogo size={30} />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-serif font-bold text-base text-foreground tracking-tight leading-none">
                  AthenAI Study Tutor
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                  Gemini Ready
                </span>
              </div>
              <span className="text-[10px] text-muted-foreground mt-0.5 truncate">
                Multi-turn notes tutor · Search Grounding · Voice Transcription
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Google Search Grounding Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSearchGroundingEnabled((prev) => !prev)}
                  className={cn(
                    "h-8 w-8 rounded-lg lossless-press cursor-pointer",
                    searchGroundingEnabled
                      ? "text-sky-600 dark:text-sky-400 bg-sky-500/15 hover:bg-sky-500/25"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                  aria-label="Toggle Google Search Grounding"
                >
                  <Globe className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {searchGroundingEnabled
                  ? "Web Search Grounding ON (cites live web sources)"
                  : "Web Search Grounding OFF (subject & notes only)"}
              </TooltipContent>
            </Tooltip>

            {/* Screen Access Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setScreenAccessEnabled((prev) => !prev)}
                  className={cn(
                    "h-8 w-8 rounded-lg lossless-press cursor-pointer",
                    screenAccessEnabled
                      ? "text-primary bg-primary/10 hover:bg-primary/20"
                      : "text-muted-foreground hover:bg-muted",
                  )}
                  aria-label="Toggle screen awareness"
                >
                  {screenAccessEnabled ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {screenAccessEnabled
                  ? "Screen Access ON: Reading open material & notes"
                  : "Screen Access OFF: Manual query mode"}
              </TooltipContent>
            </Tooltip>

            {/* Expand Width Toggle */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsExpandedWidth((prev) => !prev)}
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hidden sm:flex lossless-press cursor-pointer"
                  aria-label={isExpandedWidth ? "Collapse drawer width" : "Expand drawer width"}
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

            {/* Clear Chat */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleClearChat}
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive lossless-press cursor-pointer"
                  aria-label="Clear chat view"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Reset Conversation</TooltipContent>
            </Tooltip>

            {/* Close Drawer */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setIsOpen(false)}
              className="h-8 w-8 rounded-lg border-2 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-600 transition-all duration-200 cursor-pointer ml-1"
              aria-label="Close AthenAI drawer"
              title="Close drawer"
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </Button>
          </div>
        </div>

        {/* Controls Bar: Persona + Model + Web Search Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-4 py-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Tutor Persona"
              value={persona}
              onChange={(e) => setPersona(e.target.value as TutorPersonaId)}
              className="h-7 rounded-md border border-border/80 bg-background px-2 text-[11px] font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {PERSONA_OPTIONS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Gemini Model"
              value={searchGroundingEnabled ? "gemini-4-hydrogen" : selectedModel}
              disabled={searchGroundingEnabled}
              onChange={(e) => setSelectedModel(e.target.value as AllowedChatModel)}
              className="h-7 rounded-md border border-border/80 bg-background px-2 text-[11px] font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60"
            >
              <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setSearchGroundingEnabled((prev) => !prev)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              searchGroundingEnabled
                ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
            )}
          >
            <Globe className="h-3 w-3" />
            <span>{searchGroundingEnabled ? "Web Search ON" : "Web Search OFF"}</span>
          </button>
        </div>

        {/* Academic Inaccuracy Disclaimer */}
        <div className="border-b border-border/70 bg-amber-500/5 px-4 py-1.5 text-[11px] flex items-center justify-between gap-2 text-muted-foreground">
          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="leading-tight truncate">
              Verify formulas and external citations against primary readings.
            </span>
          </div>
          {quota && (
            <span className="shrink-0 font-mono text-[10px] text-primary">
              {quota.remaining}/{quota.limit}
            </span>
          )}
        </div>

        {/* Active Grounding Context Indicator */}
        {(activeContext?.subject || currentScreenData.title) && (
          <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-4 py-1.5 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-[11px] truncate">
                Focus:{" "}
                <strong className="text-foreground font-medium">
                  {activeContext?.subject || currentScreenData.title}
                </strong>
              </span>
            </div>
            <span className="font-mono text-[9px] text-emerald-600 dark:text-emerald-400 shrink-0 font-semibold uppercase tracking-wider">
              {searchGroundingEnabled ? "[ WEB + NOTES ]" : "[ NOTES ]"}
            </span>
          </div>
        )}

        {/* Chat Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 font-sans text-sm">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col space-y-1 max-w-[92%]",
                msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start",
              )}
            >
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground px-1">
                {msg.role === "assistant" && <AthenAiLogo size={13} className="shrink-0" />}
                <span className="font-semibold text-foreground">
                  {msg.role === "user" ? displayName || "You" : "AthenAI Tutor"}
                </span>
                <span>·</span>
                <span>{msg.timestamp}</span>
                {msg.modelUsed && (
                  <span className="font-mono text-[9px] text-muted-foreground/80">
                    ({msg.modelUsed})
                  </span>
                )}
                {msg.isFlaggedWrong && (
                  <Badge variant="destructive" className="text-[9px] py-0 px-1 font-normal">
                    Flagged Inaccurate
                  </Badge>
                )}
              </div>

              <div
                className={cn(
                  "rounded-2xl p-4 text-xs sm:text-sm leading-relaxed shadow-xs",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground rounded-tr-xs"
                    : "bg-card border border-border/80 text-card-foreground rounded-tl-xs",
                )}
              >
                {msg.role === "assistant" ? (
                  <MarkdownContent content={msg.content} />
                ) : (
                  <div className="whitespace-pre-wrap select-text">{msg.content}</div>
                )}

                {/* Grounded Google Search Sources */}
                {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-border/60 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      <Globe className="h-3 w-3" />
                      <span>Cited Web Sources ({msg.sources.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-border/80 bg-muted/50 px-2 py-1 text-[11px] text-foreground hover:border-sky-500/50 hover:text-sky-600 dark:hover:text-sky-400 transition-colors max-w-[260px]"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interactive Action Buttons if Quiz or Flashcards generated */}
                {msg.role === "assistant" && (msg.quizId || (msg.flashcardCount ?? 0) > 0) && (
                  <div className="mt-3 pt-3 border-t border-border/60 flex flex-wrap gap-2">
                    {msg.quizId && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setActiveQuizId(msg.quizId!);
                          setQuizModalOpen(true);
                        }}
                        className="h-7 text-xs bg-primary text-primary-foreground gap-1.5"
                      >
                        <Play className="h-3 w-3" />
                        Take This Quiz Now
                      </Button>
                    )}
                    {(msg.flashcardCount ?? 0) > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setFlashcardModalOpen(true)}
                        className="h-7 text-xs gap-1.5"
                      >
                        <Brain className="h-3 w-3 text-primary" />
                        Review Flashcard Deck
                      </Button>
                    )}
                  </div>
                )}

                {msg.role === "assistant" && (
                  <div className="mt-3 flex items-center justify-end gap-3 border-t border-border/40 pt-2 text-[10px] text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(msg.content);
                        toast.success("Answer copied to clipboard!");
                      }}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>

                    <button
                      type="button"
                      disabled={msg.isFlaggedWrong || flagMutation.isPending}
                      onClick={() => flagMutation.mutate(msg.id)}
                      className={cn(
                        "inline-flex items-center gap-1 transition-colors cursor-pointer",
                        msg.isFlaggedWrong
                          ? "text-destructive font-medium"
                          : "hover:text-destructive",
                      )}
                      title="Report inaccurate statement"
                    >
                      <Flag className="h-3 w-3" />
                      {msg.isFlaggedWrong ? "Flagged" : "This was wrong"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {askMutation.isPending && (
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground bg-card border border-border/80 rounded-xl p-3.5 max-w-[85%] shadow-xs">
              <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
              <span>
                {searchGroundingEnabled
                  ? "Searching live references and synthesizing notes with Gemini…"
                  : "AthenAI is reasoning over your conversation & syllabus…"}
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* One-Click Study Actions Toolbar & Input Area */}
        <div className="border-t border-border/80 bg-card/90 p-3.5 space-y-2.5 backdrop-blur-md">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              disabled={askMutation.isPending}
              onClick={() => handleActionTrigger("summarise_notes")}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400 transition-all cursor-pointer shadow-2xs"
            >
              <Clock className="h-3 w-3 text-emerald-600" />
              <span>Summarise notes</span>
            </button>

            {isEnabled("quiz_flashcards") && (
              <>
                <button
                  type="button"
                  disabled={askMutation.isPending}
                  onClick={() => handleActionTrigger("make_quiz")}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-400 transition-all cursor-pointer shadow-2xs"
                >
                  <FileQuestion className="h-3 w-3 text-sky-600" />
                  <span>Practice quiz</span>
                </button>

                <button
                  type="button"
                  disabled={askMutation.isPending}
                  onClick={() => handleActionTrigger("make_flashcards")}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-purple-500/40 hover:bg-purple-500/10 hover:text-purple-700 dark:hover:text-purple-400 transition-all cursor-pointer shadow-2xs"
                >
                  <Layers className="h-3 w-3 text-purple-600" />
                  <span>Flashcards</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={askMutation.isPending}
              onClick={() => handleActionTrigger("explain_simply")}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-border/80 bg-background/90 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-amber-500/40 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-400 transition-all cursor-pointer shadow-2xs"
            >
              <Lightbulb className="h-3 w-3 text-amber-600" />
              <span>Explain simply</span>
            </button>
          </div>

          {/* Prompt Input Box with Embedded Voice Transcriber */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="flex flex-col gap-2"
          >
            <div className="flex items-end gap-2">
              <div className="relative flex-1">
                <Textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  rows={2}
                  placeholder="Ask a follow-up question, or record voice below…"
                  className="resize-none text-xs sm:text-sm font-sans rounded-xl bg-background border-border/80 focus-visible:ring-primary/30"
                />
              </div>

              <Button
                type="submit"
                size="icon"
                disabled={askMutation.isPending || !input.trim()}
                className="h-10 w-10 shrink-0 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition-all cursor-pointer shadow-sm"
                title="Send to study tutor"
              >
                {askMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <AudioTranscriberWidget
                compact
                subjectId={activeContext?.subjectId}
                subjectName={activeContext?.subject || currentScreenData.title}
                onTranscript={(text) => {
                  setInput((prev) => (prev ? `${prev} ${text}` : text));
                  setTimeout(() => inputRef.current?.focus(), 50);
                }}
              />
              <span className="text-[10px] text-muted-foreground">
                Shift+Enter for newline · {messages.filter((m) => m.id !== "intro").length} turns
              </span>
            </div>
          </form>
        </div>
      </div>

      <SpacedRepetitionDialog
        open={flashcardModalOpen}
        onOpenChange={setFlashcardModalOpen}
        subjectId={activeContext?.subjectId}
        materialId={activeContext?.materialId}
      />

      <QuizModal
        open={quizModalOpen}
        onOpenChange={setQuizModalOpen}
        quizId={activeQuizId}
        subjectId={activeContext?.subjectId}
        materialId={activeContext?.materialId}
      />
    </>
  );
}
