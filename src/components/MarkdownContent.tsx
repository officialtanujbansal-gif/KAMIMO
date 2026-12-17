import React, { useState } from "react";
import { Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
  // Parse markdown lines into structured elements
  const elements = parseMarkdown(content);

  return (
    <div className={cn("space-y-2 text-sm leading-relaxed font-sans", className)}>{elements}</div>
  );
}

function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative my-3 rounded-lg border border-border/80 bg-muted/60 dark:bg-card/90 overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-3 py-1.5 bg-muted/90 dark:bg-muted/30 border-b border-border/60 text-[11px] text-muted-foreground">
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors px-1 py-0.5 rounded cursor-pointer"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              <span className="text-[10px] text-emerald-500">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span className="text-[10px]">Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[11.5px] leading-relaxed text-foreground/90">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function formatInlineText(text: string): React.ReactNode {
  // Simple regex parser for inline bold, italic, inline code
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*.*?\*\*|\*.*?\*|`.*?`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={match.index} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={match.index} className="italic text-foreground/90">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded bg-muted/80 text-[11.5px] font-mono text-foreground font-medium"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : text;
}

function parseMarkdown(raw: string): React.ReactNode[] {
  const lines = raw.split("\n");
  const nodes: React.ReactNode[] = [];

  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let codeLang = "";
  let listBuffer: { type: "ul" | "ol"; items: string[] } | null = null;

  const flushList = () => {
    if (listBuffer) {
      if (listBuffer.type === "ul") {
        nodes.push(
          <ul
            key={`list-${nodes.length}`}
            className="my-2 space-y-1 pl-5 list-disc marker:text-primary"
          >
            {listBuffer.items.map((item, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-foreground/90">
                {formatInlineText(item)}
              </li>
            ))}
          </ul>,
        );
      } else {
        nodes.push(
          <ol
            key={`list-${nodes.length}`}
            className="my-2 space-y-1 pl-5 list-decimal marker:text-primary marker:font-semibold"
          >
            {listBuffer.items.map((item, idx) => (
              <li key={idx} className="text-xs sm:text-sm text-foreground/90">
                {formatInlineText(item)}
              </li>
            ))}
          </ol>,
        );
      }
      listBuffer = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Code blocks
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        // closing
        nodes.push(
          <CodeBlock
            key={`code-${nodes.length}`}
            code={codeBuffer.join("\n")}
            language={codeLang}
          />,
        );
        codeBuffer = [];
        inCodeBlock = false;
        codeLang = "";
      } else {
        // opening
        flushList();
        inCodeBlock = true;
        codeLang = line.trim().slice(3).trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      continue;
    }

    // Horizontal Rule
    if (/^---+$|^===+$/.test(line.trim())) {
      flushList();
      nodes.push(<hr key={`hr-${nodes.length}`} className="my-3 border-border/60" />);
      continue;
    }

    // Headings
    if (line.startsWith("### ")) {
      flushList();
      nodes.push(
        <h4
          key={`h4-${nodes.length}`}
          className="font-serif font-semibold text-sm sm:text-base text-foreground mt-3 mb-1"
        >
          {formatInlineText(line.slice(4))}
        </h4>,
      );
      continue;
    }
    if (line.startsWith("## ")) {
      flushList();
      nodes.push(
        <h3
          key={`h3-${nodes.length}`}
          className="font-serif font-bold text-base sm:text-lg text-foreground mt-3.5 mb-1.5"
        >
          {formatInlineText(line.slice(3))}
        </h3>,
      );
      continue;
    }
    if (line.startsWith("# ")) {
      flushList();
      nodes.push(
        <h2
          key={`h2-${nodes.length}`}
          className="font-serif font-bold text-lg sm:text-xl text-foreground mt-4 mb-2 border-b border-border/40 pb-1"
        >
          {formatInlineText(line.slice(2))}
        </h2>,
      );
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      flushList();
      nodes.push(
        <blockquote
          key={`quote-${nodes.length}`}
          className="border-l-2 border-primary/60 bg-muted/30 pl-3 py-1 my-2 italic text-xs sm:text-sm text-muted-foreground rounded-r"
        >
          {formatInlineText(line.slice(2))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list: - or *
    const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (ulMatch) {
      if (!listBuffer || listBuffer.type !== "ul") {
        flushList();
        listBuffer = { type: "ul", items: [] };
      }
      listBuffer.items.push(ulMatch[1]);
      continue;
    }

    // Ordered list: 1. or 2.
    const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
    if (olMatch) {
      if (!listBuffer || listBuffer.type !== "ol") {
        flushList();
        listBuffer = { type: "ol", items: [] };
      }
      listBuffer.items.push(olMatch[1]);
      continue;
    }

    // Regular paragraph or empty line
    flushList();
    if (line.trim().length === 0) {
      // Empty line spacer
      continue;
    }

    nodes.push(
      <p
        key={`p-${nodes.length}`}
        className="text-xs sm:text-sm leading-relaxed text-foreground/90"
      >
        {formatInlineText(line)}
      </p>,
    );
  }

  flushList();

  if (inCodeBlock && codeBuffer.length > 0) {
    nodes.push(
      <CodeBlock key={`code-${nodes.length}`} code={codeBuffer.join("\n")} language={codeLang} />,
    );
  }

  return nodes;
}
