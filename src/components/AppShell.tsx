import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Bell, Compass, Cpu, Share2 } from "lucide-react";
import { WelcomeDialog } from "@/components/WelcomeDialog";
import { OmniStudioDialog } from "@/components/OmniStudioDialog";
import { SupabaseDiagnosticDialog } from "@/components/SupabaseDiagnosticDialog";
import { FloatingAiAssistant } from "@/components/FloatingAiAssistant";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { FloatingScratchpad } from "@/components/FloatingScratchpad";
import { ProfileMenu } from "@/components/ProfileMenu";
import { GlobalCommandPalette } from "@/components/GlobalCommandPalette";
import { AtheneumLogo, AthenAiLogo } from "@/components/AtheneumLogo";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background selection:bg-primary/20 selection:text-primary overflow-x-hidden">
      {/* Gridscape Architectural Matrix Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0 gridscape-bg gridscape-mask opacity-75"
        aria-hidden="true"
      />
      {/* Sub-grid radial glow */}
      <div
        className="fixed -top-40 left-1/2 -translate-x-1/2 w-[48rem] h-[24rem] bg-primary/10 rounded-full blur-3xl pointer-events-none z-0 animate-glow-pulse"
        aria-hidden="true"
      />

      <WelcomeDialog />
      <OmniStudioDialog />
      <SupabaseDiagnosticDialog />

      <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/85 backdrop-blur-md transition-all duration-200">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6">
          {/* Left section: Logo & Primary Nav Tabs */}
          <div className="flex items-center gap-2.5 sm:gap-5 min-w-0 shrink">
            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 group lossless-press shrink-0"
            >
              <span className="relative flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shrink-0">
                <AtheneumLogo size={28} />
                <span className="absolute -bottom-0.5 -right-0.5 h-1.5 w-1.5 rounded-full bg-emerald-500 ring-2 ring-background" />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-sans font-bold text-base sm:text-lg tracking-tight leading-none text-foreground group-hover:text-primary transition-colors">
                  Atheneum
                </span>
                <span className="gridscape-coord text-[8px] sm:text-[9px] text-muted-foreground/80 mt-0.5 hidden xs:block">
                  VAULT // 0.8
                </span>
              </div>
            </Link>

            {/* Segmented Primary Navigation: Icon badges on mobile/small-tablet, expanding with labels on desktop */}
            <nav className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 sm:p-1 border border-border/60 shrink-0">
              <Link
                to="/dashboard"
                activeOptions={{ exact: true }}
                className="flex items-center justify-center gap-1.5 h-8 md:h-auto px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground transition-all select-none whitespace-nowrap"
                activeProps={{
                  className:
                    "!bg-background !text-foreground shadow-2xs font-semibold border border-border/60",
                }}
                title="Studies Vault"
              >
                <Compass className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="hidden md:inline">Studies</span>
              </Link>

              <Link
                to="/shared"
                className="flex items-center justify-center gap-1.5 h-8 md:h-auto px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground transition-all select-none whitespace-nowrap"
                activeProps={{
                  className:
                    "!bg-background !text-foreground shadow-2xs font-semibold border border-border/60",
                }}
                title="Shared Library"
              >
                <Share2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span className="hidden md:inline">Shared Library</span>
              </Link>
            </nav>
          </div>

          {/* Center/Right section: Search, AthenAI, Notifications & Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
            {/* Global Command Palette Spotlight Search (Ctrl+K) */}
            <GlobalCommandPalette />

            {/* Quick AthenAI Trigger Button in Header */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => openAiAssistant()}
              className="h-8 w-8 lg:w-auto p-0 lg:px-2.5 text-xs text-muted-foreground hover:text-foreground border-border/70 bg-card/60 hover:bg-card hover:border-primary/40 transition-all gap-1.5 shrink-0 inline-flex items-center justify-center shadow-2xs rounded-lg group"
              title="Open AthenAI Study Intelligence"
            >
              <AthenAiLogo
                size={16}
                className="shrink-0 group-hover:scale-110 transition-transform"
              />
              <span className="font-medium hidden lg:inline">AthenAI</span>
            </Button>

            {/* Notifications */}
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/80 rounded-lg shrink-0 border border-transparent hover:border-border/60"
            >
              <Link
                to="/settings/notifications"
                aria-label="Notification settings"
                title="Notifications"
              >
                <Bell className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </Button>

            {/* Scholar Profile Menu */}
            <div className="shrink-0">
              <ProfileMenu />
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 animate-lossless-reveal">
        {children}
      </main>

      {/* Study Scratchpad Sliding Drawer (Bottom-Left) */}
      <FloatingScratchpad />

      {/* AthenAI Sliding Drawer (Bottom-Right) */}
      <FloatingAiAssistant />

      <footer className="relative z-10 border-t border-border/80 bg-background/50 backdrop-blur-xs py-8 mt-16">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-primary/70" />
            <span>Atheneum — Precision Study Management & Architecture</span>
          </div>
          <div className="flex items-center gap-3 gridscape-coord text-[10px]">
            <span>LOC // UTC-7</span>
            <span>LAT 40.71° N</span>
            <span className="text-primary font-semibold">GRIDSCAPE ENGINE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
