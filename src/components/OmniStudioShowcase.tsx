import { useState } from "react";
import {
  Layers,
  Sparkles,
  Activity,
  ListVideo,
  NotebookPen,
  Compass,
  Cpu,
  TrendingUp,
  FolderInput,
  ChevronRight,
  Disc3,
  CheckCircle2,
  Play,
  RotateCcw,
  Zap,
  ShieldCheck,
  Maximize2,
  Terminal,
  Clock,
  BookOpen,
} from "lucide-react";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

export type OmniTabType = "goals" | "features" | "process";

export interface OmniCardItem {
  id: string;
  tab: OmniTabType;
  coord: string;
  iconName: string;
  iconColorClass: string;
  iconBgClass: string;
  title: string;
  description: string;
  tag: string;
  details: {
    specification: string;
    architectureType: string;
    metrics: { label: string; value: string }[];
    interactiveTip: string;
  };
}

const OMNI_CARDS_DATA: Record<OmniTabType, OmniCardItem[]> = {
  goals: [
    {
      id: "goal-01",
      tab: "goals",
      coord: "GOAL 01 // UNIFICATION",
      iconName: "layers",
      iconColorClass: "text-sky-600 dark:text-sky-400",
      iconBgClass: "bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800/60",
      title: "Eliminate Context Switching",
      description: "One architectural screen for your entire academic curriculum.",
      tag: "100% Focused Screen Space",
      details: {
        specification:
          "Synthesizes YouTube video lectures, Google Drive PDFs, Docx readers, and marginalia into a single high-performance viewport without external tabs.",
        architectureType: "Single-Viewport Workspace Topology",
        metrics: [
          { label: "Tab Reductions", value: "-85%" },
          { label: "Cognitive Load", value: "Minimised" },
          { label: "Active Viewport", value: "100% Screen Space" },
        ],
        interactiveTip:
          "Simulate switching between syllabus lectures and reading notes seamlessly below.",
      },
    },
    {
      id: "goal-02",
      tab: "goals",
      coord: "GOAL 02 // INTELLIGENCE",
      iconName: "athenai",
      iconColorClass: "text-blue-600 dark:text-blue-400",
      iconBgClass: "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/60",
      title: "Accelerate Active Recall with AthenAI",
      description: "Contextual AI marginalia that reads what you are studying.",
      tag: "Zero Hallucination Context Window",
      details: {
        specification:
          "Gemini 2.5 context injection continuously parses the current video second or document paragraph to offer Socratic dialogue without losing context.",
        architectureType: "Sub-Second In-Context Retrieval",
        metrics: [
          { label: "Latency", value: "< 240ms" },
          { label: "Model", value: "Deep Gemini 2.5" },
          { label: "Accuracy", value: "Zero Hallucination" },
        ],
        interactiveTip:
          "Trigger real-time active recall questions matched to syllabus chapters in the interactive matrix.",
      },
    },
    {
      id: "goal-03",
      tab: "goals",
      coord: "GOAL 03 // TELEMETRY",
      iconName: "activity",
      iconColorClass: "text-emerald-600 dark:text-emerald-400",
      iconBgClass:
        "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60",
      title: "Lossless Study Telemetry & Mastery",
      description: "Never lose your exact second of video playback or study notes.",
      tag: "Sub-Second State Persistence",
      details: {
        specification:
          "Sub-second heartbeat synchronization writes exact video timestamps and read percentages directly into persistent local and cloud storage.",
        architectureType: "Lossless Delta Persistence Engine",
        metrics: [
          { label: "Sync Fidelity", value: "Sub-Second" },
          { label: "State Loss", value: "0.00%" },
          { label: "Offline Buffer", value: "Active" },
        ],
        interactiveTip:
          "Observe millisecond precision telemetry syncing in the live interactive matrix.",
      },
    },
  ],
  features: [
    {
      id: "feat-01",
      tab: "features",
      coord: "FEATURE 01 // SYNC",
      iconName: "youtube",
      iconColorClass: "text-rose-500 dark:text-rose-400",
      iconBgClass: "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60",
      title: "YouTube Lecture & Playlist Ingestion",
      description: "Embed full courses or single lectures with zero distraction.",
      tag: "Auto-Resume Timestamps",
      details: {
        specification:
          "Direct playlist queue ingestion with automated title extraction, instant thumbnail caching, and non-distracting player controls.",
        architectureType: "High-Fidelity Media Stream Engine",
        metrics: [
          { label: "Supported Formats", value: "Single & Playlists" },
          { label: "Distraction Level", value: "Zero (No Ads/Recs)" },
          { label: "Auto-Resume", value: "100% Guaranteed" },
        ],
        interactiveTip: "Test instantaneous queue parsing and simulated zero-distraction playback.",
      },
    },
    {
      id: "feat-02",
      tab: "features",
      coord: "FEATURE 02 // INTELLIGENCE",
      iconName: "athenai",
      iconColorClass: "text-blue-600 dark:text-blue-400",
      iconBgClass: "bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/60",
      title: "Context-Aware AthenAI Studio Tutor",
      description: "Your scholarly assistant embedded directly beside your syllabus.",
      tag: "Deep Gemini 2.5 Intelligence",
      details: {
        specification:
          "Live study buddy capable of explaining difficult lecture proofs, generating flashcards, and summarizing dense PDFs on the fly.",
        architectureType: "Multimodal Academic Socratic Agent",
        metrics: [
          { label: "Capabilities", value: "Flashcards, Quiz, Summary" },
          { label: "Context Window", value: "Full Lecture Scope" },
          { label: "Response Mode", value: "Socratic Precision" },
        ],
        interactiveTip: "Explore instant flashcard synthesis and concept breakdown prompts below.",
      },
    },
    {
      id: "feat-03",
      tab: "features",
      coord: "FEATURE 03 // MARGINALIA",
      iconName: "notepad",
      iconColorClass: "text-amber-600 dark:text-amber-400",
      iconBgClass: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60",
      title: "Inline Marginalia & Floating Scratchpad",
      description: "Capture profound reflections beside every lecture timestamp.",
      tag: "Auto-Saved Markdown",
      details: {
        specification:
          "Rich markdown margin editor linked to exact video timestamps with instant cloud synchronization and exportable study notes.",
        architectureType: "Timestamped Kinetic Scratchpad",
        metrics: [
          { label: "Persistence", value: "Auto-Debounced" },
          { label: "Format", value: "GitHub Flavored Markdown" },
          { label: "Timestamp Link", value: "1-Click Jump" },
        ],
        interactiveTip:
          "Try the live markdown typing simulation and timestamp capture in the matrix sandbox.",
      },
    },
  ],
  process: [
    {
      id: "step-01",
      tab: "process",
      coord: "STEP 01 // INITIALIZE",
      iconName: "compass",
      iconColorClass: "text-cyan-600 dark:text-cyan-400",
      iconBgClass: "bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200 dark:border-cyan-800/60",
      title: "Create Subject Vaults",
      description: "Set up color-coded architectural spaces for each course.",
      tag: "Unlimited Subject Vaults",
      details: {
        specification:
          "Architectural subject vaults allow you to categorize complex university modules, assign hex themes, and isolate syllabi.",
        architectureType: "Modular Curriculum Hierarchy",
        metrics: [
          { label: "Vault Limit", value: "Unlimited" },
          { label: "Color Themes", value: "Full Spectrum Hex" },
          { label: "Organization", value: "Hierarchical Nodes" },
        ],
        interactiveTip: "Select color presets to see live subject vault theme generation.",
      },
    },
    {
      id: "step-02",
      tab: "process",
      coord: "STEP 02 // CURATE",
      iconName: "folder",
      iconColorClass: "text-purple-600 dark:text-purple-400",
      iconBgClass: "bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800/60",
      title: "Ingest Lectures & Documents",
      description: "Populate your vault with YouTube playlists and Drive PDFs.",
      tag: "Instant Zero-Loss Ingestion",
      details: {
        specification:
          "Zero-latency parser ingests full 100+ video YouTube playlists and securely connects personal Google Drive study materials.",
        architectureType: "Multi-Source Document Pipeline",
        metrics: [
          { label: "Ingestion Speed", value: "Instantaneous" },
          { label: "Drive Scoping", value: "drive.file (Strict)" },
          { label: "Supported Files", value: "PDF, DOCX, Video" },
        ],
        interactiveTip: "Simulate importing a 12-lecture university playlist with one click.",
      },
    },
    {
      id: "step-03",
      tab: "process",
      coord: "STEP 03 // EXECUTE",
      iconName: "cpu",
      iconColorClass: "text-emerald-600 dark:text-emerald-400",
      iconBgClass:
        "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60",
      title: "Study with AI Marginalia & Timers",
      description: "Immerse in deep focus sessions with zero context switching.",
      tag: "Active Socratic Flow",
      details: {
        specification:
          "Integrates precision Pomodoro clocks, real-time scratchpads, and AthenAI assistance into a single undistracted study flow.",
        architectureType: "Deep Work Synchronization Flow",
        metrics: [
          { label: "Focus Velocity", value: "+300%" },
          { label: "Timer Mode", value: "25/5 & Continuous" },
          { label: "AI Socratic Rate", value: "On-Demand" },
        ],
        interactiveTip: "Engage the live Pomodoro and Socratic question loop in the preview below.",
      },
    },
    {
      id: "step-04",
      tab: "process",
      coord: "STEP 04 // MASTER",
      iconName: "trending",
      iconColorClass: "text-amber-600 dark:text-amber-400",
      iconBgClass: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60",
      title: "Track Velocity & Telemetry",
      description: "Achieve 100% mastery with mathematical certainty.",
      tag: "100% Curriculum Mastery",
      details: {
        specification:
          "Continuous progress tracking computes percentage mastery across all video timestamps and document readings with exam countdown alerts.",
        architectureType: "Curriculum Mastery Mathematical Engine",
        metrics: [
          { label: "Mastery Index", value: "0 - 100%" },
          { label: "Exam Countdown", value: "Live Days/Hours" },
          { label: "Completion Audit", value: "Lossless" },
        ],
        interactiveTip: "Simulate achieving 100% mastery on a module in the interactive matrix.",
      },
    },
  ],
};

