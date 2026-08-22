import React from "react";

export interface AtheneumLogoProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  className?: string;
  showGlow?: boolean;
  /** Blend variant */
  variant?: "default" | "subtle" | "ai";
}

/**
 * Atheneum Official 3D Study Vault Emblem (Without Phone)
 * Features the open 3D vault book with glowing cyan interior, keyhole on the front door panel,
 * dynamic orbiting neon blue ring, 3 floating productivity cards on the left, and 4-point star sparkle.
 */
export function AtheneumLogo({
  size = 32,
  className = "",
  showGlow = true,
  variant = "default",
  ...props
}: AtheneumLogoProps) {
  const width = typeof size === "number" ? `${size}px` : size;
  const height = typeof size === "number" ? `${size}px` : size;

  return (
    <svg
      viewBox="0 0 260 240"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width, height }}
      className={`inline-block shrink-0 transition-transform select-none ${className}`}
      aria-label="Atheneum Official Logo"
      role="img"
      {...props}
    >
      <defs>
        {/* Glowing vault interior gradient */}
        <linearGradient id="vault-glow-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E40AF" />
        </linearGradient>

        {/* Orbiting 3D Ribbon gradient */}
        <linearGradient id="orbital-ring-grad" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="45%" stopColor="#2563EB" />
          <stop offset="85%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>

        {/* Dark Vault Outer Shell */}
        <linearGradient id="vault-shell-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="60%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>

        {/* Vault Door Gradient */}
        <linearGradient id="vault-door-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="30%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>

        {/* Floating Card Gradient */}
        <linearGradient id="float-card-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F1F5F9" />
        </linearGradient>

        {/* Sparkle Star Gradient */}
        <linearGradient id="sparkle-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="50%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>

        {/* Ambient Drop Shadow & Glow */}
        {showGlow && (
          <filter id="vault-soft-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        )}
      </defs>

      <g filter={showGlow ? "url(#vault-soft-glow)" : undefined}>
        {/* --- 1. Orbiting Ribbon (Back Half) --- */}
        <path
          d="M 68 122 C 78 88, 162 70, 204 100 C 218 110, 214 125, 196 138"
          stroke="url(#orbital-ring-grad)"
          strokeWidth="11"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />

        {/* --- 2. Floating Dotted Connectors on the Left --- */}
        <path
          d="M 60 58 C 45 72, 45 92, 60 102 C 42 115, 46 142, 62 148"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeDasharray="3 4"
          fill="none"
          opacity="0.6"
        />

        {/* Floating Tag 1: Bookmark */}
        <g transform="translate(56, 40)">
          <rect
            width="24"
            height="24"
            rx="6"
            fill="url(#float-card-grad)"
            stroke="#E2E8F0"
            strokeWidth="1"
            filter="drop-shadow(0 2px 4px rgba(0,0,0,0.08))"
          />
          <path
            d="M 8 7 L 16 7 L 16 17 L 12 14 L 8 17 Z"
            fill="#3B82F6"
            stroke="#2563EB"
            strokeWidth="0.75"
            strokeLinejoin="round"
          />
        </g>

        {/* Floating Tag 2: List */}
        <g transform="translate(56, 82)">
          <rect
            width="24"
            height="24"
            rx="6"
            fill="url(#float-card-grad)"
            stroke="#E2E8F0"
            strokeWidth="1"
            filter="drop-shadow(0 2px 4px rgba(0,0,0,0.08))"
          />
          <path
            d="M 8 9 L 16 9 M 8 12 L 16 12 M 8 15 L 13 15"
            stroke="#3B82F6"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </g>

        {/* Floating Tag 3: Checkbox */}
        <g transform="translate(56, 124)">
          <rect
            width="24"
            height="24"
            rx="6"
            fill="url(#float-card-grad)"
            stroke="#E2E8F0"
            strokeWidth="1"
            filter="drop-shadow(0 2px 4px rgba(0,0,0,0.08))"
          />
          <rect x="7" y="7" width="10" height="10" rx="2.5" fill="#3B82F6" />
          <path
            d="M 9.5 12 L 11.2 13.7 L 14.5 10"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* --- 3. 3D Vault Book Body & Glowing Chamber --- */}
        {/* Main Book Back Shell (Dark Obsidian Monolith) */}
        <path
          d="M 104 52 C 104 40, 114 32, 126 32 L 158 32 C 168 32, 178 40, 178 52 L 178 154 C 178 166, 168 174, 158 174 L 126 174 C 114 174, 104 166, 104 154 Z"
          fill="url(#vault-shell-grad)"
          stroke="#334155"
          strokeWidth="1"
        />

        {/* Glowing Inner Chamber (Bright Neon Cyan Portal) */}
        <path
          d="M 112 44 C 112 38, 118 36, 124 36 L 152 36 C 158 36, 164 38, 164 44 L 164 162 C 164 168, 158 170, 152 170 L 124 170 C 118 170, 112 168, 112 162 Z"
          fill="url(#vault-glow-grad)"
        />

        {/* Inner Light Rim Highlight */}
        <path
          d="M 116 46 L 116 160"
          stroke="#E0F2FE"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Book Spine / Shadow Accent */}
        <path
          d="M 104 50 L 104 156 C 104 164, 108 170, 116 172 L 116 38 C 108 40, 104 44, 104 50 Z"
          fill="#020617"
          opacity="0.65"
        />

        {/* --- 4. Open 3D Vault Door with White Keyhole --- */}
        <g transform="translate(130, 52)">
          {/* Angled Door Slab (Perspective Extrusion) */}
          <path
            d="M 0 0 C 4 -2, 14 -3, 20 2 L 34 88 C 36 94, 28 98, 22 96 L 2 86 C -2 84, -2 78, 0 72 Z"
            fill="#0F172A"
            stroke="#475569"
            strokeWidth="0.75"
          />
          <path
            d="M 2 2 C 6 0, 14 0, 19 4 L 32 86 C 34 91, 28 94, 22 92 L 4 82 C 1 80, 1 74, 2 2 Z"
            fill="url(#vault-door-grad)"
          />

          {/* Door Front Edge Glow */}
          <path
            d="M 2 2 L 4 82"
            stroke="#38BDF8"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.9"
          />

          {/* Keyhole Cutout (White Emblem on Front Panel) */}
          <g transform="translate(14, 38)">
            <circle cx="4" cy="4" r="3.5" fill="#FFFFFF" />
            <path d="M 2.2 6.5 L 5.8 6.5 L 6.5 12 L 1.5 12 Z" fill="#FFFFFF" />
          </g>
        </g>

        {/* --- 5. Orbiting Ribbon (Front Half - Sweeps around Vault Base) --- */}
        <path
          d="M 62 134 C 70 166, 145 186, 196 156 C 218 142, 228 126, 214 116 C 206 110, 192 118, 178 128"
          stroke="url(#orbital-ring-grad)"
          strokeWidth="12"
          strokeLinecap="round"
          fill="none"
        />

        {/* Orbiting Ribbon Edge Highlight */}
        <path
          d="M 68 138 C 76 166, 145 182, 192 154"
          stroke="#E0F2FE"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.8"
        />

        {/* --- 6. Top Right 4-Point Sparkle Star --- */}
        <g transform="translate(196, 26)">
          <path
            d="M 12 0 C 12 6.5, 17.5 12, 24 12 C 17.5 12, 12 17.5, 12 24 C 12 17.5, 6.5 12, 0 12 C 6.5 12, 12 6.5, 12 0 Z"
            fill="url(#sparkle-grad)"
          />
        </g>
      </g>
    </svg>
  );
}

