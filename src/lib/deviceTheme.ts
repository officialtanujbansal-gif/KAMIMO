import { useState, useEffect, useCallback } from "react";

export type DeviceThemeId = "auto" | "atelier-paper" | "atelier-charcoal";

export interface DeviceThemeMeta {
  id: DeviceThemeId;
  name: string;
  tagline: string;
  accentColor: string;
}

export const DEVICE_THEMES: DeviceThemeMeta[] = [
  {
    id: "atelier-charcoal",
    name: "Midnight Slate (Dark)",
    tagline: "Deep illustrated slate canvas with glowing cyan, violet, and amber accents",
    accentColor: "#22D3EE",
  },
  {
    id: "atelier-paper",
    name: "Crisp Paper (Light)",
    tagline: "Warm cream sketchbook paper, deep charcoal ink, and crisp sky-blue accents",
    accentColor: "#0284C7",
  },
  {
    id: "auto",
    name: "System Preference",
    tagline: "Follow your operating system light or dark appearance automatically",
    accentColor: "#22D3EE",
  },
];

const STORAGE_KEY = "atheneum_device_theme";

function resolveEffectiveTheme(
  theme: DeviceThemeId | string | null | undefined,
): "atelier-paper" | "atelier-charcoal" {
  if (theme === "atelier-charcoal") return "atelier-charcoal";
  if (theme === "atelier-paper") return "atelier-paper";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "atelier-charcoal"
      : "atelier-paper";
  }
  return "atelier-charcoal";
}

export function applyDeviceThemeToDOM(theme: DeviceThemeId | string) {
  if (typeof document === "undefined") return;
  const resolved = resolveEffectiveTheme(theme);
  document.documentElement.setAttribute("data-device-theme", resolved);
  if (resolved === "atelier-charcoal") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
}

export function useDeviceTheme() {
  const [theme, setThemeState] = useState<DeviceThemeId>(() => {
    if (typeof window === "undefined") return "atelier-charcoal";
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "atelier-charcoal" || saved === "atelier-paper" || saved === "auto") {
        return saved;
      }
    } catch {
      // ignore blocked storage
    }
    return "atelier-charcoal";
  });

  useEffect(() => {
    applyDeviceThemeToDOM(theme);
    if (theme !== "auto" || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyDeviceThemeToDOM("auto");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [theme]);

  const setDeviceTheme = useCallback((newTheme: DeviceThemeId) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
      applyDeviceThemeToDOM(newTheme);
      window.dispatchEvent(new CustomEvent("atheneum-device-theme-change", { detail: newTheme }));
    } catch {
      // ignore
    }
  }, []);

  const toggleDarkMode = useCallback(() => {
    const resolved = resolveEffectiveTheme(theme);
    setDeviceTheme(resolved === "atelier-charcoal" ? "atelier-paper" : "atelier-charcoal");
  }, [theme, setDeviceTheme]);

  useEffect(() => {
    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<DeviceThemeId>;
      if (custom.detail && custom.detail !== theme) {
        setThemeState(custom.detail);
      }
    };
    window.addEventListener("atheneum-device-theme-change", handleSync);
    return () => window.removeEventListener("atheneum-device-theme-change", handleSync);
  }, [theme]);

  const activeResolvedTheme = resolveEffectiveTheme(theme);

  return {
    theme,
    activeResolvedTheme,
    isDark: activeResolvedTheme === "atelier-charcoal",
    setDeviceTheme,
    toggleDarkMode,
    themes: DEVICE_THEMES,
  };
}
