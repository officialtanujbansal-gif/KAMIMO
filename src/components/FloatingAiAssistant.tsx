import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useMutation } from "@tanstack/react-query";
import { useUserProfile } from "@/hooks/useUserProfile";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { askStudyAssistant, type AiProvider } from "@/lib/ai.functions";
import { cn } from "@/lib/utils";
import { AtheneumLogo, AthenAiLogo } from "@/components/AtheneumLogo";
import {
  Sparkles,
  Send,
  Loader2,
  Trash2,
  X,
  Copy,
  Check,
  Eye,
  EyeOff,
  BookOpen,
  HelpCircle,
  Lightbulb,
  FileQuestion,
  Clock,
  Key,
  Layers,
  ChevronRight,
  Maximize2,
  Minimize2,
  Radio,
  Cpu,
  GraduationCap,
} from "lucide-react";
import { toast } from "sonner";
import {
  type AiContextPayload,
  OPEN_AI_ASSISTANT_EVENT,
  extractOnScreenContext,
} from "@/lib/aiAssistantEvents";

export type { AiContextPayload };

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sourceContext?: string;
}

const STORAGE_KEY = "atheneum_athenai_chat_v2";

export function FloatingAiAssistant() {
  const { displayName } = useUserProfile();
  const [isOpen, setIsOpen] = useState(false);
  const [isExpandedWidth, setIsExpandedWidth] = useState(false);
  const [input, setInput] = useState("");
  const [screenAccessEnabled, setScreenAccessEnabled] = useState(true);
  const [activeContext, setActiveContext] = useState<AiContextPayload | null>(null);
  const [currentScreenData, setCurrentScreenData] = useState<{
    title: string;
    source: string;
    text: string;
    hasSelection: boolean;
  }>({ title: "", source: "", text: "", hasSelection: false });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Load chat history
  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {
      // Ignore
    }
    return [
      {
        id: "intro",
        role: "assistant",
        content: `Greetings! I am **AthenAI**, your scholarly study intelligence assistant. I can see and analyze what is visible on your screen — ask me about any lecture, document, formula, or notes, or pick a quick study action below.`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ];
  });

  // Save history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore
    }
  }, [messages]);

  // Update screen context when opening drawer
  const refreshScreenContext = useCallback(() => {
    const extracted = extractOnScreenContext();
    setCurrentScreenData(extracted);
  }, []);

  // Listen to open events
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const customEvent = e as CustomEvent<AiContextPayload>;
      setIsOpen(true);
      refreshScreenContext();

      if (customEvent.detail) {
        setActiveContext(customEvent.detail);
        if (customEvent.detail.initialQuestion) {
          setInput(customEvent.detail.initialQuestion);
        }
      }
      setTimeout(() => inputRef.current?.focus(), 150);
    };

    window.addEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
  }, [refreshScreenContext]);

  // Refresh context when drawer opens
  useEffect(() => {
    if (isOpen) {
      refreshScreenContext();
      const interval = setInterval(refreshScreenContext, 3000);
      return () => clearInterval(interval);
    }
  }, [isOpen, refreshScreenContext]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isOpen]);

  // Mutation to query AthenAI
  const askAi = useMutation({
    mutationFn: async (question: string) => {
      let combinedContext = "";

      if (screenAccessEnabled && currentScreenData.text) {
        combinedContext += `[CURRENT VISIBLE SCREEN SOURCE: ${currentScreenData.source || "Active Study View"}]\n`;
        if (currentScreenData.title) {
          combinedContext += `[DOCUMENT/TOPIC: ${currentScreenData.title}]\n`;
        }
        if (currentScreenData.hasSelection) {
          combinedContext += `[STUDENT HIGHLIGHTED TEXT]:\n"${currentScreenData.text}"\n\n`;
        } else {
          combinedContext += `[ON-SCREEN CONTENT PREVIEW]:\n${currentScreenData.text}\n\n`;
        }
      }

      if (activeContext?.screenText) {
        combinedContext += `[WORKSPACE NOTES]:\n${activeContext.screenText}\n\n`;
      }

      const recentHistory = messages
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Student" : "AthenAI"}: ${m.content}`)
        .join("\n\n");

      return await askStudyAssistant({
        data: {
          question,
          context: combinedContext || undefined,
          subject: activeContext?.subject || currentScreenData.title || undefined,
          chatHistory: recentHistory || undefined,
        },
      });
    },
    onSuccess: (data) => {
      const newAssistantMessage: Message = {
        id: Math.random().toString(36).substring(2, 9),
        role: "assistant",
        content: data.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        sourceContext: currentScreenData.title ? `Context: ${currentScreenData.title}` : undefined,
      };
      setMessages((prev) => [...prev, newAssistantMessage]);
    },
    onError: (err: Error) => {
      const errorMessage: Message = {
        id: Math.random().toString(36).substring(2, 9),
        role: "assistant",
        content: `⚠️ Note: ${err.message || "Could not reach AthenAI. Please check your connectivity and try again."}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errorMessage]);
    },
  });

  const handleSendMessage = (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || askAi.isPending) return;

    const userMessage: Message = {
      id: Math.random().toString(36).substring(2, 9),
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    askAi.mutate(query);
  };

  const handleQuickAction = (chipText: string, promptTemplate: string) => {
    const topic = currentScreenData.title || activeContext?.subject || "the material on my screen";
    const prompt = `${promptTemplate} regarding ${topic}.`;
    handleSendMessage(prompt);
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: "intro-reset",
        role: "assistant",
        content: "Chat cleared. What shall we study next with AthenAI?",
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    toast.info("AthenAI conversation history reset");
  };

  return (
    <>
      {/* Floating Bottom-Right Launcher Trigger Button: Shows logo initially, reveals name only on hover */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-40 animate-lossless-reveal">
          <Button
            onClick={() => {
              setIsOpen(true);
              refreshScreenContext();
            }}
            className="group relative flex h-12 w-12 hover:w-auto items-center justify-center rounded-full p-0 hover:px-4 shadow-xl transition-all duration-300 hover:scale-105 border border-primary/40 bg-card/90 hover:bg-card text-foreground font-sans font-semibold text-xs tracking-tight lossless-press cursor-pointer backdrop-blur-md overflow-hidden"
            aria-label="Open AthenAI Study Intelligence"
            title="AthenAI Study Intelligence"
          >
            <AthenAiLogo
              size={22}
              className="shrink-0 transition-transform duration-200 group-hover:scale-110"
            />
            <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-28 group-hover:opacity-100 group-hover:ml-2 transition-all duration-300 ease-out bg-gradient-to-r from-sky-400 to-blue-600 bg-clip-text text-transparent font-bold">
              AthenAI
            </span>
          </Button>
        </div>
      )}

      {/* Sliding Side-Drawer Overlay / Side-Panel (Docked Right) */}
      <div
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl border-l border-border/80 shadow-2xl transition-all duration-300 ease-in-out",
          isOpen ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none",
          isExpandedWidth ? "w-full md:w-[680px]" : "w-full sm:w-[460px]",
        )}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-4 py-3.5 bg-card/70 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center justify-center shrink-0">
              <AthenAiLogo size={32} />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-sans font-bold text-base text-foreground tracking-tight leading-none">
                  AthenAI
                </span>
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 border-primary/30 text-primary"
                >
                  Study Intelligence
                </Badge>
              </div>
              <span className="gridscape-coord text-[9px] text-muted-foreground mt-0.5 truncate">
                AI TUTOR // SCREEN-AWARE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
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
                  ? "Screen Access ON: AthenAI can read open materials"
                  : "Screen Access OFF: Generic chat mode"}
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
                  aria-label="Clear chat history"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Clear Chat</TooltipContent>
            </Tooltip>

            {/* Close Drawer: Highlighted cross button */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setIsOpen(false)}
              className="h-8 w-8 rounded-lg border-2 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-600 transition-all duration-200 shadow-xs cursor-pointer ml-1 group"
              aria-label="Close AthenAI drawer"
              title="Close drawer"
            >
              <X className="h-4 w-4 transition-transform duration-200 group-hover:scale-125 stroke-[2.5]" />
            </Button>
          </div>
        </div>

        {/* Active Screen Context Banner */}
        {screenAccessEnabled && currentScreenData.title && (
          <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-primary/5 px-4 py-1.5 text-xs">
            <div className="flex items-center gap-1.5 min-w-0 text-muted-foreground">
              <Eye className="h-3 w-3 text-primary shrink-0" />
              <span className="text-[11px] truncate">
                Reading:{" "}
                <strong className="text-foreground font-medium">{currentScreenData.title}</strong>
              </span>
            </div>
            <span className="gridscape-coord text-[9px] text-primary shrink-0 font-semibold">
              [ SYNCED ]
            </span>
          </div>
        )}

        {/* Chat Messages Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 font-sans text-sm">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col space-y-1 max-w-[88%]",
                msg.role === "user" ? "ml-auto items-end" : "mr-auto items-start",
              )}
            >
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground px-1">
                {msg.role === "assistant" && <AthenAiLogo size={14} className="shrink-0" />}
                <span className="font-semibold text-foreground">
                  {msg.role === "user" ? displayName || "You" : "AthenAI"}
                </span>
                <span>•</span>
                <span>{msg.timestamp}</span>
              </div>

              <div
                className={cn(
                  "rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed shadow-xs",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground rounded-tr-xs"
                    : "bg-card border border-border/80 text-card-foreground rounded-tl-xs",
                )}
              >
                <div className="whitespace-pre-wrap select-text">{msg.content}</div>

                {msg.role === "assistant" && (
                  <div className="mt-2.5 flex items-center justify-end gap-1 border-t border-border/40 pt-1.5 text-[10px] text-muted-foreground">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(msg.content);
                        toast.success("Answer copied to clipboard!");
                      }}
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors p-1"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}

          {askAi.isPending && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground bg-card border border-border/80 rounded-xl p-3 max-w-[70%]">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>AthenAI is thinking and synthesizing notes…</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Action Chips & Input Area */}
        <div className="border-t border-border/80 bg-card/90 p-3.5 space-y-2.5 backdrop-blur-md">
          {/* Quick-Action Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() =>
                handleQuickAction("Explain simply", "Explain the main concepts simply and clearly")
              }
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary transition-all cursor-pointer shadow-2xs"
            >
              <Lightbulb className="h-3 w-3 text-amber-500" />
              <span>💡 Explain simply</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickAction(
                  "Practice questions",
                  "Generate 3 challenging practice exam questions with answers",
                )
              }
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary transition-all cursor-pointer shadow-2xs"
            >
              <FileQuestion className="h-3 w-3 text-sky-500" />
              <span>📝 3 practice questions</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickAction(
                  "Summarize",
                  "Provide a concise executive summary with bullet points",
                )
              }
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary transition-all cursor-pointer shadow-2xs"
            >
              <Clock className="h-3 w-3 text-emerald-500" />
              <span>⏱ Summarize this</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickAction(
                  "Key formulas",
                  "Extract and list all key formulas, definitions, and theorems",
                )
              }
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border/80 bg-background/80 px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary transition-all cursor-pointer shadow-2xs"
            >
              <Key className="h-3 w-3 text-purple-500" />
              <span>🔑 Key formulas</span>
            </button>
          </div>

          {/* Textarea Input and Send */}
          <div className="relative flex items-center">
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
              placeholder={
                currentScreenData.title
                  ? `Ask AthenAI about ${currentScreenData.title}…`
                  : "Ask AthenAI any question or request study notes…"
              }
              className="min-h-[44px] max-h-32 resize-none pr-11 text-xs sm:text-sm bg-background border-border/80 focus-visible:ring-1"
              rows={1}
            />
            <Button
              type="button"
              size="icon"
              disabled={!input.trim() || askAi.isPending}
              onClick={() => handleSendMessage()}
              className="absolute right-1.5 h-7 w-7 rounded-lg bg-primary text-primary-foreground lossless-press disabled:opacity-40 cursor-pointer"
              aria-label="Send message to AthenAI"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
