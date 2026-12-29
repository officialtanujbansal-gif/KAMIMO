import "./lib/async-local-storage-polyfill";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";
import { installNativeDownloads } from "@/lib/nativeDownload";

installNativeDownloads();

interface RootErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  RootErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): RootErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[Atheneum] Root render error:", error, info);
  }

  override render() {
    if (this.state.error) {
      const msg = this.state.error.message || String(this.state.error);
      return (
        <div
          role="alert"
          className="flex min-h-screen items-center justify-center bg-background px-4 font-sans text-foreground"
        >
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-lg space-y-4">
            <h1 className="font-serif text-2xl font-bold tracking-tight">
              Atheneum could not display this screen
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground break-words leading-relaxed">
              {msg}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="inline-flex items-center justify-center rounded-lg border border-input bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function renderFatalMountFallback(rootElement: HTMLElement, err: unknown) {
  const detail = err instanceof Error ? err.message : String(err || "Unknown startup error");
  const wrapper = document.createElement("div");
  wrapper.setAttribute("role", "alert");
  wrapper.className = "flex min-h-screen items-center justify-center bg-background px-4 font-sans";
  const card = document.createElement("div");
  card.className =
    "max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center shadow-lg space-y-4";
  const title = document.createElement("h1");
  title.className = "font-serif text-2xl font-bold text-foreground";
  title.textContent = "Atheneum failed to start";
  const message = document.createElement("p");
  message.className = "text-xs sm:text-sm text-muted-foreground break-words";
  message.textContent = detail;
  const button = document.createElement("button");
  button.type = "button";
  button.className =
    "inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground";
  button.textContent = "Reload Page";
  button.onclick = () => window.location.reload();
  card.appendChild(title);
  card.appendChild(message);
  card.appendChild(button);
  wrapper.appendChild(card);
  rootElement.replaceChildren(wrapper);
}

// Auto-recover from dynamic module import / chunk load failures in Vite SPAs
if (typeof window !== "undefined") {
  const triggerReload = () => {
    try {
      const key = "tsr_dynamic_import_recovery";
      const last = Number(window.sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 10000) {
        window.sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
      }
    } catch {
      // Never loop if sessionStorage is unavailable in a sandboxed iframe
    }
  };

  window.addEventListener("vite:preloadError", () => {
    triggerReload();
  });

  window.addEventListener("error", (event) => {
    const msg = event?.message || "";
    if (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("error loading dynamically imported module") ||
      msg.includes("Importing a module script failed")
    ) {
      triggerReload();
    }
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reasonMsg = String(event?.reason?.message || event?.reason || "");
    if (
      reasonMsg.includes("Failed to fetch dynamically imported module") ||
      reasonMsg.includes("error loading dynamically imported module") ||
      reasonMsg.includes("Importing a module script failed")
    ) {
      triggerReload();
    }
  });
}

const rootElement = document.getElementById("root");
if (rootElement) {
  try {
    const router = getRouter();
    const root = ReactDOM.createRoot(rootElement);
    root.render(
      <React.StrictMode>
        <RootErrorBoundary>
          <RouterProvider router={router} />
        </RootErrorBoundary>
      </React.StrictMode>,
    );
  } catch (err) {
    console.error("[Atheneum] Fatal startup error:", err);
    renderFatalMountFallback(rootElement, err);
  }
}
