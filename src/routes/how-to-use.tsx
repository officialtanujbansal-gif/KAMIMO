import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BackButton } from "@/components/BackButton";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { openStudyScratchpad } from "@/lib/scratchpadEvents";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { openMusicPlayer } from "@/lib/musicPlayerEvents";
import {
  BookOpen,
  Play,
  FileText,
  FileEdit,
  Sparkles,
  HardDrive,
  Headphones,
  CheckCircle2,
  ArrowRight,
  Zap,
  Laptop,
  Clock,
  ExternalLink,
  ShieldCheck,
  HelpCircle,
} from "lucide-react";

export const Route = createFileRoute("/how-to-use")({
  head: () => ({
    meta: [
      { title: "Core Work & How To Use — Atheneum" },
      {
        name: "description",
        content:
          "Complete scholar guide to Atheneum. How to track YouTube playlists, study documents, live timestamps, screen-aware AI, and background soundscapes.",
      },
      { property: "og:title", content: "Core Work & How To Use — Atheneum" },
      {
        property: "og:description",
        content: "Master the 7-step core study workflow in Atheneum.",
      },
    ],
  }),
  component: HowToUsePage,
});

function HowToUsePage() {
  const CORE_WORKFLOWS = [
    {
      step: "01",
      title: "Subject Matrices & Academic Structure",
      desc: "Courses are modeled as unified study matrices. Create subjects with custom aesthetic colors and categories (STEM, Humanities, Tech, Medicine). All video lectures, papers, and scratchpad marginalia automatically anchor to their respective subject.",
      badge: "CORE ARCHITECTURE",
      sticker: "sticker-emerald",
      stickerText: "STEP 1 ⚡",
      icon: <BookOpen className="h-6 w-6 text-emerald-500" />,
      actionText: "Open Studies Dashboard",
      actionLink: "/dashboard",
      proTips: [
        "Pick distinct colors per subject for rapid visual recognition.",
        "Add course descriptions to give AthenAI richer contextual hints.",
      ],
    },
    {
      step: "02",
      title: "Curriculum Playlists & Video Lectures",
      desc: "Connect whole YouTube playlists or standalone videos. Atheneum syncs per-video timestamps down to the second, marks completed lectures, and displays your last session checkpoint banner so you can resume grinding immediately.",
      badge: "PLAYLIST TELEMETRY",
      sticker: "sticker-pink",
      stickerText: "STEP 2 🎥",
      icon: <Play className="h-6 w-6 text-rose-500 fill-current" />,
      actionText: "Browse Shared Library",
      actionLink: "/shared",
      proTips: [
        "Playback position is saved automatically every 3 seconds.",
        "Toggle 'Watch Complete' to update your curriculum progress bar.",
      ],
    },
    {
      step: "03",
      title: "Academic Document Vault & In-App Reader",
      desc: "Drop PDF research papers, Word (.docx) lecture outlines, text notes, and presentations directly into your local vault. Read inside the distraction-free Fullscreen Reader with page zoom, rotation, and instant offline retrieval.",
      badge: "DOCUMENT ENGINE",
      sticker: "sticker-cyan",
      stickerText: "STEP 3 📄",
      icon: <FileText className="h-6 w-6 text-sky-500" />,
      actionText: "Drop Files in Vault",
      actionLink: "/documents/upload",
      proTips: [
        "PDFs render via high-performance web workers.",
        "Word documents (.docx) convert cleanly into semantic, readable text.",
      ],
    },
    {
      step: "04",
      title: "Study Scratchpad & Clickable Timestamp Notes",
      desc: "Open the sliding Scratchpad drawer from the bottom-left anytime. Clicking the clock button stamps the active lecture's current timestamp (e.g. [12:45]) directly into your markdown marginalia. Later, clicking that timestamp button jumps the video player to that exact moment!",
      badge: "LIVE MARGINALIA",
      sticker: "sticker-yellow",
      stickerText: "STEP 4 📝",
      icon: <FileEdit className="h-6 w-6 text-amber-500" />,
      onClick: () => openStudyScratchpad(),
      actionText: "Launch Scratchpad",
      proTips: [
        "Supports full Markdown formatting (headings, lists, code blocks).",
        "Download your notes as an archival .md file with one click.",
      ],
    },
    {
      step: "05",
      title: "Screen-Aware AI Study Intelligence (AthenAI)",
      desc: "AthenAI sits at the bottom-right or header. It automatically observes your onscreen context — including active lecture titles, open document excerpts, and syllabus topics — to generate instant 3-question practice quizzes, executive summaries, or formula extraction sheets.",
      badge: "SCREEN-AWARE AI",
      sticker: "sticker-holo",
      stickerText: "STEP 5 🧠",
      icon: <Sparkles className="h-6 w-6 text-purple-500" />,
      onClick: () => openAiAssistant(),
      actionText: "Ask AthenAI Tutor",
      proTips: [
        "Toggle 'Screen Access' on/off depending on whether you want contextual or general help.",
        "Expand the drawer width for side-by-side reading and quizzing.",
      ],
    },
    {
      step: "06",
      title: "Study Beats & Procedural Soundscapes",
      desc: "Never study in silence. The Background Music & Ambience player features zero-latency procedural nature sounds (Rain, Waves, Brown Noise, 432Hz Drone, Cafe Murmur, Vinyl Crackle) generated via the Web Audio API, plus linkable streaming from Spotify, YouTube Music, Apple Music, and Amazon Music.",
      badge: "AUDIO ENGINE",
      sticker: "sticker-purple",
      stickerText: "STEP 6 🎧",
      icon: <Headphones className="h-6 w-6 text-teal-500" />,
      onClick: () => openMusicPlayer(),
      actionText: "Open Beats Player",
      proTips: [
        "Mix multiple nature sounds together (e.g. Rain + Vinyl Crackle).",
        "Save your favorite Spotify or YouTube Music study playlists.",
      ],
    },
    {
      step: "07",
      title: "100% Data Sovereignty & Vault Stash",
      desc: "Atheneum guarantees strict data ownership. All your subject configurations, marginalia notes, and telemetry live inside your browser and can sync to your own personal Google Drive folder. Export a complete JSON backup stash or purge offline blobs anytime.",
      badge: "ZERO LOCK-IN",
      sticker: "sticker-emerald",
      stickerText: "STEP 7 🛡️",
      icon: <HardDrive className="h-6 w-6 text-emerald-500" />,
      onClick: () => openVaultStash(),
      actionText: "Manage Vault Stash",
      proTips: [
        "Click 'Download Vault Stash JSON' for an offline portable backup.",
        "Connect your Google Drive in Profile Menu to sync without proprietary lock-in.",
      ],
    },
  ];

  return (
    <div className="relative min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary overflow-x-hidden font-body">
      {/* Gridscape Architectural Matrix Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0 gridscape-bg gridscape-mask opacity-80"
        aria-hidden="true"
      />
      <div
        className="fixed top-20 left-1/2 -translate-x-1/2 w-[48rem] h-[22rem] bg-primary/10 rounded-full blur-3xl pointer-events-none z-0 animate-glow-pulse"
        aria-hidden="true"
      />

      {/* Top Header */}
      <header className="relative z-10 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group lossless-press">
            <span className="flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shrink-0">
              <AtheneumLogo size={32} />
            </span>
            <div className="flex flex-col">
              <span className="font-heading font-bold text-lg leading-tight tracking-tight text-foreground group-hover:text-primary transition-colors">
                Atheneum
              </span>
              <span className="gridscape-coord text-[9px] text-muted-foreground/70 tracking-wider">
                PRECISION STUDY MANAGEMENT
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              asChild
              size="sm"
              className="lossless-press text-xs h-8.5 font-subhead font-bold"
            >
              <Link to="/dashboard">Go to Studies</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Guide Content */}
      <main className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BackButton label="Back to previous" fallback="/dashboard" />

        {/* Hero Section */}
        <div className="space-y-4 border-b border-border/80 pb-8 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border/80 bg-card text-[11px] gridscape-coord text-muted-foreground shadow-2xs font-mono">
              <HelpCircle className="h-3.5 w-3.5 text-primary" />
              <span>THE COMPLETE SCHOLAR PLAYBOOK</span>
            </div>
            <span className="sticker-badge sticker-holo text-[9px] py-0">
              CORE WORK ARCHITECTURE 🔥
            </span>
          </div>

          <h1 className="font-heading text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            How To Use Atheneum &amp; Core Work
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-muted-foreground leading-relaxed">
            Atheneum unites course curriculum playlists, research readings, live timestamp
            marginalia, screen-aware AI tutoring, and background study soundscapes into one
            distraction-free workspace.
          </p>

          <div className="pt-2 flex flex-wrap gap-2 justify-center sm:justify-start">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openMusicPlayer()}
              className="h-8 text-xs gap-1.5 font-subhead font-semibold"
            >
              <Headphones className="h-3.5 w-3.5 text-emerald-500" />
              <span>Study Beats &amp; Ambience</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openStudyScratchpad()}
              className="h-8 text-xs gap-1.5 font-subhead font-semibold"
            >
              <FileEdit className="h-3.5 w-3.5 text-amber-500" />
              <span>Study Scratchpad</span>
            </Button>
          </div>
        </div>

        {/* Step-by-Step Cards */}
        <div className="mt-10 space-y-8">
          {CORE_WORKFLOWS.map((wf) => (
            <div
              key={wf.step}
              className="p-6 rounded-2xl border border-border/80 bg-card/80 shadow-md hover:border-primary/40 transition-all space-y-4 group"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-background border border-border/70 shadow-2xs group-hover:scale-105 transition-transform">
                    {wf.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-primary">{wf.step}</span>
                      <h2 className="text-base sm:text-lg font-heading font-bold text-foreground">
                        {wf.title}
                      </h2>
                      <span className={`sticker-badge ${wf.sticker} text-[8px] py-0`}>
                        {wf.stickerText}
                      </span>
                    </div>
                    <Badge variant="outline" className="text-[9px] uppercase font-mono mt-0.5">
                      {wf.badge}
                    </Badge>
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
                    <Zap className="h-3 w-3 text-amber-500" />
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
          <h3 className="font-heading font-bold text-base text-foreground flex items-center gap-2">
            <span>⚡ Essential Keyboard Shortcuts &amp; Hotkeys</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Universal Spotlight Search:</span>
              <kbd className="px-2 py-0.5 rounded border bg-background font-mono font-bold text-[11px]">
                ⌘K / Ctrl+K
              </kbd>
            </div>
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Study Beats &amp; Ambience:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openMusicPlayer()}
                className="h-6 text-[10px] font-bold text-teal-600 dark:text-teal-400"
              >
                Open Beats
              </Button>
            </div>
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Slide Study Scratchpad:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openStudyScratchpad()}
                className="h-6 text-[10px] font-bold"
              >
                Bottom-Left Widget
              </Button>
            </div>
            <div className="p-3 rounded-xl border bg-card/60 flex items-center justify-between">
              <span className="text-muted-foreground">Slide AthenAI Intelligence:</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openAiAssistant()}
                className="h-6 text-[10px] font-bold"
              >
                Bottom-Right Widget
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
