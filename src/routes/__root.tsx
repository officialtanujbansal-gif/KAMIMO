import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
} from "@tanstack/react-router";
import { useEffect } from "react";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PageTransitionLoader } from "@/components/PageTransitionLoader";
import { applyDeviceThemeToDOM, type DeviceThemeId } from "@/lib/deviceTheme";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { AppUpdateBanner } from "@/components/AppUpdateBanner";
import { OfflineBanner } from "@/components/OfflineBanner";
import { MaintenanceBanner } from "@/components/MaintenanceBanner";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { GlobalMusicProvider } from "@/components/GlobalMusicContext";
import { ArrowLeft, BookOpen, Compass, Home, Mail } from "lucide-react";

function NotFoundComponent() {
  return (
    <div className="atheneum-css-scene relative flex min-h-screen items-center justify-center px-4 font-sans selection:bg-primary/20 selection:text-primary overflow-hidden">
      <div aria-hidden="true" className="atheneum-css-grid pointer-events-none absolute inset-0" />
      <div className="atheneum-display-bezel relative z-10 max-w-lg w-full overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[3px] w-full" />
        <div className="text-center p-8 sm:p-10 space-y-6">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 border border-primary/25 text-primary">
            <AtheneumLogo size={32} />
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] text-primary tracking-[0.16em]">404 · Not Found</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Page Not Found
            </h1>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto leading-relaxed">
              The shelf, lecture, or document you requested does not exist in Kamimo or has been
              moved.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 text-xs">
            <Link
              to="/dashboard"
              className="atheneum-vault-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold"
            >
              <Compass className="h-4 w-4" />
              <span>Return to Library</span>
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-4 py-2.5 font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Home className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Home</span>
            </Link>
            <Link
              to="/how-to-use"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 px-4 py-2.5 font-medium text-foreground transition-colors hover:bg-muted"
            >
              <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
              <span>Guide</span>
            </Link>
          </div>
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
      try {
        const lastReload = window.sessionStorage.getItem("last_chunk_reload");
        const now = Date.now();
        if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
          window.sessionStorage.setItem("last_chunk_reload", String(now));
          window.location.reload();
        }
      } catch {
        // ignore blocked sessionStorage in sandboxed iframes
      }
    }
  }, [isDynamicImportError]);

  return (
    <div className="atheneum-css-scene relative flex min-h-screen items-center justify-center px-4 font-body overflow-hidden">
      <div aria-hidden="true" className="atheneum-css-grid pointer-events-none absolute inset-0" />
      <div className="atheneum-display-bezel relative z-10 max-w-md w-full overflow-hidden rounded-2xl">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[3px] w-full" />
        <div className="text-center p-7">
          <h1 className="font-serif text-2xl font-bold tracking-tight text-foreground">
            {isDynamicImportError ? "Updating Workspace" : "Workspace Interruption"}
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed break-words">
            {isDynamicImportError
              ? "New application assets are being refreshed. Reloading..."
              : msg ||
                "An unexpected condition occurred while loading this view. You can reload or return to your library."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button
              onClick={() => {
                if (isDynamicImportError && typeof window !== "undefined") {
                  window.location.reload();
                } else {
                  router.invalidate();
                  reset();
                }
              }}
              className="atheneum-vault-btn inline-flex items-center justify-center rounded-full px-5 py-2 text-xs font-semibold cursor-pointer"
            >
              {isDynamicImportError ? "Reload page" : "Try again"}
            </button>
            <a
              href="/dashboard"
              className="inline-flex items-center justify-center rounded-full border border-border bg-background/70 px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Go to library
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

const STRUCTURED_SCHEMA = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Kamimo",
  applicationCategory: "EducationalApplication",
  operatingSystem: "All",
  description:
    "Kamimo — Your Personal Study Vault. Organize subjects, PDFs, YouTube playlists, lecture notes, focus music, and AI study assistance.",
});

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Kamimo — Your Personal Study Vault" },
      {
        name: "description",
        content:
          "Kamimo is your personal study vault for courses, PDFs, YouTube playlists, lecture notes, focus music, and AI study assistance.",
      },
      {
        property: "og:title",
        content: "Kamimo — Your Personal Study Vault",
      },
      {
        property: "og:description",
        content:
          "Kamimo is your personal study vault for courses, PDFs, YouTube playlists, lecture notes, focus music, and AI study assistance.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Kamimo" },
      { property: "og:image", content: "/assets/aistudio/kamimo-full-dark-bg_1c882bbc.png" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Kamimo — Your Personal Study Vault",
      },
      {
        name: "twitter:description",
        content:
          "Kamimo is your personal study vault for courses, PDFs, YouTube playlists, lecture notes, focus music, and AI study assistance.",
      },
      { name: "twitter:image", content: "/assets/aistudio/kamimo-full-dark-bg_1c882bbc.png" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: STRUCTURED_SCHEMA,
      },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Comic+Neue:ital,wght@0,700;1,700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:ital,wght@0,400;0,500;0,600;1,400&family=Spectral:ital,wght@0,400;0,600;0,700;1,400&display=swap",
      },
      { rel: "icon", href: "/assets/aistudio/kamimo-full-dark-bg_1c882bbc.png", type: "image/png" },
      {
        rel: "apple-touch-icon",
        href: "/assets/aistudio/kamimo-full-dark-bg_1c882bbc.png",
      },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useLocation();

  // Initialize Atheneum theme (Midnight Slate Dark default / Crisp Paper Light toggle)
  useEffect(() => {
    try {
      const saved = (localStorage.getItem("atheneum_device_theme") ||
        "atelier-charcoal") as DeviceThemeId;
      applyDeviceThemeToDOM(saved);
    } catch {
      applyDeviceThemeToDOM("atelier-charcoal");
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={250}>
        <GlobalMusicProvider>
          <OfflineBanner />
          <MaintenanceBanner />
          <AppUpdateBanner />
          <PageTransitionLoader />
          {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
          <Outlet />
          <CookieConsentBanner />
          <Toaster richColors position="top-center" />
        </GlobalMusicProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}
