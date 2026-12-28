import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Warm illustrated wooden shelf plank matching the reference bookcase.
 */
export function WoodShelfPlank({
  className,
  thick = false,
}: {
  className?: string;
  thick?: boolean;
}) {
  return (
    <div
      className={cn(
        "library-shelf-plank w-full select-none",
        thick ? "h-5 rounded-b-[4px]" : "h-[18px] rounded-b-[3px]",
        className,
      )}
      aria-hidden="true"
    />
  );
}

/**
 * Warm dark-brown illustrated wooden bookcase frame matching the reference shelf:
 * flat-shaded walnut frame, dark brown recessed interior wall, crisp dark ink outlines,
 * and thick horizontal timber shelf planks.
 */
export function RealBookcaseFrame({
  children,
  className,
  innerClassName,
  showBottomPlank = true,
  showTopCornice = true,
  glassFront = false,
}: {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  showBottomPlank?: boolean;
  showTopCornice?: boolean;
  glassFront?: boolean;
}) {
  void glassFront;
  return (
    <div className={cn("shelf-textured-frame relative rounded-[10px]", className)}>
      <div className="relative rounded-[6px] overflow-hidden bg-[#3a2a1d] dark:bg-[#2b1f15] border-[1.5px] border-[#1f160f]">
        {/* Top dark timber rail */}
        {showTopCornice && (
          <div
            className="relative h-3 w-full bg-gradient-to-b from-[#694e37] via-[#523b28] to-[#3a291b] border-b-[1.5px] border-[#1f160f]"
            aria-hidden="true"
          />
        )}

        {/* Recessed warm dark-brown interior shelf cavity */}
        <div className="relative px-2.5 sm:px-3 pt-0.5">
          <div
            className={cn(
              "illustrated-bookcase-interior relative overflow-hidden rounded-[3px] border-x-[1.5px] border-[#1f160f]",
              innerClassName,
            )}
          >
            {/* Subtle top underside shadow cast by the upper plank */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-[#1f150d]/55 to-transparent"
              aria-hidden="true"
            />
            <div className="relative z-10">{children}</div>
          </div>
        </div>

        {/* Bottom warm brown timber shelf plank */}
        {showBottomPlank ? (
          <div className="relative px-0">
            <WoodShelfPlank thick />
          </div>
        ) : (
          <div className="relative h-3 w-full bg-gradient-to-t from-[#2a1d13] to-[#4e3826] border-t-[1.5px] border-[#1f160f]" />
        )}
      </div>
    </div>
  );
}

/**
 * High-contrast brass library catalog nameplate mounted clearly on a shelf or bookcase.
 */
export function BrassShelfPlaque({
  label,
  sublabel,
  accentColor,
  className,
}: {
  label: string;
  sublabel?: string;
  accentColor?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "shelf-brass-plaque inline-flex items-center gap-2 rounded-[5px] px-3 py-1.5 max-w-full",
        className,
      )}
    >
      {/* Corner rivet */}
      <span
        className="h-2 w-2 rounded-full bg-black/35 ring-1 ring-black/25 shrink-0"
        style={accentColor ? { backgroundColor: accentColor } : undefined}
        aria-hidden="true"
      />
      <span className="font-serif text-[13px] sm:text-sm font-bold tracking-tight truncate leading-none">
        {label}
      </span>
      {sublabel && (
        <span className="font-mono text-[10px] font-semibold tracking-wider uppercase text-black/75 shrink-0 leading-none">
          {sublabel}
        </span>
      )}
      <span className="h-1.5 w-1.5 rounded-full bg-black/35 shrink-0" aria-hidden="true" />
    </div>
  );
}
