import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BackButton } from "@/components/BackButton";
import { KamimoWordmark } from "@/components/AtheneumLogo";
import { LiveHeaderClock } from "@/components/LiveHeaderClock";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { openVaultStash } from "@/lib/vaultStashEvents";
import {
  BookOpen,
  Play,
  FileText,
  Sparkles,
  HardDrive,
  ArrowRight,
  Zap,
  HelpCircle,
} from "lucide-react";

export const Route = createFileRoute("/how-to-use")({
  head: () => ({
    meta: [
      { title: "Core Work & How To Use — Kamimo" },
      {
        name: "description",
        content:
          "Complete scholar guide to Kamimo. How to organize subjects, track YouTube playlists, read local PDFs in Kamimo, and save study data on your PC.",
      },
      { property: "og:title", content: "Core Work & How To Use — Kamimo" },
      {
        property: "og:description",
        content: "Master the 5-step core study workflow in Kamimo.",
      },
    ],
  }),
  component: HowToUsePage,
});

function HowToUsePage() {
  const CORE_WORKFLOWS = [
    {
      step: "01",
      title: "Structured Subjects & Reading Curricula",
      desc: "Courses are organized as focused study subjects with custom archival colors and categories. All video lectures, PDF papers, and marginalia notes stay anchored to their respective subject on your PC.",
      badge: "Step 01 · Structure",
      icon: <BookOpen className="h-5 w-5 text-primary" />,
      actionText: "Open Studies Dashboard",
      actionLink: "/dashboard",
      proTips: [
        "Pick distinct colors per subject for rapid visual recognition.",
        "Add course descriptions to keep your study goals and context handy when copying to AI apps.",
      ],
    },
    {
      step: "02",
      title: "Curriculum Playlists & Video Lectures",
      desc: "Connect whole YouTube playlists or standalone videos. Kamimo syncs per-video timestamps down to the second, marks completed lectures, and displays your last session checkpoint banner so you can resume grinding immediately.",
      badge: "Step 02 · Lectures",
      icon: <Play className="h-5 w-5 text-[#DC2626] dark:text-[#F87171] fill-current" />,
      actionText: "Browse Shared Library",
      actionLink: "/shared",
      proTips: [
        "Playback position is saved automatically every 3 seconds.",
        "Toggle 'Watch Complete' to update your curriculum progress bar.",
      ],
    },
    {
      step: "03",
      title: "Integrated File & PDF Reading Inside Chapters",
      desc: "Attach PDFs, Word documents (.docx), slides, or text notes as chapters inside any subject book. The reader appears only when you open a chapter or file — keeping your library shelves quiet and distraction-free.",
      badge: "Step 03 · Chapters",
      icon: <FileText className="h-5 w-5 text-primary" />,
      actionText: "Browse Library Vault",
      actionLink: "/documents",
      proTips: [
        "PDFs render locally with zoom, search, thumbnails, and reading position saved on your PC.",
        "Word documents (.docx) open cleanly right inside your opened book spread.",
      ],
    },
    {
      step: "04",
      title: "Quick-Launch AI Apps (Gemini, ChatGPT, Claude & more)",
      desc: "Open the AI Apps hub from the bottom-right button, the desk Notes, or inside the PDF companion drawer to copy ready-made study prompts and launch Gemini, ChatGPT, Claude, NotebookLM, Perplexity, and more.",
      badge: "Step 04 · AI Apps",
      icon: <Sparkles className="h-5 w-5 text-primary" />,
      onClick: () => openAiAssistant(),
      actionText: "Open AI Apps Hub",
      proTips: [
        "Click any starter prompt chip (Summarize, Quiz, Flashcards) to copy it with your active context.",
        "Every AI app link opens in a fresh tab so your study desk stays right where you left it.",
      ],
    },
    {
      step: "05",
      title: "100% Data Sovereignty & PC Storage",
      desc: "All your subject configurations, PDF reading progress, and marginalia live on your PC and can mirror to a chosen local PC folder or optional Google Drive folder. Export or restore a JSON backup anytime.",
      badge: "Step 05 · PC Storage",
      icon: <HardDrive className="h-5 w-5 text-primary" />,
      onClick: () => openVaultStash(),
      actionText: "Manage PC Vault",
      proTips: [
        "Export a complete JSON vault backup or import one on another PC.",
        "Connect a folder on your PC in Settings > Storage for automatic local mirroring.",
      ],
    },
  ];

  return (
    <div className="atheneum-css-scene relative min-h-screen text-foreground selection:bg-primary/20 selection:text-primary overflow-x-hidden">
      <div aria-hidden="true" className="atheneum-css-grid pointer-events-none fixed inset-0 z-0" />
      {/* Top Header */}
      <header className="relative z-10 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[2px] w-full opacity-85" />
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center group whitespace-nowrap shrink-0">
            <KamimoWordmark height={46} />
          </Link>

          <div className="flex items-center gap-3 shrink-0">
            <LiveHeaderClock className="hidden sm:inline-flex" />
            <Button
              asChild
              size="sm"
              className="atheneum-vault-btn text-xs h-8.5 px-4 rounded-full font-semibold"
            >
              <Link to="/dashboard">Open Library</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Guide Content */}
      <main className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BackButton label="Back to Previous Page" fallback="/dashboard" />

        {/* Hero Section */}
        <div className="space-y-4 border-b border-border pb-8 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-primary">
            <HelpCircle className="h-3.5 w-3.5" />
            <span>The Scholar Playbook</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            How To Use Kamimo
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
            Kamimo unites course curriculum playlists, local PDF reading, and optional AI tutoring
            into one calm, distraction-free workspace.
          </p>
        </div>

        {/* Step-by-Step Cards */}
        <div className="mt-10 space-y-8">
          {CORE_WORKFLOWS.map((wf) => (
            <div key={wf.step} className="atheneum-bento-card p-6 space-y-4 group">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-background border border-border/70 shadow-2xs group-hover:scale-105 transition-transform">
                    {wf.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-primary">{wf.step}</span>
                      <h2 className="text-base sm:text-lg font-serif font-semibold text-foreground">
                        {wf.title}
                      </h2>
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground uppercase tracking-wider">
                      {wf.badge}
                    </span>
                  </div>
                </div>

                {wf.actionLink ? (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-8 px-3 text-xs font-semibold shrink-0 gap-1 font-subhead"
                  >
                    <Link to={wf.actionLink}>
                      <span>{wf.actionText}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </Button>
                ) : wf.onClick ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={wf.onClick}
                    className="h-8 px-3 text-xs font-semibold shrink-0 gap-1 font-subhead"
                  >
                    <span>{wf.actionText}</span>
                    <Zap className="h-3 w-3 text-[#EAB308] dark:text-[#FACC15]" />
                  </Button>
                ) : null}
              </div>

              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">{wf.desc}</p>

              {/* Pro Tips Box */}
              <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-foreground text-[11px]">
                  <Sparkles className="h-3 w-3 text-primary" />
                  <span>Scholarly Pro Tips</span>
                </div>
                <ul className="space-y-1 text-muted-foreground list-disc list-inside text-[11px] sm:text-xs">
                  {wf.proTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        {/* Global Shortcuts Reference */}
        <div className="mt-12 p-6 rounded-2xl border border-border/80 bg-muted/20 space-y-4">
          <h3 className="font-serif font-bold text-base text-foreground flex items-center gap-2">
            <span>Essential Keyboard Shortcuts &amp; Hotkeys</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Universal Spotlight Search:</span>
              <kbd className="px-2 py-0.5 rounded border bg-background font-mono font-bold text-[11px]">
                ⌘K / Ctrl+K
              </kbd>
            </div>
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Open AI Apps Launcher:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openAiAssistant()}
                className="h-6 text-[10px] font-bold"
              >
                Open Hub
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
