import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  NotebookPen,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type NotesTab = "scratchpad" | "apps";

type AttachedNoteLink = {
  id: string;
  title: string;
  url: string;
  app: string;
};

const NOTES_APPS = [
  {
    id: "notion",
    name: "Notion",
    desc: "All-in-one docs, wikis & databases",
    url: "https://www.notion.so/",
    badge: "N",
    accent: "from-zinc-700 to-zinc-900 text-white border-white/20",
  },
  {
    id: "keep",
    name: "Google Keep",
    desc: "Quick sticky notes & checklists",
    url: "https://keep.google.com/",
    badge: "K",
    accent: "from-amber-400 to-yellow-500 text-[#1c1604] border-amber-300/60",
  },
  {
    id: "docs",
    name: "Google Docs",
    desc: "Clean cloud documents & essays",
    url: "https://docs.google.com/",
    badge: "D",
    accent: "from-blue-500 to-sky-600 text-white border-blue-400/50",
  },
  {
    id: "obsidian",
    name: "Obsidian",
    desc: "Local-first linked Markdown vault",
    url: "https://obsidian.md/",
    badge: "O",
    accent: "from-purple-600 to-violet-800 text-white border-purple-400/50",
  },
  {
    id: "onenote",
    name: "OneNote",
    desc: "Subject notebooks & ink notes",
    url: "https://www.onenote.com/notebooks",
    badge: "1",
    accent: "from-fuchsia-600 to-purple-800 text-white border-fuchsia-400/50",
  },
  {
    id: "apple-notes",
    name: "Apple Notes",
    desc: "Synced iCloud notes & sketches",
    url: "https://www.icloud.com/notes/",
    badge: "A",
    accent: "from-yellow-300 to-amber-400 text-[#1a1506] border-yellow-200/70",
  },
  {
    id: "evernote",
    name: "Evernote",
    desc: "Clipped articles & study binders",
    url: "https://www.evernote.com/",
    badge: "E",
    accent: "from-emerald-500 to-green-700 text-white border-emerald-400/50",
  },
  {
    id: "craft",
    name: "Craft",
    desc: "Structured study pages & cards",
    url: "https://www.craft.do/",
    badge: "C",
    accent: "from-indigo-500 to-slate-800 text-white border-indigo-400/50",
  },
  {
    id: "logseq",
    name: "Logseq",
    desc: "Outliner & spaced-repetition notes",
    url: "https://logseq.com/",
    badge: "L",
    accent: "from-teal-500 to-cyan-700 text-white border-teal-400/50",
  },
  {
    id: "excalidraw",
    name: "Excalidraw",
    desc: "Hand-drawn diagrams & mind maps",
    url: "https://excalidraw.com/",
    badge: "X",
    accent: "from-violet-500 to-indigo-600 text-white border-violet-300/50",
  },
];

function isSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function detectAppLabel(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes("notion.")) return "Notion";
  if (lower.includes("keep.google.")) return "Google Keep";
  if (lower.includes("docs.google.")) return "Google Docs";
  if (lower.includes("onenote.")) return "OneNote";
  if (lower.includes("icloud.com")) return "Apple Notes";
  if (lower.includes("evernote.")) return "Evernote";
  if (lower.includes("craft.do")) return "Craft";
  if (lower.includes("excalidraw.")) return "Excalidraw";
  return "Note Link";
}

