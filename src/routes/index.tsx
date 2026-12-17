import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { useDeviceTheme } from "@/lib/deviceTheme";
import { ArrowRight, BookOpen, FileText, Moon, Play, Sparkles, Sun } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Atheneum — Minimal Study Workspace & Atelier PDF Reader" },
      {
        name: "description",
        content:
          "A quiet, structured workspace for course subjects, lecture playlists, and local PC PDF reading in the Atelier Red, Yellow, and Blue light and dark themes.",
      },
      { property: "og:title", content: "Atheneum — Minimal Study Workspace" },
      {
        property: "og:description",
        content:
          "Structured subjects, video resume, and on-demand Atelier PDF reading saved locally on your PC.",
      },
    ],
  }),
  component: LandingPage,
});

const MAIN_FEATURES = [
  {
    index: "01",
    accentClass: "bg-[#2563EB] dark:bg-[#3B82F6]",
    icon: FileText,
    title: "Atelier PDF Reader",
    description:
      "Opens cleanly when you select or drop a PDF from your PC. Includes page thumbnails, text search, zoom, rotation, and light or dark paper modes.",
    actionLabel: "Open Reader",
    to: "/viewer" as const,
  },
  {
    index: "02",
    accentClass: "bg-[#DC2626] dark:bg-[#F87171]",
    icon: BookOpen,
    title: "Structured Subjects",
    description:
      "Group readings, lecture playlists, and exam dates by course. Track completion cleanly without distracting dashboards or extra timers.",
    actionLabel: "View Studies",
    to: "/dashboard" as const,
  },
  {
    index: "03",
    accentClass: "bg-[#EAB308] dark:bg-[#FACC15]",
    icon: Play,
    title: "Lecture Playlists",
    description:
      "Import full YouTube lecture series and resume every video from the exact second you paused across study sessions.",
    actionLabel: "Browse Library",
    to: "/documents" as const,
  },
  {
    index: "04",
    accentClass: "bg-[#2563EB] dark:bg-[#3B82F6]",
    icon: Sparkles,
    title: "AthenAI Study Companion",
    description:
      "Ask questions grounded in your active PDF page, subject notes, and optional search citations only when you choose to open the panel.",
    actionLabel: "Open Workspace",
    to: "/dashboard" as const,
  },
];

function LandingPage() {
  const { session } = useAuth();
  const { isDark, toggleDarkMode } = useDeviceTheme();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      {/* 3-Zone Minimal Top Bar */}
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <AtheneumLogo size={26} />
            <span className="font-serif font-semibold text-lg tracking-tight text-foreground">
              Atheneum
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground">
            <a
              href="#features"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <Link
              to={session ? "/viewer" : "/auth"}
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              PDF Reader
            </Link>
            <Link
              to={session ? "/dashboard" : "/auth"}
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
            >
              Studies
            </Link>
            <Link
              to="/how-to-use"
              className="hover:text-foreground transition-colors whitespace-nowrap shrink-0"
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
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Switch to Crisp Paper Light" : "Switch to Charcoal Dark"}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            {session ? (
              <Button asChild size="sm" className="h-8 px-4 text-xs font-medium whitespace-nowrap">
                <Link to="/dashboard">Enter Workspace</Link>
              </Button>
            ) : (
              <Button asChild size="sm" className="h-8 px-4 text-xs font-medium whitespace-nowrap">
                <Link to="/auth">Open Workspace</Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center">
        {/* Minimal Hero Section: Only Main Proposition & Core Features */}
        <section className="mx-auto w-full max-w-5xl px-4 sm:px-6 pt-16 pb-14 sm:pt-24 sm:pb-20">
          <div className="max-w-3xl">
            {/* Balanced Atelier Red / Yellow / Blue triad bar */}
            <div className="flex items-center gap-1.5 mb-6" aria-hidden="true">
              <span className="h-1 w-6 bg-[#DC2626] dark:bg-[#F87171]" />
              <span className="h-1 w-6 bg-[#EAB308] dark:bg-[#FACC15]" />
              <span className="h-1 w-6 bg-[#2563EB] dark:bg-[#3B82F6]" />
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-foreground leading-[1.12] text-balance">
              Minimal academic workspace and local Atelier PDF reader.
            </h1>

            <p className="mt-5 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed font-body">
              Organize courses, lecture playlists, and computer-stored PDFs in one quiet interface.
              Tools and documents open only when you ask for them.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="h-11 px-6 text-sm font-medium gap-2">
                <Link to={session ? "/dashboard" : "/auth"}>
                  <span>{session ? "Enter Workspace" : "Open Workspace"}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-11 px-6 text-sm font-medium bg-card hover:border-primary/60"
              >
                <Link to={session ? "/viewer" : "/auth"}>
                  <FileText className="mr-2 h-4 w-4 text-primary" />
                  <span>Open PDF Reader</span>
                </Link>
              </Button>
            </div>
          </div>

          {/* Core Features Grid (Clean Hairline Structure, Launch On Demand) */}
          <div id="features" className="mt-16 pt-12 border-t border-border">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-8">
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground">
                Core Workspace Features
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                PC-first storage · Crisp Paper &amp; Charcoal modes
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {MAIN_FEATURES.map((item) => {
                const Icon = item.icon;
                const target = session ? item.to : ("/auth" as const);
                return (
                  <Link
                    key={item.index}
                    to={target}
                    className="group rounded-lg border border-border bg-card p-6 transition-colors hover:border-primary/60 flex flex-col justify-between gap-5"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`h-2 w-2 rounded-xs ${item.accentClass}`} />
                          <span className="font-mono text-xs text-muted-foreground tabular-nums">
                            {item.index}
                          </span>
                        </div>
                        <Icon className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                      </div>

                      <h3 className="font-serif text-lg font-semibold text-foreground group-hover:text-primary transition-colors">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Quiet Footer */}
      <footer className="border-t border-border bg-background py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <AtheneumLogo size={20} />
            <span className="font-serif font-medium text-foreground">Atheneum</span>
          </div>

          <div className="flex items-center gap-5 flex-wrap">
            <Link to="/how-to-use" className="hover:text-foreground transition-colors">
              Guide
            </Link>
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-foreground transition-colors">
              Terms
            </Link>
            <Link to="/contact" className="hover:text-foreground transition-colors">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
