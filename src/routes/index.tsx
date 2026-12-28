import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { KamimoWordmark } from "@/components/AtheneumLogo";
import { StudyRoomScene } from "@/components/StudyRoomScene";
import { useDeviceTheme } from "@/lib/deviceTheme";
import { BookOpen, Layers, Library, Moon, Sun } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kamimo — Your Personal Study Vault" },
      {
        name: "description",
        content:
          "Step into Kamimo, your personal study vault. Build wooden subject shelves, place PDFs and playlists as hardcover books, and study with focus music and AI tools.",
      },
      { property: "og:title", content: "Kamimo — Your Personal Study Vault" },
      {
        property: "og:description",
        content:
          "Subject shelves, dual-monitor study desk, PDF & monitor playlist viewers, focus music, and AI Apps.",
      },
    ],
  }),
  component: LandingPage,
});

const LIBRARY_STEPS = [
  {
    index: "01",
    ruleClass: "bg-[#22d3ee]",
    iconClass: "text-cyan-600 dark:text-[#67e8f9]",
    stampText: "Shelf",
    icon: Library,
    title: "Subject Shelf",
    description:
      "Each subject is a real textured wooden shelf bay with its own brass nameplate. Start fresh with an empty library wall and build your shelves.",
  },
  {
    index: "02",
    ruleClass: "bg-[#f59e0b]",
    iconClass: "text-amber-600 dark:text-[#fde68a]",
    stampText: "Book",
    icon: BookOpen,
    title: "PDF & Playlist Books",
    description:
      "Every PDF, Word file, or YouTube playlist you add stands on the shelf as a clothbound hardcover book. Hover to illuminate its spine and click to open.",
  },
  {
    index: "03",
    ruleClass: "bg-[#ec4899]",
    iconClass: "text-pink-600 dark:text-[#f9a8d4]",
    stampText: "Chapters",
    icon: Layers,
    title: "Open Book Chapters",
    description:
      "PDFs open directly into the full wrapped-passport studio, while playlist videos and extra readings sit neatly as chapters in a two-page spread.",
  },
];