/**
 * Athen AI Intelligence Sparkle Emblem
 */
export function AthenAiLogo({
  size = 22,
  className = "",
  showGlow = true,
  ...props
}: AtheneumLogoProps) {
  const width = typeof size === "number" ? `${size}px` : size;
  const height = typeof size === "number" ? `${size}px` : size;

  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ width, height }}
      className={`inline-block shrink-0 select-none ${className}`}
      aria-label="Athen AI Logo"
      role="img"
      {...props}
    >
      <defs>
        <linearGradient id="athenai-pill-glow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
      </defs>

      {/* 4-point Diamond Star */}
      <path
        d="M 60 10 C 60 37, 83 60, 110 60 C 83 60, 60 83, 60 110 C 60 83, 37 60, 10 60 C 37 60, 60 37, 60 10 Z"
        fill="url(#athenai-pill-glow)"
      />
      <circle cx="60" cy="60" r="8" fill="#FFFFFF" opacity="0.9" />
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
 * Official Atheneum Brand Lockup:
 * Emblem + ATHENEUM (with stylized A and 3-bar Xi E) + • — PERSONAL STUDY VAULT — • + WITH Athen AI
 */
export function AtheneumBrandLockup({
  className = "",
  logoSize = 36,
  showSubtitle = true,
  showAiBadge = true,
  orientation = "horizontal",
}: AtheneumBrandLockupProps) {
  if (orientation === "vertical") {
    return (
      <div className={`flex flex-col items-center text-center ${className}`}>
        <div className="relative mb-3 flex items-center justify-center">
          <AtheneumLogo size={logoSize} />
        </div>

        {/* Wordmark ATHENEUM with stylized Greek Delta A and Xi E */}
        <div className="flex items-center justify-center gap-1 font-bold text-2xl sm:text-3xl tracking-[0.2em] uppercase text-foreground">
          {/* Stylized A */}
          <span className="relative inline-flex items-center justify-center">
            <svg width="22" height="24" viewBox="0 0 24 24" fill="none" className="inline-block">
              <path
                d="M 12 3 L 22 21 L 2 21 Z"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="15" r="2" fill="currentColor" />
            </svg>
          </span>
          <span>TH</span>
          {/* Stylized E with 3 blue horizontal bars */}
          <span className="inline-flex flex-col justify-center gap-[3.5px] px-0.5">
            <span className="h-[3.2px] w-4 rounded-full bg-blue-500" />
            <span className="h-[3.2px] w-3 rounded-full bg-blue-500" />
            <span className="h-[3.2px] w-4 rounded-full bg-blue-500" />
          </span>
          <span>NEUM</span>
        </div>

        {/* Subtitle */}
        {showSubtitle && (
          <div className="flex items-center gap-2 mt-1.5 text-[10px] sm:text-xs tracking-[0.25em] uppercase text-muted-foreground font-medium">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
            <span className="h-px w-6 bg-blue-500/60" />
            <span className="text-foreground/80 font-semibold">Personal Study Vault</span>
            <span className="h-px w-6 bg-blue-500/60" />
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          </div>
        )}

        {/* WITH Athen AI Pill */}
        {showAiBadge && (
          <div className="flex items-center gap-1.5 mt-3">
            <span className="text-[10px] tracking-widest uppercase font-semibold text-muted-foreground">
              WITH
            </span>
            <div className="flex items-center gap-1 rounded-md bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs border border-blue-500/30">
              <span>Athen AI</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="relative flex items-center justify-center shrink-0">
        <AtheneumLogo size={logoSize} />
      </div>

      <div className="flex flex-col min-w-0">
        {/* Wordmark ATHENEUM */}
        <div className="flex items-center gap-0.5 font-bold text-lg sm:text-xl tracking-[0.18em] uppercase text-foreground leading-none">
          {/* Stylized A */}
          <span className="relative inline-flex items-center justify-center mr-0.5">
            <svg width="15" height="17" viewBox="0 0 24 24" fill="none" className="inline-block">
              <path
                d="M 12 3 L 22 21 L 2 21 Z"
                stroke="currentColor"
                strokeWidth="3.4"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="15" r="2.2" fill="currentColor" />
            </svg>
          </span>
          <span>TH</span>
          {/* Stylized E with 3 blue horizontal bars */}
          <span className="inline-flex flex-col justify-center gap-[2.5px] px-0.5">
            <span className="h-[2.5px] w-3 rounded-full bg-blue-500" />
            <span className="h-[2.5px] w-2.2 rounded-full bg-blue-500" />
            <span className="h-[2.5px] w-3 rounded-full bg-blue-500" />
          </span>
          <span>NEUM</span>
        </div>

        {showSubtitle && (
          <div className="flex items-center gap-1.5 mt-1 text-[8px] sm:text-[9px] tracking-widest uppercase text-muted-foreground font-semibold">
            <span className="h-1 w-1 rounded-full bg-blue-500" />
            <span className="text-primary/90 font-medium">Personal Study Vault</span>
            <span className="h-1 w-1 rounded-full bg-blue-500" />
          </div>
        )}
      </div>
    </div>
  );
}
