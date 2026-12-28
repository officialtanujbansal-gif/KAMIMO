import React from "react";
import { BookFlipLoader } from "@/components/BookFlipLoader";

export interface LoadingScreenProps {
  message?: string;
  subtext?: string;
  fullscreen?: boolean;
  showPillars?: boolean;
}

export function LoadingScreen({
  message = "Opening your library…",
  subtext = "Turning to your shelves, notes, and study materials",
  fullscreen = true,
}: LoadingScreenProps) {
  return (
    <div
      data-loading-screen="true"
      role="status"
      aria-live="polite"
      aria-label={message}
      className={`flex flex-col items-center justify-center bg-background text-foreground select-none ${
        fullscreen
          ? "fixed inset-0 z-[9998] min-h-screen w-screen px-6 py-10"
          : "relative w-full py-14 min-h-[380px]"
      }`}
    >
      {/* Top hairline progress track */}
      {fullscreen && (
        <div
          className="fixed top-0 left-0 right-0 h-[2px] bg-border/80 overflow-hidden z-[9999] pointer-events-none"
          aria-hidden="true"
        >
          <div className="h-full bg-primary book-loader-progress-bar" />
        </div>
      )}

      <div className="flex flex-col items-center text-center max-w-sm">
        <BookFlipLoader size={fullscreen ? "lg" : "md"} />

        <h2 className="mt-7 font-serif text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
          Kamimo
        </h2>

        <p className="mt-2 text-sm font-medium text-foreground/90">{message}</p>

        {subtext && (
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed text-balance">
            {subtext}
          </p>
        )}
      </div>
    </div>
  );
}
