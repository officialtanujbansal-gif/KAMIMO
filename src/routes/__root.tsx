import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { PageTransitionLoader } from "@/components/PageTransitionLoader";
import { applyDeviceThemeToDOM, type DeviceThemeId } from "@/lib/deviceTheme";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { ArrowLeft, BookOpen, Compass, Home, Mail } from "lucide-react";

function NotFoundComponent() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background px-4 font-sans selection:bg-primary/20 selection:text-primary overflow-hidden">
      <div className="relative z-10 max-w-lg text-center p-8 rounded-2xl border border-border bg-card shadow-sm space-y-6 animate-lossless-reveal">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 border border-primary/20 text-primary">
          <AtheneumLogo size={32} />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[11px] text-primary uppercase tracking-widest">
            Archive Error 404
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
            Archive Entry Not Found
          </h1>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
            The study scroll, lecture, or catalog folio you are seeking does not exist in the
            Atheneum archives or has been moved to a new vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 text-xs">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground transition-all hover:bg-primary/90 shadow-xs"
          >
            <Compass className="h-4 w-4" />
            <span>Return to Studies</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3.5 py-2 font-medium text-foreground transition-colors hover:bg-muted/60"
          >
            <Home className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Home</span>
          </Link>
          <Link
            to="/how-to-use"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-3.5 py-2 font-medium text-foreground transition-colors hover:bg-muted/60"
          >
            <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
            <span>Study Guide</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const msg = error?.message || String(error || "");
  const isDynamicImportError =
    msg.indexOf("dynamically imported module") !== -1 ||
    msg.indexOf("Failed to fetch dynamically") !== -1;

  useEffect(() => {
    if (isDynamicImportError && typeof window !== "undefined") {
      const lastReload = sessionStorage.getItem("last_chunk_reload");
      const now = Date.now();
      if (!lastReload || now - parseInt(lastReload, 10) > 4000) {
        sessionStorage.setItem("last_chunk_reload", String(now));
        window.location.reload();
      }
    }
  }, [isDynamicImportError]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 font-body">
      <div className="max-w-md text-center p-6 rounded-2xl border border-border/80 bg-card shadow-lg">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-foreground">
          {isDynamicImportError ? "Updating Workspace" : "Scholarly Workspace Interruption"}
        </h1>
        <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {isDynamicImportError
            ? "New application assets are being refreshed. Reloading..."
            : "An unexpected condition occurred while loading this view. You can reload or return to your study dashboard."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isDynamicImportError && typeof window !== "undefined") {
                window.location.reload();
              } else {
                router.invalidate();
                reset();
              }
            }}
            className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {isDynamicImportError ? "Reload page" : "Try again"}
          </button>
          <a
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-lg border border-input bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go to dashboard
          </a>
        </div>
      </div>
    </div>
  );
}

const STRUCTURED_SCHEMA = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Atheneum",
  applicationCategory: "EducationalApplication",
  operatingSystem: "All",
  description:
    "An architectural study workspace designed for university students, researchers, and self-directed learners to organize courses, resume lectures anywhere, and study with an AI tutor.",
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Atheneum — Focused Study Sanctuary & Academic Assistant" },
      {
        name: "description",
        content:
          "Organize university courses, educational YouTube playlists, personal lecture notes, and document vaults in a quiet, ad-free academic workspace.",
      },
      {
        property: "og:title",
        content: "Atheneum — Focused Study Sanctuary & Academic Assistant",
      },
      {
        property: "og:description",
        content:
          "Organize university courses, educational YouTube playlists, personal lecture notes, and document vaults in a quiet, ad-free academic workspace.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Atheneum" },
      { property: "og:image", content: "/og-preview.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Atheneum — Focused Study Sanctuary & Academic Assistant",
      },
      {
        name: "twitter:description",
        content:
          "Organize university courses, educational YouTube playlists, personal lecture notes, and document vaults in a quiet, ad-free academic workspace.",
      },
      { name: "twitter:image", content: "/og-preview.png" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: STRUCTURED_SCHEMA,
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;1,400&family=Spectral:ital,wght@0,400;0,600;0,700;1,400&display=swap",
      },
      { rel: "icon", href: "/atheneum-logo.svg", type: "image/svg+xml" },
      { rel: "alternate icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Initialize Atelier theme (Paper Light / Charcoal Dark)
  useEffect(() => {
    try {
      const saved = (localStorage.getItem("atheneum_device_theme") ||
        "atelier-paper") as DeviceThemeId;
      applyDeviceThemeToDOM(saved);
    } catch {
      applyDeviceThemeToDOM("atelier-paper");
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineBanner />
      <MaintenanceBanner />
      <PageTransitionLoader minDelayMs={100} />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <CookieConsentBanner />
      <Toaster richColors position="top-center" />
    </QueryClientProvider>
  );
}
