import { type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BookOpen, FileText, FolderArchive, Keyboard, Moon, Share2, Sun } from "lucide-react";
import { WelcomeDialog } from "@/components/WelcomeDialog";
import { FloatingAiAssistant } from "@/components/FloatingAiAssistant";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { ProfileMenu } from "@/components/ProfileMenu";
import { GlobalCommandPalette } from "@/components/GlobalCommandPalette";
import { AtheneumLogo, AthenAiLogo } from "@/components/AtheneumLogo";
import { MyVaultStashDialog } from "@/components/MyVaultStashDialog";
import { KeyboardShortcutsDialog } from "@/components/KeyboardShortcutsDialog";
import { openKeyboardShortcuts } from "@/lib/keyboardShortcutEvents";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { useDeviceTheme } from "@/lib/deviceTheme";
import { useFeatureFlags } from "@/lib/featureFlags";
import { cn } from "@/lib/utils";

export function AppShell({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "default" | "studio";
}) {
  const { isEnabled } = useFeatureFlags();
  const { isDark, toggleDarkMode } = useDeviceTheme();
  const isStudio = variant === "studio";

  return (
    <div
      className={cn(
        "relative bg-background text-foreground selection:bg-primary/20 selection:text-primary",
        isStudio ? "flex h-screen flex-col overflow-hidden" : "min-h-screen overflow-x-hidden",
      )}
    >
      <WelcomeDialog />
      {isEnabled("google_drive") && <MyVaultStashDialog />}
      <KeyboardShortcutsDialog />

      {/* Top Bar Contract: Single-line Atelier wordmark + hairline nav links + utility controls */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur-sm shrink-0">
        <div
          className={cn(
            "mx-auto flex h-13 items-center justify-between gap-4 px-4 sm:px-6",
            isStudio ? "max-w-none" : "max-w-6xl",
          )}
        >
          {/* Left Zone: Single-line Wordmark + Editorial Nav */}
          <div className="flex items-center gap-6 min-w-0">
            <Link
              to="/viewer"
              search={{
                path: undefined,
                url: undefined,
                name: undefined,
                subjectId: undefined,
                token: undefined,
              }}
              className="flex items-center gap-2 shrink-0 whitespace-nowrap group"
            >
              <AtheneumLogo size={24} />
              <span className="font-serif font-semibold text-lg tracking-tight text-foreground group-hover:text-primary transition-colors">
                Atheneum
              </span>
            </Link>

            <nav className="flex items-center gap-1 sm:gap-4 text-xs font-medium">
              <Link
                to="/viewer"
                search={{
                  path: undefined,
                  url: undefined,
                  name: undefined,
                  subjectId: undefined,
                  token: undefined,
                }}
                className="flex items-center gap-1.5 h-13 px-2 border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                activeProps={{
                  className: "!border-primary !text-foreground font-semibold",
                }}
                title="Atelier PDF Reader"
              >
                <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="hidden sm:inline">Atelier Reader</span>
              </Link>

              <Link
                to="/dashboard"
                activeOptions={{ exact: true }}
                className="flex items-center gap-1.5 h-13 px-2 border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                activeProps={{
                  className: "!border-primary !text-foreground font-semibold",
                }}
                title="Subjects & Coursework"
              >
                <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="hidden sm:inline">Studies</span>
              </Link>

              <Link
                to="/documents"
                className="flex items-center gap-1.5 h-13 px-2 border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                activeProps={{
                  className: "!border-primary !text-foreground font-semibold",
                }}
                title="PC Document Vault"
              >
                <FolderArchive className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="hidden md:inline">Vault</span>
              </Link>

              {isEnabled("shared_library") && (
                <Link
                  to="/shared"
                  className="flex items-center gap-1.5 h-13 px-2 border-b-2 border-transparent text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
                  activeProps={{
                    className: "!border-primary !text-foreground font-semibold",
                  }}
                  title="Shared Library"
                >
                  <Share2 className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="hidden lg:inline">Shared</span>
                </Link>
              )}
            </nav>
          </div>

          {/* Right Zone: Search, AthenAI, Theme Toggle, Shortcuts, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <GlobalCommandPalette />

            {isEnabled("ai_tutor") && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => openAiAssistant()}
                className="h-8 px-2.5 text-xs text-foreground border-border bg-card hover:border-primary/50 transition-colors shrink-0 inline-flex items-center gap-1.5 rounded-md whitespace-nowrap"
                title="Open AthenAI Study Assistant"
              >
                <AthenAiLogo size={14} className="shrink-0" />
                <span className="hidden md:inline font-medium">AthenAI</span>
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleDarkMode}
              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md shrink-0"
              title={
                isDark ? "Switch to Atelier Paper (Light)" : "Switch to Atelier Charcoal (Dark)"
              }
              aria-label="Toggle Atelier theme"
            >
              {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => openKeyboardShortcuts()}
              className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md shrink-0 hidden sm:inline-flex"
              title="Keyboard Shortcuts (?)"
              aria-label="Keyboard Shortcuts"
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden />
            </Button>

            <div className="shrink-0">
              <ProfileMenu />
            </div>
          </div>
        </div>
      </header>

      {isStudio ? (
        <main className="relative z-10 flex-1 min-h-0 flex flex-col overflow-hidden">
          {children}
        </main>
      ) : (
        <main className="relative z-10 mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </main>
      )}

      {isEnabled("ai_tutor") && <FloatingAiAssistant />}

      {!isStudio && (
        <footer className="relative z-10 border-t border-border bg-background/80 py-7 mt-16">
          <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
            <span className="font-serif">
              Atheneum — Minimal Study Workspace &amp; Atelier PDF Reader
            </span>
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <Link
                to="/how-to-use"
                className="text-foreground hover:text-primary transition-colors"
              >
                Guide
              </Link>
              <span>·</span>
              <Link
                to="/viewer"
                search={{
                  path: undefined,
                  url: undefined,
                  name: undefined,
                  subjectId: undefined,
                  token: undefined,
                }}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Atelier Reader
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
                {isDark ? "Paper Light" : "Charcoal Dark"}
              </button>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
