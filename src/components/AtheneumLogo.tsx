import React from "react";
import { cn } from "@/lib/utils";

export const KAMIMO_FULL_DARK_BG = "/assets/aistudio/kamimo-full-dark-bg_1c882bbc.png";
export const KAMIMO_FULL_TRANSPARENT_DARK =
  "/assets/aistudio/kamimo-full-transparent-for-dark_17f1a923.png";
export const KAMIMO_FULL_TRANSPARENT_LIGHT =
  "/assets/aistudio/kamimo-full-transparent-for-light_9f86480f.png";
export const KAMIMO_WORDMARK_SRC = "/assets/aistudio/kamimo-wordmark_71fc8099.png";

export interface AtheneumLogoProps {
  size?: number | string;
  className?: string;
  showGlow?: boolean;
  variant?: "default" | "subtle" | "ai" | "tile";
}

/**
 * Complete Kamimo Brand Logo — includes Kanji (紙も), Romaji (kamimo),
 * English tagline (YOUR PERSONAL STUDY VAULT), and Hiragana (かみも).
 * Uses transparent artwork in both light and dark modes.
 */
export function AtheneumLogo({
  size = 48,
  className = "",
  variant = "default",
}: AtheneumLogoProps) {
  const px = typeof size === "number" ? `${size}px` : size;

  if (variant === "tile") {
    return (
      <img
        src={KAMIMO_FULL_DARK_BG}
        alt="Kamimo — 紙も かみも — Your Personal Study Vault"
        draggable={false}
        style={{ width: px, height: px }}
        className={cn(
          "inline-block shrink-0 rounded-lg object-contain ring-1 ring-white/15 select-none",
          className,
        )}
      />
    );
  }

  return (
    <span
      style={{ width: px, height: px }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center select-none",
        className,
      )}
    >
      <img
        src={KAMIMO_FULL_TRANSPARENT_LIGHT}
        alt="Kamimo — 紙も かみも — Your Personal Study Vault"
        draggable={false}
        className="h-full w-full object-contain dark:hidden"
      />
      <img
        src={KAMIMO_FULL_TRANSPARENT_DARK}
        alt="Kamimo — 紙も かみも — Your Personal Study Vault"
        draggable={false}
        className="hidden h-full w-full object-contain dark:block drop-shadow-[0_2px_10px_rgba(34,211,238,0.18)]"
      />
    </span>
  );
}

/**
 * Complete Kamimo logo with crisp horizontal wordmark and multi-script tagline beside it.
 * Used across headers, footers, and standalone page chrome.
 */
export function KamimoWordmark({
  height = 46,
  className = "",
  showTagline = true,
  subtitle = "紙も · かみも · Personal Study Vault",
}: {
  height?: number | string;
  className?: string;
  showTagline?: boolean;
  subtitle?: string;
}) {
  const numericHeight = typeof height === "number" ? height : 46;
  const wordmarkHeight = Math.max(18, Math.round(numericHeight * 0.44));
  const compactSubtitle = numericHeight <= 48;

  return (
    <span className={cn("inline-flex items-center gap-2.5 shrink-0 select-none", className)}>
      <AtheneumLogo size={numericHeight} />
      <span className="flex flex-col items-start justify-center leading-none">
        <img
          src={KAMIMO_WORDMARK_SRC}
          alt="Kamimo"
          draggable={false}
          style={{ height: `${wordmarkHeight}px` }}
          className="w-auto object-contain select-none"
        />
        {showTagline && (
          <span
            className={cn(
              "mt-1 whitespace-nowrap font-sans font-semibold tracking-[0.04em] text-muted-foreground",
              compactSubtitle ? "hidden sm:block text-[9.5px]" : "text-[11px]",
            )}
          >
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * Compact Kamimo emblem tile for small inline badges and icons.
 */
export function AthenAiLogo({ size = 28, className = "" }: AtheneumLogoProps) {
  return <AtheneumLogo size={size} variant="tile" className={className} />;
}

export interface AtheneumBrandLockupProps {
  className?: string;
  logoSize?: number;
  showSubtitle?: boolean;
  showAiBadge?: boolean;
  orientation?: "horizontal" | "vertical";
}

/**
 * Complete Kamimo Brand Lockup with transparent logo and crisp text beside or below it.
 */
export function AtheneumBrandLockup({
  className = "",
  logoSize = 56,
  showSubtitle = true,
  orientation = "horizontal",
}: AtheneumBrandLockupProps) {
  if (orientation === "vertical") {
    return (
      <div className={cn("flex flex-col items-center text-center gap-3", className)}>
        <AtheneumLogo size={Math.max(120, logoSize * 2.2)} />
        <img
          src={KAMIMO_WORDMARK_SRC}
          alt="Kamimo"
          draggable={false}
          className="h-7 w-auto object-contain select-none"
        />
        {showSubtitle && (
          <span className="text-xs font-medium tracking-wide text-muted-foreground">
            紙も · かみも · Your Personal Study Vault
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-3.5", className)}>
      <AtheneumLogo size={Math.max(46, logoSize)} />
      <div className="flex flex-col items-start justify-center min-w-0 leading-tight">
        <img
          src={KAMIMO_WORDMARK_SRC}
          alt="Kamimo"
          draggable={false}
          style={{ height: `${Math.max(20, Math.round(logoSize * 0.36))}px` }}
          className="w-auto object-contain select-none"
        />
        {showSubtitle && (
          <>
            <span className="mt-1 text-xs font-semibold tracking-wide text-foreground/90">
              紙も · かみも
            </span>
            <span className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
              Your Personal Study Vault
            </span>
          </>
        )}
      </div>
    </div>
  );
}
