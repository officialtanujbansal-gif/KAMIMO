import React from "react";

export interface AtheneumLogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
  showGlow?: boolean;
  variant?: "default" | "subtle" | "ai";
}

/**
 * Atheneum Atelier Book & Manuscript Emblem
 * Crafted in crisp paper/charcoal with balanced Red (#DC2626), Yellow (#EAB308), and Blue (#2563EB) Atelier accents.
 */
export function AtheneumLogo({ size = 32, className = "", ...props }: AtheneumLogoProps) {
  const width = typeof size === "number" ? `${size}px` : size;
  const height = typeof size === "number" ? `${size}px` : size;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width, height }}
      className={`inline-block shrink-0 select-none ${className}`}
      aria-label="Atheneum Emblem"
      role="img"
      {...props}
    >
      {/* Crisp folio cover */}
      <rect
        x="8"
        y="6"
        width="48"
        height="52"
        rx="6"
        className="fill-[#FFFFFF] stroke-[#141416] dark:fill-[#1A1A1D] dark:stroke-[#F3F2EE]"
        strokeWidth="2.5"
      />
      {/* Cobalt Blue spine band */}
      <path
        d="M 10 8 C 8.9 8 8 8.9 8 10 L 8 54 C 8 55.1 8.9 56 10 56 L 18 56 L 18 8 Z"
        className="fill-[#2563EB] dark:fill-[#3B82F6]"
      />
      {/* Red editorial rule */}
      <line
        x1="25"
        y1="20"
        x2="47"
        y2="20"
        className="stroke-[#DC2626] dark:stroke-[#F87171]"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {/* Neutral text lines */}
      <line
        x1="25"
        y1="29"
        x2="44"
        y2="29"
        className="stroke-[#141416] dark:stroke-[#F3F2EE]"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line
        x1="25"
        y1="36"
        x2="47"
        y2="36"
        className="stroke-[#5C5B57] dark:stroke-[#9C9A93]"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Yellow ribbon bookmark */}
      <path
        d="M 38 41 L 46 41 L 46 53 L 42 49.5 L 38 53 Z"
        className="fill-[#EAB308] dark:fill-[#FACC15]"
      />
    </svg>
  );
}

/**
 * AthenAI Triad Emblem
 */
export function AthenAiLogo({ size = 20, className = "", ...props }: AtheneumLogoProps) {
  const width = typeof size === "number" ? `${size}px` : size;
  const height = typeof size === "number" ? `${size}px` : size;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width, height }}
      className={`inline-block shrink-0 select-none ${className}`}
      aria-label="AthenAI Emblem"
      role="img"
      {...props}
    >
      <circle cx="22" cy="24" r="9" className="fill-[#DC2626] dark:fill-[#F87171]" />
      <rect
        x="34"
        y="15"
        width="17"
        height="17"
        rx="3"
        className="fill-[#EAB308] dark:fill-[#FACC15]"
      />
      <path d="M 32 34 L 51 52 L 13 52 Z" className="fill-[#2563EB] dark:fill-[#3B82F6]" />
    </svg>
  );
}

export interface AtheneumBrandLockupProps {
  className?: string;
  logoSize?: number;
  showSubtitle?: boolean;
  showAiBadge?: boolean;
  orientation?: "horizontal" | "vertical";
}

/**
 * Clean Atelier Editorial Brand Lockup
 */
export function AtheneumBrandLockup({
  className = "",
  logoSize = 28,
  orientation = "horizontal",
}: AtheneumBrandLockupProps) {
  if (orientation === "vertical") {
    return (
      <div className={`flex flex-col items-center text-center gap-2 ${className}`}>
        <AtheneumLogo size={logoSize} />
        <span className="font-serif font-semibold text-2xl tracking-tight text-foreground">
          Atheneum
        </span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <AtheneumLogo size={logoSize} />
      <span className="font-serif font-semibold text-lg tracking-tight text-foreground whitespace-nowrap">
        Atheneum
      </span>
    </div>
  );
}