function LandingPage() {
  const { session } = useAuth();
  const { isDark, toggleDarkMode } = useDeviceTheme();
  const navigate = useNavigate();

  const vaultTarget = session ? "/home" : "/auth";

  const handleEnterVault = () => {
    void navigate({ to: vaultTarget });
  };

  return (
    <div className="atheneum-css-scene relative min-h-screen flex flex-col text-foreground font-sans selection:bg-primary/25 selection:text-foreground overflow-x-hidden">
      {/* Compact 3-Zone Sketchy & Glazed Comic-Ink Header */}
      <header className="sketchy-header sticky top-0 z-50 w-full">
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 56"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-[2] h-full w-full overflow-visible opacity-75"
        >
          <path
            d="M0 1.5 Q 180 3.2, 360 1.2 T 720 2.6 T 1080 1.1 T 1440 2.4"
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <path
            d="M6 10 L14 2 M12 14 L22 4 M6 46 L14 54 M1428 2 L1436 10 M1420 4 L1430 14 M1428 54 L1436 46"
            fill="none"
            stroke="rgba(253,224,71,0.55)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>

        <div className="relative z-10 mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link
            to="/"
            className="sketchy-header-badge flex items-center gap-2 shrink-0 whitespace-nowrap transition-transform"
            aria-label="Kamimo Home"
          >
            <KamimoWordmark height={44} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-bold text-foreground/85">
            <a
              href="#inside-the-library"
              className="hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
            >
              How It Works
            </a>
            <Link
              to={vaultTarget}
              className="hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
            >
              Library
            </Link>
            <Link
              to="/how-to-use"
              className="hover:text-[#fde047] transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline"
            >
              Guide
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleDarkMode}
              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/70"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              asChild
              size="sm"
              className="comic-caption-box h-8 px-4 text-xs font-bold whitespace-nowrap shrink-0 rounded-[3px] hover:brightness-105"
            >
              <Link to={vaultTarget}>Enter Vault</Link>
            </Button>
          </div>
        </div>

        {/* Continuous sketchy animated chromatic ink line */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 8"
          preserveAspectRatio="none"
          className="pointer-events-none block h-[6px] w-full -mb-[3px]"
        >
          <defs>
            <linearGradient id="landing-sketchy-rule-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
              <stop offset="35%" stopColor="#22d3ee" stopOpacity="0.9" />
              <stop offset="70%" stopColor="#ef4444" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#ec4899" stopOpacity="0.88" />
            </linearGradient>
          </defs>
          <path
            d="M0 4 Q 90 1.5, 180 4.5 T 360 3.5 T 540 5 T 720 3.5 T 900 4.8 T 1080 3.2 T 1260 4.6 T 1440 3.8"
            fill="none"
            stroke="url(#landing-sketchy-rule-grad)"
            strokeWidth="1.6"
            strokeOpacity="0.55"
            strokeLinecap="round"
          />
          <path
            className="sketchy-divider-path"
            d="M0 4 Q 90 1.5, 180 4.5 T 360 3.5 T 540 5 T 720 3.5 T 900 4.8 T 1080 3.2 T 1260 4.6 T 1440 3.8"
            fill="none"
            stroke="url(#landing-sketchy-rule-grad)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </header>

      <main className="relative z-10 flex-1">
        {/* Full-Viewport Pure-Code Animated Study Room Home Stage */}
        <section
          aria-label="Kamimo Study Room"
          className="relative h-[calc(100vh-3.5rem)] min-h-[460px] max-h-[960px] w-full overflow-hidden bg-[#0c0814] text-[#f1f5f9]"
        >
          <StudyRoomScene onEnterVault={handleEnterVault} />

          {/* Quiet floor scrim linking to the walkthrough below */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#08060f]/90 via-[#08060f]/45 to-transparent px-4 pt-8 pb-3 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
              <div className="pointer-events-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#cbd5e1]/90 font-mono drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                <span>Subject shelves</span>
                <span aria-hidden="true">·</span>
                <span>Direct PDF studio</span>
                <span aria-hidden="true">·</span>
                <span>Local-first storage</span>
              </div>

              <a
                href="#inside-the-library"
                className="pointer-events-auto text-xs font-medium text-[#e2e8f0] hover:text-white transition-colors underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                See how it works
              </a>
            </div>
          </div>
        </section>

        {/* Inside the Library: 3-Step Grid (Light & Dark Adaptive) */}
        <section className="mx-auto w-full max-w-6xl px-4 sm:px-6 py-16">
          <div id="inside-the-library">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-8">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
                How your library works
              </h2>
              <span className="text-xs text-muted-foreground font-mono">
                PDFs open directly at full desk size
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {LIBRARY_STEPS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.index}
                    className="atheneum-bento-card overflow-hidden p-6 flex flex-col justify-between gap-6"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[2px] ${item.ruleClass}`}
                    />
                    <div>
                      <div className="flex items-center gap-2.5 mb-5 text-xs font-mono text-muted-foreground tabular-nums">
                        <span className={`h-2 w-2 rounded-xs ${item.ruleClass}`} />
                        <span>{item.index}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.stampText}</span>
                      </div>

                      <h3 className="font-serif text-lg font-semibold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-muted-foreground pt-3 border-t border-border/70">
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${item.iconClass}`} />
                      <span>Included on every shelf</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 border-t border-border/80 bg-background/75 backdrop-blur-md py-6">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <KamimoWordmark height={64} subtitle="紙も · かみも · Your Personal Study Vault" />
          </div>

          <div className="flex items-center gap-5 flex-wrap">
            <Link to="/how-to-use" className="hover:text-primary transition-colors">
              Guide
            </Link>
            <Link to="/privacy" className="hover:text-primary transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-primary transition-colors">
              Terms
            </Link>
            <Link to="/contact" className="hover:text-primary transition-colors">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
