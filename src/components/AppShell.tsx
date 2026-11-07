import { useState, useEffect, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Bell, Compass, Cpu, Share2 } from "lucide-react";
import { WelcomeDialog } from "@/components/WelcomeDialog";
import { OmniStudioDialog } from "@/components/OmniStudioDialog";
import { FloatingAiAssistant } from "@/components/FloatingAiAssistant";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { FloatingScratchpad } from "@/components/FloatingScratchpad";
import { ProfileMenu } from "@/components/ProfileMenu";
import { GlobalCommandPalette } from "@/components/GlobalCommandPalette";
import { AtheneumLogo, AthenAiLogo } from "@/components/AtheneumLogo";
import { DeviceThemeSelector } from "@/components/DeviceThemeSelector";
import { MyVaultStashDialog } from "@/components/MyVaultStashDialog";
import { StudyMusicPlayer } from "@/components/StudyMusicPlayer";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { openMusicPlayer } from "@/lib/musicPlayerEvents";
import { OPEN_DEVICE_THEME_EVENT } from "@/lib/deviceTheme";

export function AppShell({ children }: { children: ReactNode }) {
  const [deviceThemeOpen, setDeviceThemeOpen] = useState(false);

  useEffect(() => {
    const handleOpenTheme = () => setDeviceThemeOpen(true);
    window.addEventListener(OPEN_DEVICE_THEME_EVENT, handleOpenTheme);
    return () => window.removeEventListener(OPEN_DEVICE_THEME_EVENT, handleOpenTheme);
  }, []);

  return (
    <div className="relative min-h-screen bg-background selection:bg-primary/20 selection:text-primary overflow-x-hidden font-body">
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
      <DeviceThemeSelector open={deviceThemeOpen} onOpenChange={setDeviceThemeOpen} />
      <MyVaultStashDialog />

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
                <div className="flex items-center gap-1.5">
                  <span className="font-heading font-bold text-base sm:text-lg tracking-tight leading-none text-foreground group-hover:text-primary transition-colors">
                    Atheneum
                  </span>
                  {/* Playful Gen-Z Sticker Badge */}
                  <span className="hidden sm:inline-flex transform -rotate-2 px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-emerald-400 text-black shadow-[1.5px_1.5px_0px_rgba(0,0,0,1)] border border-black uppercase tracking-wider">
                    LOCKED IN ⚡
                  </span>
                </div>
                <span className="gridscape-coord text-[8px] sm:text-[9px] text-muted-foreground/80 mt-0.5 hidden xs:block">
                  VAULT // 0.8 GEN-Z
                </span>
              </div>
            </Link>

            {/* Segmented Primary Navigation: Show logo on initial, show particular option name only on hover */}
            <nav className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 sm:p-1 border border-border/60 shrink-0 font-subhead">
              <Link
                to="/dashboard"
                activeOptions={{ exact: true }}
                className="group flex items-center justify-center h-8 w-8 hover:w-auto p-0 hover:px-2.5 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-all duration-300 select-none whitespace-nowrap cursor-pointer hover:bg-background/80"
                activeProps={{
                  className:
                    "!bg-background !text-foreground shadow-2xs font-bold border border-border/60",
                }}
                title="Studies Vault"
              >
                <Compass className="h-4 w-4 text-primary shrink-0 transition-transform duration-200 group-hover:scale-110" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-28 group-hover:opacity-100 group-hover:ml-1.5 transition-all duration-300 ease-out font-medium">
                  Studies
                </span>
              </Link>

              <Link
                to="/shared"
                className="group flex items-center justify-center h-8 w-8 hover:w-auto p-0 hover:px-2.5 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground transition-all duration-300 select-none whitespace-nowrap cursor-pointer hover:bg-background/80"
                activeProps={{
                  className:
                    "!bg-background !text-foreground shadow-2xs font-bold border border-border/60",
                }}
                title="Shared Library"
              >
                <Share2 className="h-4 w-4 text-amber-500 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-32 group-hover:opacity-100 group-hover:ml-1.5 transition-all duration-300 ease-out font-medium">
                  Shared Library
                </span>
              </Link>
            </nav>
          </div>

          {/* Center/Right section: Search, AthenAI, Notifications & Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-3 shrink-0">
            {/* Global Command Palette Spotlight Search (Ctrl+K) */}
            <GlobalCommandPalette />

            {/* Quick AthenAI Trigger Button in Header: Logo on initial, reveals name only on hover */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => openAiAssistant()}
              className="group h-8 w-8 hover:w-auto p-0 hover:px-2.5 text-xs text-muted-foreground hover:text-foreground border-border/70 bg-card/60 hover:bg-card hover:border-primary/40 transition-all duration-300 shrink-0 inline-flex items-center justify-center shadow-2xs rounded-lg"
              title="Open AthenAI Study Intelligence"
            >
              <AthenAiLogo
                size={16}
                className="shrink-0 group-hover:scale-110 transition-transform"
              />
              <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-24 group-hover:opacity-100 group-hover:ml-1.5 transition-all duration-300 ease-out font-semibold">
                AthenAI
              </span>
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

      {/* Background Music & Ambient Soundscapes (Bottom Floating Beats / Drawer) */}
      <StudyMusicPlayer />

      <footer className="relative z-10 border-t border-border/80 bg-background/50 backdrop-blur-xs py-8 mt-16">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
          <div className="flex items-center gap-2 flex-wrap">
            <Cpu className="h-3.5 w-3.5 text-primary/70" />
            <span className="font-subhead">
              Atheneum — Precision Study Management & Architecture
            </span>
            <span className="inline-block transform rotate-1 px-1.5 py-0.2 rounded text-[9px] font-extrabold bg-pink-500 text-white shadow-[1px_1px_0px_rgba(0,0,0,1)] border border-black uppercase">
              100% YOUR DATA ✨
            </span>
          </div>
          <div className="flex items-center gap-2.5 gridscape-coord text-[10px] flex-wrap">
            <Link
              to="/how-to-use"
              className="text-primary font-bold hover:underline cursor-pointer"
            >
              CORE WORK &amp; HOW TO USE
            </Link>
            <span>•</span>
            <button
              type="button"
              onClick={() => openMusicPlayer()}
              className="text-teal-600 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
            >
              BACKGROUND BEATS 🎧
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => openVaultStash()}
              className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
            >
              MY VAULT STASH
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => setDeviceThemeOpen(true)}
              className="text-muted-foreground hover:text-foreground font-semibold hover:underline cursor-pointer"
            >
              DEVICE THEMES
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
