import { useState, useEffect, useCallback } from "react";

export type DeviceThemeId =
  | "auto"
  | "apple-glass"
  | "macos-titanium"
  | "android-material"
  | "cyberdeck-oled"
  | "gameboy-retro"
  | "creme-editorial";

export interface DeviceThemeMeta {
  id: DeviceThemeId;
  name: string;
  tagline: string;
  icon: string;
  badge: string;
  accentColor: string;
}

export const DEVICE_THEMES: DeviceThemeMeta[] = [
  {
    id: "auto",
    name: "Auto-Detect Device",
    tagline: "Dynamically senses your hardware and adapts aesthetics",
    icon: "⚡",
    badge: "SMART ADAPT",
    accentColor: "#3b82f6",
  },
  {
    id: "creme-editorial",
    name: "Creme Colour Family (Ivory & Linen)",
    tagline: "Warm vintage cream ivory, tactile warm parchment, & roasted espresso ink",
    icon: "📜",
    badge: "CREME FAMILY",
    accentColor: "#945d37",
  },
  {
    id: "apple-glass",
    name: "iOS Liquid Glass",
    tagline: "Frosted acrylic glass, deep blurs, & SF Pro elegance",
    icon: "🍎",
    badge: "CUPERTINO",
    accentColor: "#007aff",
  },
  {
    id: "macos-titanium",
    name: "Mac Titanium Studio",
    tagline: "Brushed slate metal, precision hair-lines, & pro polish",
    icon: "💻",
    badge: "M-SERIES PRO",
    accentColor: "#64748b",
  },
  {
    id: "android-material",
    name: "Pixel Material You",
    tagline: "Dynamic pastel hues, expressive shapes, & warm teal",
    icon: "🤖",
    badge: "MATERIAL 3",
    accentColor: "#10b981",
  },
  {
    id: "cyberdeck-oled",
    name: "Cyberdeck True OLED",
    tagline: "Pure pitch black (#000), neon matrix emerald, & laser edges",
    icon: "👾",
    badge: "TRUE OLED",
    accentColor: "#00ff9d",
  },
  {
    id: "gameboy-retro",
    name: "GameBoy Nostalgia",
    tagline: "1989 dot-matrix green LCD tint & retro tactile vibes",
    icon: "🕹️",
    badge: "RETRO 8-BIT",
    accentColor: "#8bac0f",
  },
];

const STORAGE_KEY = "atheneum_device_theme";

export function detectUserDevice(): {
  platformName: string;
  recommendedTheme: DeviceThemeId;
  deviceIcon: string;
} {
  if (typeof window === "undefined" || !navigator) {
    return { platformName: "Standard Device", recommendedTheme: "apple-glass", deviceIcon: "💻" };
  }

  const ua = navigator.userAgent || "";
  const platform =
    (navigator as unknown as { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    "";

  if (/iPhone|iPad|iPod/i.test(ua)) {
    return { platformName: "Apple iOS Device", recommendedTheme: "apple-glass", deviceIcon: "📱" };
  }
  if (/Macintosh|MacIntel|MacPPC|Mac68K/i.test(platform) || /Mac OS X/i.test(ua)) {
    return { platformName: "macOS Studio", recommendedTheme: "macos-titanium", deviceIcon: "💻" };
  }
  if (/Android/i.test(ua)) {
    return {
      platformName: "Android Device",
      recommendedTheme: "android-material",
      deviceIcon: "🤖",
    };
  }
  if (/Linux/i.test(ua) || /CrOS/i.test(ua)) {
    return {
      platformName: "Cyberdeck / Linux",
      recommendedTheme: "cyberdeck-oled",
      deviceIcon: "👾",
    };
  }
  if (/Win/i.test(platform) || /Windows/i.test(ua)) {
    return {
      platformName: "Windows Machine",
      recommendedTheme: "macos-titanium",
      deviceIcon: "🖥️",
    };
  }

  return { platformName: "Modern Workstation", recommendedTheme: "apple-glass", deviceIcon: "⚡" };
}

export function applyDeviceThemeToDOM(theme: DeviceThemeId) {
  if (typeof document === "undefined") return;

  let active = theme;
  if (theme === "auto") {
    active = detectUserDevice().recommendedTheme;
  }

  document.documentElement.setAttribute("data-device-theme", active);

  // If cyberdeck-oled, ensure dark class is set; if gameboy, custom styling
  if (active === "cyberdeck-oled") {
    document.documentElement.classList.add("dark");
  } else if (active === "apple-glass" || active === "creme-editorial") {
    document.documentElement.classList.remove("dark");
  }
}

export const OPEN_DEVICE_THEME_EVENT = "atheneum-open-device-theme";

export function openDeviceThemeSelector() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_DEVICE_THEME_EVENT));
  }
}

export function useDeviceTheme() {
  const [theme, setThemeState] = useState<DeviceThemeId>(() => {
    if (typeof window === "undefined") return "auto";
    const saved = localStorage.getItem(STORAGE_KEY) as DeviceThemeId | null;
    return saved && DEVICE_THEMES.some((t) => t.id === saved) ? saved : "auto";
  });

  const [detectedInfo, setDetectedInfo] = useState(() => detectUserDevice());

  useEffect(() => {
    setDetectedInfo(detectUserDevice());
    applyDeviceThemeToDOM(theme);
  }, [theme]);

  const setDeviceTheme = useCallback((newTheme: DeviceThemeId) => {
    setThemeState(newTheme);
    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
      applyDeviceThemeToDOM(newTheme);
      window.dispatchEvent(new CustomEvent("atheneum-device-theme-change", { detail: newTheme }));
    } catch {
      // Storage safe ignore
    }
  }, []);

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

  const activeResolvedTheme: DeviceThemeId =
    theme === "auto" ? detectedInfo.recommendedTheme : theme;

  return {
    theme,
    activeResolvedTheme,
    detectedInfo,
    setDeviceTheme,
    themes: DEVICE_THEMES,
  };
}
