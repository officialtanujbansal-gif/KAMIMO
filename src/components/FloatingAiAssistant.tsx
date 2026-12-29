import React, { useEffect, useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useDialogFocusTrap } from "@/hooks/useUnsavedChangesWarning";
import { cn } from "@/lib/utils";
import { AI_APPS, STARTER_PROMPTS, type ExternalAiApp } from "@/lib/aiApps";
import {
  type AiContextPayload,
  OPEN_AI_ASSISTANT_EVENT,
  extractOnScreenContext,
} from "@/lib/aiAssistantEvents";
import { BookOpen, Check, Copy, ExternalLink, LayoutGrid, Sparkles, X } from "lucide-react";
import { toast } from "sonner";

export type { AiContextPayload };

export function FloatingAiAssistant({
  showFloatingButton = true,
}: {
  showFloatingButton?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeContext, setActiveContext] = useState<AiContextPayload | null>(null);
  const [currentScreenData, setCurrentScreenData] = useState<{
    title: string;
    source: string;
    text: string;
    hasSelection: boolean;
  }>({ title: "", source: "", text: "", hasSelection: false });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  useDialogFocusTrap(isOpen, drawerRef, {
    onEscape: () => setIsOpen(false),
  });

  useEffect(() => {
    const el = drawerRef.current;
    if (!el) return;
    if (isOpen) {
      el.removeAttribute("inert");
    } else {
      el.setAttribute("inert", "");
    }
  }, [isOpen]);

  const refreshScreenContext = useCallback(() => {
    setCurrentScreenData(extractOnScreenContext());
  }, []);

  useEffect(() => {
    const handleOpen = (e: Event) => {
      const customEvent = e as CustomEvent<AiContextPayload>;
      setIsOpen(true);
      refreshScreenContext();
      if (customEvent.detail) {
        setActiveContext(customEvent.detail);
      }
    };

    window.addEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_AI_ASSISTANT_EVENT, handleOpen);
  }, [refreshScreenContext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsOpen((prev) => {
          const next = !prev;
          if (next) refreshScreenContext();
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [refreshScreenContext]);

  const contextTopic =
    activeContext?.documentName || activeContext?.subject || currentScreenData.title || "";
  const contextSnippet = (activeContext?.screenText || currentScreenData.text || "").slice(0, 2200);

  const copyText = async (text: string, id: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(message);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      toast.error("Could not copy to clipboard.");
    }
  };

  const handleOpenApp = (app: ExternalAiApp) => {
    toast.success(`Opening ${app.name} in a new tab`);
  };

  return (
    <>
      {showFloatingButton && !isOpen && (
        <div className="fixed bottom-6 right-6 z-40 animate-lossless-reveal">
          <Button
            type="button"
            onClick={() => {
              setIsOpen(true);
              refreshScreenContext();
            }}
            className="group relative flex h-11 items-center justify-center gap-2 rounded-full px-4 shadow-xl transition-all duration-200 hover:scale-105 border border-primary/40 bg-card/95 hover:bg-card text-foreground font-sans font-semibold text-xs tracking-tight cursor-pointer backdrop-blur-md"
            aria-label="Open AI Apps (Gemini, ChatGPT, Claude & more)"
            title="AI Apps — Gemini, ChatGPT, Claude & more (Ctrl+J)"
          >
            <LayoutGrid className="h-4 w-4 text-primary shrink-0" />
            <span>AI Apps</span>
          </Button>
        </div>
      )}

      {/* Backdrop click closes drawer */}
      {isOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
        />
      )}

      {/* Sliding AI Apps Hub Drawer */}
      <aside
        ref={drawerRef}
        role={isOpen ? "dialog" : undefined}
        aria-modal={isOpen ? "true" : undefined}
        aria-hidden={!isOpen}
        aria-label="AI Apps Launcher"
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl border-l border-border shadow-2xl transition-all duration-300 ease-in-out w-full sm:w-[440px]",
          isOpen ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3.5 bg-card/85">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif font-bold text-base text-foreground leading-none">
                AI Apps
              </h2>
              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                Launch Gemini, ChatGPT, Claude &amp; study tools
              </p>
            </div>
          </div>

          <ActionTooltip label="Close AI Apps drawer (Esc)">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsOpen(false)}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Close AI Apps drawer"
            >
              <X className="h-4 w-4" />
            </Button>
          </ActionTooltip>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Active Study Context + Copy Buttons */}
          {(contextTopic || contextSnippet || activeContext?.initialQuestion) && (
            <section className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
                  <BookOpen className="h-3 w-3" />
                  <span>Current Study Context</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      activeContext?.initialQuestion
                        ? contextSnippet
                          ? `${activeContext.initialQuestion}\n\n${contextSnippet}`
                          : activeContext.initialQuestion
                        : contextSnippet
                          ? `Topic: ${contextTopic}\n\n${contextSnippet}`
                          : contextTopic,
                      "ctx",
                      "Context copied — paste into any AI app!",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[10.5px] font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                >
                  {copiedId === "ctx" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              {contextTopic && (
                <p className="text-xs font-semibold text-foreground truncate">{contextTopic}</p>
              )}
              {contextSnippet && (
                <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                  {contextSnippet}
                </p>
              )}
            </section>
          )}

          {/* Quick-Copy Study Prompts */}
          <section className="space-y-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Copy a Quick Prompt
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((tpl) => {
                const isCopied = copiedId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      void copyText(
                        tpl.buildPrompt(contextTopic || undefined, contextSnippet || undefined),
                        tpl.id,
                        `"${tpl.label}" prompt copied — paste into any AI app!`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground hover:border-primary/50 hover:bg-primary/5 transition-colors cursor-pointer"
                  >
                    {isCopied ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <Copy className="h-3 w-3 text-muted-foreground" />
                    )}
                    <span>{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* External AI Apps Grid */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                Open an AI App ({AI_APPS.length})
              </p>
              <span className="text-[10px] text-muted-foreground">Opens in new tab</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AI_APPS.map((app) => (
                <a
                  key={app.id}
                  href={app.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleOpenApp(app)}
                  className="group flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-card p-3 transition-all hover:border-primary/60 hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-bold text-sm",
                        app.accentBg,
                        app.accentText,
                        app.accentBorder,
                      )}
                    >
                      {app.shortLabel}
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-60 group-hover:opacity-100 group-hover:text-primary transition-all shrink-0 mt-1" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-foreground group-hover:text-primary transition-colors truncate">
                      {app.name}
                    </h3>
                    <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2 mt-0.5">
                      {app.tagline}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-border bg-muted/30 px-4 py-2.5 text-[11px] text-muted-foreground flex items-center justify-between">
          <span>Copy any note or prompt, then launch your favorite AI.</span>
          <kbd className="hidden sm:inline rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl+J
          </kbd>
        </div>
      </aside>
    </>
  );
}
