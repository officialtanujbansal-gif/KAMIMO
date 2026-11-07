import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { Cpu, ArrowRight, Cloud } from "lucide-react";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { OmniStudioShowcase } from "@/components/OmniStudioShowcase";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Atheneum — Architectural Study Management" },
      {
        name: "description",
        content:
          "Atheneum gathers your subjects, YouTube lectures, playlists and personal Drive documents in one precision workspace, tracking progress and notes as you study.",
      },
      { property: "og:title", content: "Atheneum — Architectural Study Management" },
      {
        property: "og:description",
        content:
          "Subjects, lectures, playlists, documents, progress tracking and personal notes in one architectural grid.",
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && session) navigate({ to: "/dashboard", replace: true });
  }, [loading, session, navigate]);

  return (
    <div className="relative min-h-screen bg-background selection:bg-primary/20 selection:text-primary overflow-x-hidden">
      {/* Gridscape Grid Mesh Background */}
      <div
        className="fixed inset-0 pointer-events-none z-0 gridscape-bg gridscape-mask opacity-80"
        aria-hidden="true"
      />
      {/* Dynamic Luminous Ambient Glow */}
      <div
        className="fixed top-20 left-1/2 -translate-x-1/2 w-[42rem] h-[20rem] bg-primary/10 rounded-full blur-3xl pointer-events-none z-0 animate-glow-pulse"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group lossless-press">
            <span className="flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shrink-0">
              <AtheneumLogo size={32} />
            </span>
            <div className="flex flex-col">
              <span className="font-sans font-bold text-lg leading-tight tracking-tight text-foreground group-hover:text-primary transition-colors">
                Atheneum
              </span>
              <span className="gridscape-coord text-[9px] text-muted-foreground/70 tracking-wider">
                PERSONAL STUDY VAULT
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link
              to="/contact"
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors hidden sm:inline-block mr-2"
            >
              Support
            </Link>
            <Button asChild variant="outline" size="sm" className="lossless-press text-xs h-8.5">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        <section className="mx-auto max-w-4xl px-4 pt-20 pb-16 text-center sm:pt-28 sm:pb-24">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border/80 bg-card/80 text-[11px] gridscape-coord text-muted-foreground shadow-2xs mb-6 animate-lossless-reveal">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
            <Cpu className="h-3 w-3 text-primary" />
            <span>EST. FOR HIGH-PERFORMANCE LEARNING</span>
          </div>

          <h1 className="text-balance font-sans text-4xl sm:text-6xl font-bold tracking-tight text-foreground leading-[1.12]">
            Architectural Workspace for{" "}
            <span className="text-primary underline decoration-primary/30 decoration-wavy">
              Everything
            </span>{" "}
            You Study
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
            Gather university curricula, YouTube playlists, lecture materials, and personal Drive
            documents into a clean mathematical grid with lossless motion and state persistence.
          </p>

          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <Button
              asChild
              size="lg"
              className="lossless-press shadow-md gap-2 font-medium px-6 h-11"
            >
              <Link to="/auth">
                Begin Studying <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="lossless-press font-medium px-6 h-11 bg-card/60"
            >
              <Link to="/auth">Access Account</Link>
            </Button>
          </div>
        </section>

        {/* Omni Studio Architectural Matrix Showcase */}
        <section className="relative border-t border-border/80 bg-muted/20">
          <OmniStudioShowcase />

          {/* Optional Personal Drive Callout */}
          <div className="mx-auto max-w-5xl px-4 sm:px-6 pb-20">
            <div className="rounded-xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <Cloud className="h-4 w-4" />
                    <span>OPTIONAL DIRECT-TO-CLOUD STORAGE</span>
                  </div>
                  <h3 className="font-sans text-xl font-bold text-foreground tracking-tight">
                    Your Personal Google Drive Vault
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Connecting Google Drive is entirely optional. When connected, study PDFs and
                    course readings are saved directly into an isolated{" "}
                    <strong>Atheneum Vault</strong> folder in your personal Google Drive using the
                    strictly scoped{" "}
                    <code className="text-[11px] bg-muted px-1.5 py-0.5 rounded font-mono">
                      drive.file
                    </code>{" "}
                    permission.
                  </p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Button asChild variant="outline" size="sm" className="lossless-press text-xs">
                    <Link to="/privacy">Read Privacy Policy</Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/80 py-10 bg-background/60 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
          <p>Atheneum — Architectural Study Management.</p>
          <div className="flex items-center gap-4 text-xs flex-wrap">
            <Link
              to="/how-to-use"
              className="font-semibold text-primary hover:underline transition-colors"
            >
              Core Work &amp; How To Use
            </Link>
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-foreground transition-colors">
              Terms of Service
            </Link>
            <Link to="/contact" className="hover:text-foreground transition-colors">
              Contact &amp; Support
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
