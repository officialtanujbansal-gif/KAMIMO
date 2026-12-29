import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BookOpen, FolderArchive, Home, LayoutGrid, Moon, Share2, Sun } from "lucide-react";
import { WelcomeDialog } from "@/components/WelcomeDialog";
import { FloatingAiAssistant } from "@/components/FloatingAiAssistant";
import { ProfileMenu } from "@/components/ProfileMenu";
import { GlobalCommandPalette } from "@/components/GlobalCommandPalette";
import { KamimoWordmark } from "@/components/AtheneumLogo";
import { MyVaultStashDialog } from "@/components/MyVaultStashDialog";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { useDeviceTheme } from "@/lib/deviceTheme";
import { useFeatureFlags } from "@/lib/featureFlags";
import { subscribeWorkspaceAuth } from "@/lib/workspaceAuth";
import { flushQuietDriveAutoSync, scheduleQuietDriveAutoSync } from "@/lib/driveSync";
import { LiveHeaderClock } from "@/components/LiveHeaderClock";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { cn } from "@/lib/utils";

function SketchyActiveBorder() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 140 38"
      preserveAspectRatio="none"
      className="pointer-events-none absolute -inset-[2px] h-[calc(100%+4px)] w-[calc(100%+4px)] overflow-visible"
    >
      <defs>
        <linearGradient id="sketchy-active-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="52%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
      </defs>
      <path
        className="sketchy-svg-border"
        d="M10 3 C45 1.5, 96 4, 130 3 C136.5 3.5, 138 9, 137 19 C138 29, 136 35, 129 35 C92 36.5, 42 33.5, 11 35 C4.5 34.5, 2.5 29, 3.2 19 C2.5 9, 4.5 3.5, 10 3 Z"
        fill="none"
        stroke="url(#sketchy-active-grad)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SketchyBottomRule() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 8"
      preserveAspectRatio="none"
      className="pointer-events-none block h-[6px] w-full -mb-[3px]"
    >
      <defs>
        <linearGradient id="sketchy-rule-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
          <stop offset="35%" stopColor="#818cf8" stopOpacity="0.9" />
          <stop offset="68%" stopColor="#f472b6" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.85" />
        </linearGradient>
      </defs>
      <path
        d="M0 4 Q 90 1.5, 180 4.5 T 360 3.5 T 540 5 T 720 3.5 T 900 4.8 T 1080 3.2 T 1260 4.6 T 1440 3.8"
        fill="none"
        stroke="url(#sketchy-rule-grad)"
        strokeWidth="1.6"
        strokeOpacity="0.55"
        strokeLinecap="round"
      />
      <path
        className="sketchy-divider-path"
        d="M0 4 Q 90 1.5, 180 4.5 T 360 3.5 T 540 5 T 720 3.5 T 900 4.8 T 1080 3.2 T 1260 4.6 T 1440 3.8"
        fill="none"
        stroke="url(#sketchy-rule-grad)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function AppShell({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "default" | "studio" | "fullbleed";
}) {
  const { isEnabled } = useFeatureFlags();
  const { isDark, toggleDarkMode } = useDeviceTheme();
  const location = useLocation();
  const isStudio = variant === "studio";
  const isFullbleed = variant === "fullbleed";

  const isHomeActive = location.pathname === "/home";
  const isLibraryActive =
    location.pathname === "/dashboard" || location.pathname.startsWith("/subjects/");
  const isVaultActive = location.pathname.startsWith("/documents");
  const isSharedActive = location.pathname.startsWith("/shared");
  const hideHeaderClock = isHomeActive || isLibraryActive;
  const hideFloatingAiButton = isStudio || isFullbleed;

  useEffect(() => {
    const unsubscribe = subscribeWorkspaceAuth((token, user) => {
      if (token) {
        scheduleQuietDriveAutoSync(user?.uid, 1800);
      }
    });
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void flushQuietDriveAutoSync();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return (
    <div
      className={cn(
        "relative bg-background text-foreground selection:bg-primary/20 selection:text-primary",
        isStudio
          ? "flex h-screen flex-col overflow-hidden"
          : isFullbleed
            ? "flex min-h-screen flex-col overflow-x-hidden"
            : "min-h-screen overflow-x-hidden",
      )}
    >
      {/* Subtle pure-CSS ambient light wash across interior pages */}
      {!isStudio && !isFullbleed && (
        <div
          aria-hidden="true"
          className="atheneum-ambient-wash pointer-events-none fixed inset-0 z-0"
        />
      )}

      <WelcomeDialog />
      {isEnabled("google_drive") && <MyVaultStashDialog />}
      <KeyboardShortcutsDialog />

      {/* Sketchy & Glazed Comic-Ink Header across all signed-in pages */}
      <header className="sketchy-header sticky top-0 z-40 w-full shrink-0">
        {/* Hand-drawn sketchy top ink hairline & diagonal corner hatch ticks */}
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
          <path
            d="M16 54 Q 240 52, 480 54.5 T 960 52.8 T 1424 54.2"
            fill="none"
            stroke="rgba(34,211,238,0.42)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>

        <div
          className={cn(
            "relative z-10 mx-auto flex h-14 items-center justify-between gap-1.5 sm:gap-4 px-2.5 sm:px-6",
            isStudio || isFullbleed ? "max-w-none" : "max-w-6xl",
          )}
        >
          {/* Left Zone: Complete Kamimo Logo (Kanji, Romaji, English, Hiragana) */}
          <Link
            to="/home"
            className="sketchy-header-badge flex items-center gap-2 shrink-0 whitespace-nowrap transition-transform"
            aria-label="Kamimo Study Room"
          >
            <KamimoWordmark height={40} className="sm:h-[44px]" />
          </Link>

          {/* Center Zone: Single-line Nav Links with animated sketchy SVG active border */}
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-0.5 sm:gap-3 text-xs sm:text-[13px] font-semibold"
          >
            <Link
              to="/home"
              className={cn(
                "relative inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-md transition-all whitespace-nowrap shrink-0",
                isHomeActive ? "sketchy-nav-pill" : "text-muted-foreground hover:text-foreground",
              )}
              title="Study Room Home"
            >
              {isHomeActive && <SketchyActiveBorder />}
              <Home className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Home</span>
            </Link>

            <Link
              to="/dashboard"
              className={cn(
                "relative inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-md transition-all whitespace-nowrap shrink-0",
                isLibraryActive
                  ? "sketchy-nav-pill"
                  : "text-muted-foreground hover:text-foreground",
              )}
              title="Library Shelves & Subjects"
            >
              {isLibraryActive && <SketchyActiveBorder />}
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Library Vault</span>
              <span className="sm:hidden">Library</span>
            </Link>

            <Link
              to="/documents"
              className={cn(
                "relative inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-md transition-all whitespace-nowrap shrink-0",
                isVaultActive ? "sketchy-nav-pill" : "text-muted-foreground hover:text-foreground",
              )}
              title="PC Document Vault"
            >
              {isVaultActive && <SketchyActiveBorder />}
              <FolderArchive className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden md:inline">Documents</span>
            </Link>

            {isEnabled("shared_library") && (
              <Link
                to="/shared"
                className={cn(
                  "relative inline-flex items-center gap-1.5 px-2 sm:px-3 py-1 rounded-md transition-all whitespace-nowrap shrink-0",
                  isSharedActive
                    ? "sketchy-nav-pill"
                    : "text-muted-foreground hover:text-foreground",
                )}
                title="Shared Library"
              >
                {isSharedActive && <SketchyActiveBorder />}
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden lg:inline">Shared</span>
              </Link>
            )}
          </nav>

          {/* Right Zone: Search (hidden on I1 /home), optional Clock (hidden on Library & I1 Home), Theme Toggle, Profile */}
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            {!isHomeActive && <GlobalCommandPalette />}

            {!hideHeaderClock && <LiveHeaderClock className="hidden sm:inline-flex px-1" />}

            {isEnabled("ai_tutor") && hideFloatingAiButton && (
              <ActionTooltip label="AI Apps — Gemini, ChatGPT, Claude & more (Ctrl+J)">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openAiAssistant()}
                  className="h-8 gap-1.5 px-2 sm:px-2.5 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-md shrink-0 cursor-pointer"
                  aria-label="Open AI Apps"
                >
                  <LayoutGrid className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden md:inline">AI Apps</span>
                </Button>
              </ActionTooltip>
            )}

            <ActionTooltip
              label={isDark ? "Switch to Crisp Paper (Light)" : "Switch to Midnight Slate (Dark)"}
            >
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleDarkMode}
                className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted/70 rounded-md shrink-0"
                aria-label="Toggle Kamimo theme"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </Button>
            </ActionTooltip>

            <div className="shrink-0">
              <ProfileMenu />
            </div>
          </div>
        </div>

        {/* Continuous sketchy animated chromatic ink line */}
        <SketchyBottomRule />
      </header>

      {isStudio ? (
        <main className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </main>
      ) : isFullbleed ? (
        <main className="relative z-10 flex-1 min-h-0 flex flex-col w-full">{children}</main>
      ) : (
        <main className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-8">
          {children}
        </main>
      )}

      {isEnabled("ai_tutor") && <FloatingAiAssistant showFloatingButton={!hideFloatingAiButton} />}

      {!isStudio && !isFullbleed && (
        <footer className="relative z-10 border-t border-border bg-background/80 py-7 mt-16">
          <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-5 sm:px-8 text-xs text-muted-foreground">
            <span className="font-serif">Kamimo — Your Personal Study Vault</span>
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <Link
                to="/how-to-use"
                className="text-foreground hover:text-primary transition-colors"
              >
                Guide
              </Link>
              <span>·</span>
              <Link
                to="/documents"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Library Vault
              </Link>
              {isEnabled("google_drive") && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => openVaultStash()}
                    className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    PC Vault
                  </button>
                </>
              )}
              <span>·</span>
              <button
                type="button"
                onClick={toggleDarkMode}
                className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                {isDark ? "Paper Light" : "Midnight Slate"}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
