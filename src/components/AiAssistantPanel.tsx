import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AI_APPS, STARTER_PROMPTS } from "@/lib/aiApps";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { cn } from "@/lib/utils";
import { Check, Copy, ExternalLink, LayoutGrid, Sparkles } from "lucide-react";
import { toast } from "sonner";

export function AiAssistantPanel({
  subjectId,
  materialId,
  subject,
}: {
  subjectId?: string;
  materialId?: string;
  subject?: string;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyPrompt = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(`"${label}" prompt copied — paste into any AI app!`);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      toast.error("Could not copy prompt.");
    }
  };

  return (
    <Card className="border-border/80 shadow-scholar">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> AI Study Apps
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => openAiAssistant({ subject, subjectId, materialId })}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Open AI Apps Drawer</span>
          </Button>
        </div>

        <h2 className="font-serif text-2xl">
          {subject ? `AI Apps for ${subject}` : "Launch your favorite AI app"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Copy a ready-made study prompt and open Gemini, ChatGPT, Claude, NotebookLM, or any other
          AI tool in a new tab.
        </p>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="flex flex-wrap gap-1.5">
          {STARTER_PROMPTS.map((tpl) => {
            const isCopied = copiedId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => void handleCopyPrompt(tpl.id, tpl.buildPrompt(subject), tpl.label)}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
              >
                {isCopied ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3 text-muted-foreground" />
                )}
                <span>Copy: {tpl.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {AI_APPS.map((app) => (
            <a
              key={app.id}
              href={app.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center gap-3 rounded-xl border border-border bg-background p-3 transition-all hover:border-primary/60 hover:bg-card"
            >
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
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-foreground group-hover:text-primary truncate">
                    {app.name}
                  </span>
                  <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0" />
                </div>
                <p className="text-[11px] text-muted-foreground truncate">{app.tagline}</p>
              </div>
            </a>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
