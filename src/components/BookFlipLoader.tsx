import React from "react";
import { cn } from "@/lib/utils";

export interface BookFlipLoaderProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const LEAF_CLASSES = [
  "book-loader-leaf book-loader-leaf-1",
  "book-loader-leaf book-loader-leaf-2",
  "book-loader-leaf book-loader-leaf-3",
  "book-loader-leaf book-loader-leaf-4",
  "book-loader-leaf book-loader-leaf-5",
] as const;

function PageLines({ variant }: { variant: "front" | "back" }) {
  return (
    <>
      <span
        className={cn(
          "book-loader-line",
          variant === "front" ? "book-loader-line-accent" : "book-loader-line-short",
        )}
      />
      <span className="book-loader-line book-loader-line-full" />
      <span className="book-loader-line book-loader-line-med" />
      <span className="book-loader-line book-loader-line-full" />
      <span className="book-loader-line book-loader-line-short" />
      <span className="book-loader-line book-loader-line-med" />
      <span className="book-loader-line book-loader-line-full" />
    </>
  );
}

/**
 * Tactile 3D open hardcover book with pages continuously turning across the stitched spine.
 * Pure CSS compositor animation honoring light/dark themes and prefers-reduced-motion.
 */
export function BookFlipLoader({ size = "lg", className }: BookFlipLoaderProps) {
  return (
    <div
      className={cn(
        "book-loader-stage select-none",
        size === "md" && "book-loader-stage-md",
        size === "sm" && "book-loader-stage-sm",
        className,
      )}
      aria-hidden="true"
    >
      <div className="book-loader-shadow" />
      <div className="book-loader-book">
        {/* Hardcover clothbound boards */}
        <div className="book-loader-cover book-loader-cover-left" />
        <div className="book-loader-cover book-loader-cover-right" />

        {/* Bookmark ribbon peeking below spine */}
        <div className="book-loader-ribbon" />

        {/* Resting page blocks */}
        <div className="book-loader-stack book-loader-stack-left">
          <div className="flex flex-col gap-[7px] px-[11px] py-[14px]">
            <PageLines variant="back" />
          </div>
        </div>
        <div className="book-loader-stack book-loader-stack-right">
          <div className="flex flex-col gap-[7px] px-[11px] py-[14px]">
            <PageLines variant="front" />
          </div>
        </div>

        {/* Animated turning leaves */}
        {LEAF_CLASSES.map((leafClass) => (
          <div key={leafClass} className={leafClass}>
            <div className="book-loader-face book-loader-face-front">
              <PageLines variant="front" />
            </div>
            <div className="book-loader-face book-loader-face-back">
              <PageLines variant="back" />
            </div>
          </div>
        ))}

        {/* Stitched central spine */}
        <div className="book-loader-spine" />
      </div>
    </div>
  );
}