function renderIcon(name: string, size = 20) {
  switch (name) {
    case "layers":
      return <Layers size={size} />;
    case "athenai":
      return <AthenAiLogo size={size} showGlow={false} />;
    case "activity":
      return <Activity size={size} />;
    case "youtube":
      return <ListVideo size={size} />;
    case "notepad":
      return <NotebookPen size={size} />;
    case "compass":
      return <Compass size={size} />;
    case "folder":
      return <FolderInput size={size} />;
    case "cpu":
      return <Cpu size={size} />;
    case "trending":
      return <TrendingUp size={size} />;
    default:
      return <Sparkles size={size} />;
  }
}

export function OmniStudioShowcase() {
  const [activeTab, setActiveTab] = useState<OmniTabType>("features");
  const [activeCardId, setActiveCardId] = useState<string>("feat-01");
  const [inspectedCard, setInspectedCard] = useState<OmniCardItem | null>(null);

  // Live simulation states for the bottom interactive matrix
  const [simRunning, setSimRunning] = useState(false);
  const [simTimestamp, setSimTimestamp] = useState("14:32 / 48:00");
  const [simNotes, setSimNotes] = useState(
    "# Theorem 4.2 Proof\n- Monadic pipeline converges in O(log N)\n- Verified with AthenAI Tutor",
  );
  const [simMastery, setSimMastery] = useState(68);

  const cards = OMNI_CARDS_DATA[activeTab];
  const activeCard = cards.find((c) => c.id === activeCardId) || cards[0]!;

  const handleTabChange = (tab: OmniTabType) => {
    setActiveTab(tab);
    const newCards = OMNI_CARDS_DATA[tab];
    if (newCards.length > 0) {
      setActiveCardId(newCards[0]!.id);
    }
  };

  const handleCardClick = (card: OmniCardItem) => {
    setActiveCardId(card.id);
  };

  const handleInspectClick = (card: OmniCardItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveCardId(card.id);
    setInspectedCard(card);
  };

  return (
    <div className="relative w-full py-12 sm:py-16">
      {/* Omni Ambient Radial Laser Glow */}
      <div className="absolute inset-0 pointer-events-none omni-laser-glow -z-10" />

      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Section Header with Omni Pill Navigation */}
        <div className="flex flex-col items-center text-center mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-primary text-[11px] gridscape-coord font-semibold mb-4 shadow-2xs">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            <span>OMNI STUDIO ARCHITECTURAL SUITE</span>
          </div>

          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
            Precision System Architecture
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground max-w-xl">
            Explore the core mathematical foundations, workflow engine, and intelligence layers
            engineered into Atheneum.
          </p>

          {/* Top Segmented Omni Pill Navigation Bar (Matching Screenshots 1, 2, 3) */}
          <div className="mt-6 sm:mt-8 omni-segmented-nav max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => handleTabChange("goals")}
              className={`omni-nav-pill ${activeTab === "goals" ? "active" : ""}`}
            >
              <Disc3 className="h-4 w-4" />
              <span>App Goals</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("features")}
              className={`omni-nav-pill ${activeTab === "features" ? "active" : ""}`}
            >
              <Sparkles className="h-4 w-4" />
              <span>Core Features</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("process")}
              className={`omni-nav-pill ${activeTab === "process" ? "active" : ""}`}
            >
              <Activity className="h-4 w-4" />
              <span>4-Step Process</span>
            </button>
          </div>
        </div>

        {/* Dynamic Card Grid (Matching Image 1, 2, 3 specifications) */}
        <div className="grid grid-cols-1 gap-4 sm:gap-5 mb-8">
          {cards.map((card) => {
            const isSelected = activeCard.id === card.id;

            return (
              <div
                key={card.id}
                onClick={() => handleCardClick(card)}
                className={`omni-card ${
                  isSelected ? "is-active" : ""
                } transition-all duration-300 group`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Icon Container with subtle color styling matching screenshot */}
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${card.iconBgClass} ${card.iconColorClass} shadow-2xs group-hover:scale-105 transition-transform duration-300`}
                    >
                      {renderIcon(card.iconName, 20)}
                    </div>

                    <div className="space-y-1 min-w-0">
                      {/* Top Coordinate Header (e.g. FEATURE 01 // SYNC, GOAL 01 // UNIFICATION) */}
                      <div className="gridscape-coord text-[10px] sm:text-[11px] text-muted-foreground/80 flex items-center gap-1.5">
                        <span>{card.coord}</span>
                      </div>

                      {/* Main Card Title */}
                      <h3 className="font-sans text-base sm:text-lg font-bold text-foreground tracking-tight leading-snug">
                        {card.title}
                      </h3>

                      {/* Description */}
                      <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed pt-0.5">
                        {card.description}
                      </p>
                    </div>
                  </div>

                  {/* Top-Right Action Arrow */}
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 mt-1 ${
                      isSelected
                        ? "text-primary translate-x-0.5"
                        : "text-muted-foreground/50 group-hover:text-foreground group-hover:translate-x-0.5"
                    }`}
                  />
                </div>

                {/* Bottom Status Tag & Action State */}
                <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-[11px] sm:text-xs">
                  {/* Status Bullet with radar pulse */}
                  <div className="flex items-center gap-2 text-foreground/90 font-medium">
                    <span className="omni-telemetry-dot" />
                    <span>{card.tag}</span>
                  </div>

                  {/* Right Action: Active View vs Click to inspect */}
                  <div className="flex items-center gap-2">
                    {isSelected ? (
                      <span className="font-semibold text-primary gridscape-coord text-[10px] tracking-wider uppercase">
                        Active View
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => handleInspectClick(card, e)}
                        className="text-muted-foreground hover:text-primary transition-colors gridscape-coord text-[10px] tracking-wider uppercase flex items-center gap-1"
                      >
                        <span>Click to inspect</span>
                        <Maximize2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Interactive Preview Matrix (Matching screenshot peek: "FEATURE 01 // SYNC | LIVE INTERACTIVE MATRIX") */}
        <div className="omni-matrix-panel">
          {/* Omni Scanline beam */}
          <div className="omni-scan-line" />

          {/* Matrix Header */}
          <div className="omni-matrix-header flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
              <span className="gridscape-coord font-bold text-xs text-primary">
                {activeCard.coord}
              </span>
              <span className="text-muted-foreground text-xs font-mono">•</span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                LIVE INTERACTIVE MATRIX
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-[10px] font-mono uppercase bg-background/70">
                OMNI ENGINE 2.5
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setInspectedCard(activeCard)}
                className="h-7 text-xs px-2 gap-1 text-muted-foreground hover:text-foreground"
              >
                <Terminal className="h-3 w-3" />
                <span className="hidden sm:inline">Blueprint Specs</span>
              </Button>
            </div>
          </div>

          {/* Interactive Simulation Area based on the active selection */}
          <div className="p-4 sm:p-6 bg-card/40 backdrop-blur-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column: Live Functional Sandbox */}
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      Interactive Live Simulator
                    </span>
                    <span className="gridscape-coord text-[10px] text-muted-foreground">
                      STATUS: OPTIMAL // 60FPS
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {activeCard.details.interactiveTip}
                  </p>
                </div>

                {/* Specific Simulator Content based on Tab & Item */}
                {activeCard.tab === "goals" && (
                  <div className="rounded-xl border border-border/80 bg-background/80 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between text-xs pb-2 border-b border-border/60">
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-primary" />
                        Universal Academic Viewport
                      </span>
                      <span className="gridscape-coord text-emerald-600 font-mono">
                        0 TABS OPEN
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 rounded-lg bg-muted/50 border border-border/60">
                        <div className="text-[10px] text-muted-foreground gridscape-coord">
                          PLAYBACK
                        </div>
                        <div className="font-mono font-bold text-foreground mt-0.5">
                          1080p // 1.25x
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-muted/50 border border-border/60">
                        <div className="text-[10px] text-muted-foreground gridscape-coord">
                          AI RECALL
                        </div>
                        <div className="font-mono font-bold text-primary mt-0.5">
                          Socratic Active
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-muted/50 border border-border/60">
                        <div className="text-[10px] text-muted-foreground gridscape-coord">
                          TELEMETRY
                        </div>
                        <div className="font-mono font-bold text-emerald-600 mt-0.5">
                          0.00ms Jitter
                        </div>
                      </div>
                    </div>

                    <div className="pt-1 flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">
                        Focus Screen Ratio: 100%
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSimRunning(!simRunning)}
                        className="h-7 text-xs gap-1.5"
                      >
                        {simRunning ? (
                          <RotateCcw className="h-3 w-3" />
                        ) : (
                          <Play className="h-3 w-3" />
                        )}
                        <span>{simRunning ? "Reset Matrix" : "Test Flow"}</span>
                      </Button>
                    </div>
                  </div>
                )}

                {activeCard.tab === "features" && (
                  <div className="rounded-xl border border-border/80 bg-background/80 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between text-xs pb-2 border-b border-border/60">
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <ListVideo className="h-3.5 w-3.5 text-rose-500" />
                        Active Stream & Marginalia Runner
                      </span>
                      <span className="gridscape-coord text-primary font-mono">{simTimestamp}</span>
                    </div>

                    {/* Simulated Markdown Editor */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-muted-foreground flex items-center justify-between">
                        <span>Inline Marginalia Markdown</span>
                        <span className="text-[9px] text-emerald-600 gridscape-coord">
                          AUTO-SAVED
                        </span>
                      </label>
                      <textarea
                        value={simNotes}
                        onChange={(e) => setSimNotes(e.target.value)}
                        rows={2}
                        className="w-full text-xs font-mono p-2 rounded-lg bg-card border border-border/70 focus:outline-none focus:ring-1 focus:ring-primary resize-none"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-emerald-500" /> Linked to 14:32
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setSimTimestamp("15:40 / 48:00")}
                        className="h-7 text-xs"
                      >
                        Simulate Next Timestamp
                      </Button>
                    </div>
                  </div>
                )}

                {activeCard.tab === "process" && (
                  <div className="rounded-xl border border-border/80 bg-background/80 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between text-xs pb-2 border-b border-border/60">
                      <span className="font-semibold text-foreground flex items-center gap-1.5">
                        <TrendingUp className="h-3.5 w-3.5 text-amber-500" />
                        Mathematical Mastery Index
                      </span>
                      <span className="gridscape-coord text-amber-600 font-bold font-mono">
                        {simMastery}%
                      </span>
                    </div>

                    {/* Progress slider simulation */}
                    <div className="space-y-1.5">
                      <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-primary to-emerald-500 transition-all duration-500"
                          style={{ width: `${simMastery}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground gridscape-coord">
                        <span>NODE 01: SYLLABUS</span>
                        <span>NODE 02: LECTURES</span>
                        <span>NODE 03: EXAM READY</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-muted-foreground">
                        Mastery Velocity: +14.2%/week
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSimMastery((prev) => (prev >= 100 ? 50 : prev + 16))}
                        className="h-7 text-xs"
                      >
                        Advance Velocity +
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Architectural Telemetry Specs */}
              <div className="lg:col-span-5 rounded-xl border border-border/80 bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-border/60">
                  <span className="gridscape-coord text-[10px] font-bold text-foreground uppercase tracking-wider">
                    TELEMETRY SPECIFICATIONS
                  </span>
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                </div>

                <div className="space-y-2">
                  <div className="text-xs">
                    <span className="text-muted-foreground text-[11px]">Architecture:</span>
                    <p className="font-semibold text-foreground">
                      {activeCard.details.architectureType}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 pt-1">
                    {activeCard.details.metrics.map((metric, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-1.5 rounded-lg bg-card/80 border border-border/50 text-xs"
                      >
                        <span className="text-muted-foreground text-[11px]">{metric.label}</span>
                        <span className="font-mono font-bold text-primary text-[11px]">
                          {metric.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <Button
                    onClick={() => setInspectedCard(activeCard)}
                    className="w-full lossless-press text-xs h-8 gap-1.5 font-medium"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Inspect Full Blueprint</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full Architectural Blueprint Inspection Modal */}
      {inspectedCard && (
        <Dialog open={!!inspectedCard} onOpenChange={(open) => !open && setInspectedCard(null)}>
          <DialogContent className="sm:max-w-xl border-border bg-card shadow-2xl p-0 overflow-hidden">
            {/* Header banner */}
            <div className="relative p-6 bg-gradient-to-br from-primary/15 via-accent/20 to-background border-b">
              <div className="flex items-center justify-between mb-2">
                <span className="gridscape-coord text-xs text-primary font-bold">
                  {inspectedCard.coord}
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  ARCHITECTURAL NODE
                </Badge>
              </div>

              <DialogHeader>
                <DialogTitle className="font-sans text-2xl font-bold text-foreground">
                  {inspectedCard.title}
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-muted-foreground mt-1">
                  {inspectedCard.description}
                </DialogDescription>
              </DialogHeader>
            </div>

            {/* Content Details */}
            <div className="p-6 space-y-5">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground gridscape-coord">
                  TECHNICAL SPECIFICATION
                </h4>
                <p className="text-xs sm:text-sm text-foreground leading-relaxed bg-muted/40 p-3.5 rounded-xl border border-border/70">
                  {inspectedCard.details.specification}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground gridscape-coord">
                  KEY PERFORMANCE METRICS
                </h4>
                <div className="grid grid-cols-3 gap-2.5">
                  {inspectedCard.details.metrics.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-border/70 bg-card text-center space-y-1 shadow-2xs"
                    >
                      <div className="text-[10px] text-muted-foreground uppercase gridscape-coord truncate">
                        {m.label}
                      </div>
                      <div className="text-sm font-bold font-mono text-primary truncate">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 flex items-start gap-3">
                <Clock className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div className="text-xs text-muted-foreground leading-relaxed">
                  <strong className="text-foreground">Continuous Synchronization:</strong> This
                  capability runs seamlessly inside your active session, preserving all timestamps,
                  markdown notations, and mastery state across browser sessions.
                </div>
              </div>
            </div>

            <div className="bg-muted/30 px-6 py-3.5 border-t flex justify-end">
              <Button
                size="sm"
                onClick={() => setInspectedCard(null)}
                className="lossless-press text-xs px-4"
              >
                Done Inspecting
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