export function NotesAppsModal({
  open,
  onOpenChange,
  subjectId,
  subjectName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId?: string;
  subjectName: string;
}) {
  const storageKey = `kamimo_desk_notes_${subjectId || "global"}`;
  const linksKey = `kamimo_desk_note_links_${subjectId || "global"}`;

  const [tab, setTab] = useState<NotesTab>("scratchpad");
  const [noteText, setNoteText] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [attachedLinks, setAttachedLinks] = useState<AttachedNoteLink[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const hasUnsavedLinkDraft = Boolean(open && (newTitle.trim() || newUrl.trim()));
  useUnsavedChangesWarning(hasUnsavedLinkDraft);

  useEffect(() => {
    if (!open) return;
    setUrlError(null);
    setConfirmDiscard(false);
    try {
      const saved = window.localStorage.getItem(storageKey);
      setNoteText(saved ?? "");
      const rawLinks = window.localStorage.getItem(linksKey);
      if (rawLinks) {
        const parsed = JSON.parse(rawLinks) as AttachedNoteLink[];
        setAttachedLinks(Array.isArray(parsed) ? parsed : []);
      } else {
        setAttachedLinks([]);
      }
    } catch {
      // ignore storage errors
    }
  }, [open, storageKey, linksKey]);

  const handleOpenChange = (next: boolean) => {
    if (!next && hasUnsavedLinkDraft) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) {
      setUrlError(null);
      setConfirmDiscard(false);
    }
    onOpenChange(next);
  };

  const handleNoteChange = (next: string) => {
    setNoteText(next);
    try {
      window.localStorage.setItem(storageKey, next);
      setSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    } catch {
      // ignore quota errors
    }
  };

  const wordCount = useMemo(() => {
    const trimmed = noteText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [noteText]);

  const handleCopy = async () => {
    if (!noteText.trim()) return;
    try {
      await navigator.clipboard.writeText(noteText);
      setCopied(true);
      toast.success("Notes copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy notes");
    }
  };

  const handleDownload = () => {
    if (!noteText.trim()) {
      toast.info("Write some notes first to export.");
      return;
    }
    const safeName = subjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "kamimo";
    const blob = new Blob([`# ${subjectName} — Notes\n\n${noteText}\n`], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeName}-notes.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Markdown note");
  };

  const persistLinks = (next: AttachedNoteLink[]) => {
    setAttachedLinks(next);
    try {
      window.localStorage.setItem(linksKey, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  };

  const handleAttachLink = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = isSafeHttpUrl(newUrl);
    if (!safeUrl) {
      setUrlError("Please enter a valid Notion, Google Docs, or web URL (https://…).");
      document.getElementById("notes-attach-url")?.focus();
      return;
    }
    setUrlError(null);
    const app = detectAppLabel(safeUrl);
    const title = newTitle.trim() || `${subjectName} — ${app}`;
    const entry: AttachedNoteLink = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title,
      url: safeUrl,
      app,
    };
    persistLinks([entry, ...attachedLinks]);
    setNewTitle("");
    setNewUrl("");
    setConfirmDiscard(false);
    toast.success(`Attached ${app} link`);
  };

  const handleRemoveLink = (id: string) => {
    persistLinks(attachedLinks.filter((l) => l.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl max-h-[86vh] flex flex-col border-amber-300/35 bg-[#12101d]/96 text-[#f6f1e6] backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.88)] overflow-hidden">
        <DialogHeader className="space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle className="flex items-center gap-2.5 text-lg font-bold text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-yellow-400 to-orange-400 text-[#1b1406] shadow-[0_0_20px_rgba(251,191,36,0.38)]">
                <NotebookPen className="h-5 w-5" />
              </span>
              <span className="flex flex-col leading-tight">
                <span>Notepad &amp; Notes Apps</span>
                <span className="font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-amber-200/80">
                  {subjectName} · Scratchpad · Notion · Keep · Docs
                </span>
              </span>
            </DialogTitle>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab("scratchpad")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  tab === "scratchpad"
                    ? "border-amber-300/80 bg-amber-400/20 text-amber-100"
                    : "border-white/12 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white",
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Scratchpad</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("apps")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  tab === "apps"
                    ? "border-cyan-300/80 bg-cyan-400/20 text-cyan-100"
                    : "border-white/12 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white",
                )}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Notion &amp; Notes Apps</span>
                {attachedLinks.length > 0 && (
                  <span className="rounded-full bg-white/15 px-1.5 py-0.2 font-mono text-[10px] text-white">
                    {attachedLinks.length}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                openAiAssistant({ subject: subjectName, subjectId });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300/35 bg-cyan-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-400/20 transition-colors cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#fde047]" />
              <span>AI Apps</span>
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pt-1 pr-1 space-y-4 holo-scrollbar">
          {/* ---------------- TAB 1: BUILT-IN SCRATCHPAD ---------------- */}
          {tab === "scratchpad" && (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border-2 border-[#d4b878]/50 bg-[#fbf6e9] text-[#1f1a14] shadow-inner">
                <div className="flex items-center justify-between border-b border-[#d9c79b] bg-[#f2e8cf] px-3.5 py-2 text-[11px] font-mono text-[#5f4d2d]">
                  <span className="font-bold uppercase tracking-wider truncate">
                    {subjectName} — Quick Notes
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {wordCount} words{savedAt ? ` · Saved ${savedAt}` : " · Auto-saves locally"}
                  </span>
                </div>
                <textarea
                  value={noteText}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  placeholder="Jot down formulas, lecture timestamps, key takeaways, or paste your Notion outline here…"
                  rows={11}
                  className="w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-[#1c1813] placeholder:text-[#8b7a5b] focus:outline-none font-sans"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleCopy}
                    disabled={!noteText.trim()}
                    title={!noteText.trim() ? "Write some notes first before copying" : undefined}
                    className="h-8 border-white/20 bg-white/6 text-white hover:bg-white/15 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {copied ? (
                      <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleDownload}
                    disabled={!noteText.trim()}
                    title={!noteText.trim() ? "Write some notes first before exporting" : undefined}
                    className="h-8 border-white/20 bg-white/6 text-white hover:bg-white/15 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    <span>Export .md</span>
                  </Button>
                </div>

                {noteText.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      handleNoteChange("");
                      toast.info("Cleared scratchpad");
                    }}
                    className="h-8 text-xs text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 cursor-pointer"
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    <span>Clear</span>
                  </Button>
                )}
              </div>

              {/* Quick attach bar right under scratchpad */}
              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400 mr-1">
                  Quick open:
                </span>
                {NOTES_APPS.slice(0, 4).map((app) => (
                  <a
                    key={`q-${app.id}`}
                    href={app.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-300/60 hover:bg-white/12 hover:text-white transition-colors"
                  >
                    <span>{app.name}</span>
                    <ExternalLink className="h-3 w-3 opacity-65" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* ---------------- TAB 2: NOTION & NOTES APPS + ATTACHED LINKS ---------------- */}
          {tab === "apps" && (
            <div className="space-y-4">
              {confirmDiscard && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs text-amber-100"
                >
                  <span className="font-medium">Discard your unattached note link draft?</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirmDiscard(false)}
                      className="h-7 px-2 text-xs text-white hover:bg-white/15"
                    >
                      Keep editing
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setNewTitle("");
                        setNewUrl("");
                        setUrlError(null);
                        setConfirmDiscard(false);
                        onOpenChange(false);
                      }}
                      className="h-7 px-2.5 text-xs"
                    >
                      Discard
                    </Button>
                  </div>
                </div>
              )}

              {/* Attach custom Notion / Google Docs / Note URL */}
              <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3.5 space-y-2.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200 block">
                  Attach Your Notion Page, Google Doc, or Note Link ({subjectName})
                </span>
                <form noValidate onSubmit={handleAttachLink} className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2">
                    <Input
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Title (e.g. Chapter 3 Summary)"
                      aria-label="Note link title"
                      className="h-9 bg-black/40 border-white/15 text-xs text-white placeholder:text-slate-300"
                    />
                    <Input
                      id="notes-attach-url"
                      value={newUrl}
                      onChange={(e) => {
                        setNewUrl(e.target.value);
                        if (urlError) setUrlError(null);
                      }}
                      placeholder="Paste Notion, Google Docs, Keep, or note URL…"
                      aria-label="Note link URL"
                      aria-invalid={Boolean(urlError)}
                      aria-describedby={urlError ? "notes-attach-url-error" : undefined}
                      className={cn(
                        "h-9 bg-black/40 text-xs text-white placeholder:text-slate-300",
                        urlError
                          ? "border-rose-400 focus-visible:ring-rose-400"
                          : "border-white/15",
                      )}
                    />
                    <Button
                      type="submit"
                      size="sm"
                      className="h-9 bg-amber-300 text-[#1b1406] hover:bg-amber-200 font-bold cursor-pointer"
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      <span>Attach</span>
                    </Button>
                  </div>
                  {urlError && (
                    <p
                      id="notes-attach-url-error"
                      role="alert"
                      className="text-xs font-medium text-rose-300"
                    >
                      {urlError}
                    </p>
                  )}
                </form>

                {attachedLinks.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {attachedLinks.map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2"
                      >
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-w-0 flex-1 items-center gap-2 hover:text-amber-200 transition-colors"
                        >
                          <span className="rounded bg-white/12 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-cyan-200 shrink-0">
                            {link.app}
                          </span>
                          <span className="truncate text-xs font-semibold text-white">
                            {link.title}
                          </span>
                          <ExternalLink className="h-3 w-3 text-slate-300 shrink-0" />
                        </a>
                        <ActionTooltip label={`Remove ${link.title}`}>
                          <button
                            type="button"
                            onClick={() => handleRemoveLink(link.id)}
                            aria-label={`Remove ${link.title}`}
                            className="text-slate-300 hover:text-rose-300 cursor-pointer p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </ActionTooltip>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Popular Notes Apps Grid */}
              <div className="space-y-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-200 block px-0.5">
                  Launch Notes &amp; Knowledge Apps
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {NOTES_APPS.map((app) => (
                    <a
                      key={app.id}
                      href={app.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center gap-3 rounded-xl border border-white/12 bg-white/[0.04] p-3 hover:border-amber-300/60 hover:bg-white/[0.09] transition-all"
                    >
                      <span
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br text-sm font-black shadow-md",
                          app.accent,
                        )}
                      >
                        {app.badge}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-bold text-white group-hover:text-amber-200 transition-colors">
                          <span className="truncate">{app.name}</span>
                          <ExternalLink className="h-3 w-3 opacity-60 shrink-0" />
                        </p>
                        <p className="truncate text-[11px] text-slate-400">{app.desc}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
