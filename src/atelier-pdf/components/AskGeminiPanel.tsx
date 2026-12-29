import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NotebookPen, RotateCcw, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import type { GeminiChatMessage, PdfSectionItem } from "../types";

interface AskGeminiPanelProps {
  documentName: string;
  pageNumber: number;
  totalPages: number;
  pageTexts: Record<number, string>;
  sections: PdfSectionItem[];
  pendingPrompt?: { text: string; sectionTitle?: string; seq: number } | null;
  onJumpToPage: (page: number) => void;
  onSendToNotepad: (text: string, title?: string) => void;
}

const QUICK_PROMPTS = [
  {
    id: "summarize",
    label: "Summarize Page",
    prompt: "Summarize the key points on this page concisely and cite [Page N] references.",
  },
  {
    id: "explain",
    label: "Explain Section",
    prompt:
      "Explain the concepts in the current section clearly with a concrete example, citing [Page N].",
  },
  {
    id: "takeaways",
    label: "Key Takeaways",
    prompt:
      "List the top 5 exam-ready takeaways and definitions from this page and surrounding context, citing [Page N].",
  },
];

function renderWithPageLinks(
  text: string,
  onJumpToPage: (page: number) => void,
  totalPages: number,
): React.ReactNode {
  const parts = text.split(/(\[Page\s+\d+\])/gi);
  return parts.map((part, idx) => {
    const match = part.match(/^\[Page\s+(\d+)\]$/i);
    if (!match) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    const target = Number(match[1]);
    if (!Number.isFinite(target) || target < 1 || target > Math.max(1, totalPages)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    return (
      <button
        key={idx}
        type="button"
        onClick={() => onJumpToPage(target)}
        className="mx-0.5 inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-bold bg-[var(--primary-blue-soft)] text-[var(--primary-blue)] hover:bg-[var(--primary-blue)] hover:text-white transition-colors cursor-pointer tabular-nums"
      >
        Page {target}
      </button>
    );
  });
}

function buildOutlineSummary(sections: PdfSectionItem[]): string {
  return sections
    .slice(0, 60)
    .map((s) => `${"  ".repeat(Math.max(0, s.level - 1))}- ${s.title} (p.${s.page})`)
    .join("\n");
}

function buildSurroundingText(pageTexts: Record<number, string>, pageNumber: number): string {
  const neighbors = [pageNumber - 1, pageNumber + 1, pageNumber + 2].filter((p) => p >= 1);
  return neighbors
    .map((p) => {
      const txt = pageTexts[p]?.trim();
      return txt ? `[Page ${p}]\n${txt.slice(0, 2200)}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

export const AskGeminiPanel: React.FC<AskGeminiPanelProps> = ({
  documentName,
  pageNumber,
  totalPages,
  pageTexts,
  sections,
  pendingPrompt,
  onJumpToPage,
  onSendToNotepad,
}) => {
  const [messages, setMessages] = useState<GeminiChatMessage[]>([]);
  const [failedQuestions, setFailedQuestions] = useState<
    Record<string, { question: string; sectionTitle?: string }>
  >({});
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeModel, setActiveModel] = useState<string>("");
  const abortRef = useRef<AbortController | null>(null);
  const stopReasonRef = useRef<"user" | "timeout" | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastHandledSeqRef = useRef<number>(0);

  const activeSectionTitle = useMemo(() => {
    let best: PdfSectionItem | null = null;
    for (const sec of sections) {
      if (sec.page <= pageNumber) {
        best = sec;
      } else {
        break;
      }
    }
    return best?.title;
  }, [sections, pageNumber]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    stopReasonRef.current = "user";
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  }, []);

  const sendQuestion = useCallback(
    async (rawQuestion: string, sectionTitleOverride?: string) => {
      const question = rawQuestion.trim();
      if (!question || isStreaming) return;

      const userMsg: GeminiChatMessage = {
        id: `u-${Date.now()}`,
        role: "user",
        text: question,
        createdAt: Date.now(),
      };
      const assistantId = `a-${Date.now() + 1}`;
      const assistantMsg: GeminiChatMessage = {
        id: assistantId,
        role: "assistant",
        text: "",
        createdAt: Date.now(),
      };

      const historyPayload = messages
        .filter((m) => !m.isError && m.text.trim())
        .slice(-6)
        .map((m) => ({
          role: m.role === "assistant" ? ("model" as const) : ("user" as const),
          text: m.text,
        }));

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setInput("");
      setIsStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      stopReasonRef.current = null;
      const timeoutId = window.setTimeout(() => {
        stopReasonRef.current = "timeout";
        controller.abort();
      }, 35_000);

      let accumulated = "";
      let sawError = false;

      const updateAssistant = (patch: Partial<GeminiChatMessage>) => {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)));
      };

      const processEventBlock = (rawBlock: string) => {
        const lines = rawBlock.split("\n");
        let eventName = "message";
        const dataLines: string[] = [];

        for (const line of lines) {
          if (!line || line.startsWith(":")) continue; // Keepalive ping or empty line
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trimStart());
          }
        }

        if (dataLines.length === 0) return;
        const dataStr = dataLines.join("\n");
        if (dataStr === "[DONE]") return;

        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(dataStr) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === "meta" && typeof parsed.model === "string") {
          setActiveModel(parsed.model);
        } else if (eventName === "delta" && typeof parsed.text === "string") {
          accumulated += parsed.text;
          updateAssistant({ text: accumulated, isError: false });
        } else if (eventName === "done" && typeof parsed.modelUsed === "string") {
          setActiveModel(parsed.modelUsed);
        } else if (eventName === "error") {
          sawError = true;
          const errText =
            typeof parsed.error === "string"
              ? parsed.error
              : "Unable to get an answer from Gemini right now.";
          updateAssistant({ text: errText, isError: true });
        }
      };

      try {
        const resp = await fetch("/api/gemini/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            question,
            history: historyPayload,
            documentName,
            pageNumber,
            pageCount: totalPages,
            sectionTitle: sectionTitleOverride || activeSectionTitle,
            currentPageText: pageTexts[pageNumber] || "",
            surroundingText: buildSurroundingText(pageTexts, pageNumber),
            outlineSummary: buildOutlineSummary(sections),
          }),
        });

        if (!resp.ok) {
          const textBody = await resp.text();
          let errMsg = `Request failed (HTTP ${resp.status})`;
          try {
            const jsonErr = JSON.parse(textBody) as { error?: string };
            if (jsonErr.error) errMsg = jsonErr.error;
          } catch {
            // Keep HTTP status error
          }
          throw new Error(errMsg);
        }

        if (!resp.body) {
          throw new Error("Streaming response body is unavailable.");
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          // Normalize CRLF -> LF for strict SSE compatibility
          buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

          let boundaryIdx = buffer.indexOf("\n\n");
          while (boundaryIdx !== -1) {
            const block = buffer.slice(0, boundaryIdx);
            buffer = buffer.slice(boundaryIdx + 2);
            if (block.trim()) {
              processEventBlock(block);
            }
            boundaryIdx = buffer.indexOf("\n\n");
          }
        }

        // Flush any final trailing SSE event without trailing blank line
        buffer += decoder.decode();
        buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
        if (buffer) {
          processEventBlock(buffer);
        }

        if (!sawError && !accumulated.trim()) {
          updateAssistant({
            text: "No answer text was returned for this page. Try asking a more specific question or open a page with selectable text.",
            isError: false,
          });
        } else if (sawError) {
          setFailedQuestions((prev) => ({
            ...prev,
            [assistantId]: { question, sectionTitle: sectionTitleOverride },
          }));
        }
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          if (stopReasonRef.current === "timeout") {
            updateAssistant({
              text: "Request timed out after 35 seconds. Please retry.",
              isError: true,
            });
            setFailedQuestions((prev) => ({
              ...prev,
              [assistantId]: { question, sectionTitle: sectionTitleOverride },
            }));
          } else if (!accumulated.trim()) {
            updateAssistant({ text: "Stopped before an answer finished.", isError: false });
          }
        } else {
          updateAssistant({
            text: err instanceof Error ? err.message : "Failed to connect to Ask Gemini.",
            isError: true,
          });
          setFailedQuestions((prev) => ({
            ...prev,
            [assistantId]: { question, sectionTitle: sectionTitleOverride },
          }));
        }
      } finally {
        window.clearTimeout(timeoutId);
        stopReasonRef.current = null;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
      }
    },
    [
      activeSectionTitle,
      documentName,
      isStreaming,
      messages,
      pageNumber,
      pageTexts,
      sections,
      totalPages,
    ],
  );

  // Execute section-banner triggered prompts automatically
  useEffect(() => {
    if (!pendingPrompt || pendingPrompt.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = pendingPrompt.seq;
    void sendQuestion(pendingPrompt.text, pendingPrompt.sectionTitle);
  }, [pendingPrompt, sendQuestion]);

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-surface)]">
      {/* Grounding context bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-ink)] bg-[var(--bg-canvas)] px-3.5 py-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-[var(--ink)]">
            Grounded on Page {pageNumber} / {totalPages}
          </p>
          <p className="truncate text-[10px] text-[var(--ink-muted)]">
            {activeSectionTitle || documentName}
          </p>
        </div>
        {messages.length > 0 && !isStreaming && (
          <ActionTooltip label="Clear conversation">
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setFailedQuestions({});
              }}
              aria-label="Clear conversation"
              className="sketch-btn-sm btn-paper p-1 text-[var(--ink-muted)] hover:text-[var(--primary-red)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </ActionTooltip>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-ink)] px-3 py-2">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp.id}
            type="button"
            disabled={isStreaming}
            title={isStreaming ? "Wait for the current response to finish" : qp.prompt}
            onClick={() => void sendQuestion(qp.prompt)}
            className="sketch-btn-sm btn-yellow px-2 py-1 text-[10px] font-semibold disabled:opacity-45"
          >
            {qp.label}
          </button>
        ))}
      </div>

      {/* Message list */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary-yellow-soft)] text-[var(--ink)]">
              <Sparkles className="h-4 w-4" />
            </div>
            <p className="text-xs font-semibold text-[var(--ink)]">
              Ask about this page or section
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
              Answers cite clickable <span className="font-mono">[Page N]</span> links so you can
              jump right back to the passage.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                msg.role === "user"
                  ? "ml-6 bg-[var(--primary-blue-soft)] text-[var(--ink)]"
                  : msg.isError
                    ? "mr-2 bg-[var(--primary-red-soft)] text-[var(--primary-red)]"
                    : "mr-2 bg-[var(--bg-surface-alt)] text-[var(--ink)]"
              }`}
            >
              <div className="whitespace-pre-wrap break-words">
                {msg.role === "assistant" && !msg.isError
                  ? msg.text
                    ? renderWithPageLinks(msg.text, onJumpToPage, totalPages)
                    : isStreaming
                      ? "Thinking…"
                      : ""
                  : msg.text}
              </div>
              {msg.isError && failedQuestions[msg.id] && (
                <div className="mt-2 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={isStreaming}
                    onClick={() => {
                      const retryPayload = failedQuestions[msg.id];
                      if (!retryPayload) return;
                      void sendQuestion(retryPayload.question, retryPayload.sectionTitle);
                    }}
                    title={
                      isStreaming ? "Wait for the current answer to finish" : "Retry this question"
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--primary-red)] bg-[var(--bg-surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--primary-red)] hover:bg-[var(--primary-red)] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
              {msg.role === "assistant" && !msg.isError && msg.text.trim() && (
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-ink)] pt-1.5">
                  <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                    {activeModel || ""}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToNotepad(
                        msg.text,
                        activeSectionTitle
                          ? `${activeSectionTitle} (p.${pageNumber})`
                          : `Gemini Note — p.${pageNumber}`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[var(--primary-blue)] hover:bg-[var(--bg-surface)] cursor-pointer"
                  >
                    <NotebookPen className="h-3 w-3" />
                    Send to Notepad
                  </button>
                </div>
              )}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendQuestion(input);
        }}
        className="border-t border-[var(--border-ink)] p-2.5 flex items-end gap-2 bg-[var(--bg-surface)]"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void sendQuestion(input);
            }
          }}
          rows={2}
          placeholder="Ask Gemini about this page…"
          className="sketch-input flex-1 resize-none px-2.5 py-2 text-xs outline-none"
        />
        {isStreaming ? (
          <ActionTooltip label="Stop streaming">
            <button
              type="button"
              onClick={stopStreaming}
              className="sketch-btn btn-red inline-flex h-9 shrink-0 items-center gap-1 px-2.5 text-xs font-semibold"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </button>
          </ActionTooltip>
        ) : (
          <ActionTooltip label={!input.trim() ? "Type a question first" : "Send question (Enter)"}>
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send question"
              title={!input.trim() ? "Type a question first" : "Send question"}
              className="sketch-btn btn-blue inline-flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </ActionTooltip>
        )}
      </form>
    </div>
  );
};
