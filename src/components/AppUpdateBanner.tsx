import { useEffect, useState } from "react";

const REPO = "officialtanujbansal-gif/KAMIMO";
const DISMISSED_KEY = "kamimo_dismissed_update";
// Set by the release workflow; empty on the website and in local development.
const CURRENT = (import.meta.env["VITE_APP_VERSION"] as string | undefined) ?? "";

function installerName(): string | null {
  const native = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor;
  if (native?.isNativePlatform?.()) return "Kamimo.apk";
  return navigator.userAgent.includes("Electron") ? "Kamimo-Setup.exe" : null;
}

function isNewer(latest: string, current: string): boolean {
  const a = latest.split(".").map(Number);
  const b = current.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff) return diff > 0;
  }
  return false;
}

/** Tells users of the Windows and Android apps that a newer release is out. */
export function AppUpdateBanner() {
  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);

  useEffect(() => {
    const file = installerName();
    if (!CURRENT || !file) return;
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
      .then((res) => (res.ok ? res.json() : null))
      .then((release: { tag_name?: string } | null) => {
        const version = release?.tag_name?.replace(/^app-v|^v/, "");
        if (!version || !isNewer(version, CURRENT)) return;
        if (localStorage.getItem(DISMISSED_KEY) === version) return;
        setUpdate({
          version,
          url: `https://github.com/${REPO}/releases/latest/download/${file}`,
        });
      })
      .catch(() => {
        // offline: check again on the next launch
      });
  }, []);

  if (!update) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 right-4 z-[100] mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm text-card-foreground shadow-xl"
    >
      <span className="flex-1">Kamimo {update.version} is available.</span>
      <a
        href={update.url}
        target="_blank"
        rel="noreferrer"
        className="rounded-md bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
      >
        Download
      </a>
      <button
        type="button"
        className="text-muted-foreground"
        onClick={() => {
          localStorage.setItem(DISMISSED_KEY, update.version);
          setUpdate(null);
        }}
      >
        Later
      </button>
    </div>
  );
}
