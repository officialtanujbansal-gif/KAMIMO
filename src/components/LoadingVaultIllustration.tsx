import React from "react";
import { motion } from "motion/react";
import { BookMarked, ShieldCheck, Target, TrendingUp } from "lucide-react";

export interface LoadingVaultIllustrationProps {
  className?: string;
  size?: number | string;
  showPillars?: boolean;
}

/**
 * Atheneum Loading Screen Vault Illustration (With Mobile Phone)
 * Faithful recreation of the official brand artwork featuring:
 * - The smartphone showcasing the personal study dashboard
 * - The 3D open vault book with glowing cyan interior, keyhole on front door
 * - Orbiting neon blue ribbon ring
 * - Floating productivity tags on the left
 * - Top-right 4-point sparkle star
 * - Full ATHENEUM brand wordmark with "Personal Study Vault" & "WITH Athen AI"
 * - 4 core value badges at the bottom: ORGANIZE, SECURE, FOCUS, ACHIEVE
 */
export function LoadingVaultIllustration({
  className = "",
  size = 360,
  showPillars = true,
}: LoadingVaultIllustrationProps) {
  return (
    <div className={`flex flex-col items-center justify-center select-none ${className}`}>
      {/* 3D Visual Centerpiece: Smartphone + Vault Book + Orbiting Ring */}
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 420 340"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ width: typeof size === "number" ? `${size}px` : size, maxWidth: "100%" }}
          className="overflow-visible"
          role="img"
          aria-label="Atheneum Study Vault with Mobile"
        >
          <defs>
            {/* Phone Screen Gradient */}
            <linearGradient id="load-phone-screen" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F1F5F9" />
            </linearGradient>

            {/* Glowing vault interior gradient */}
            <linearGradient id="load-vault-glow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="50%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E40AF" />
            </linearGradient>

            {/* Orbiting 3D Ribbon gradient */}
            <linearGradient id="load-orbital-ring" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="45%" stopColor="#2563EB" />
              <stop offset="85%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>

            {/* Dark Vault Outer Shell */}
            <linearGradient id="load-vault-shell" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="60%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#020617" />
            </linearGradient>

            {/* Vault Door Gradient */}
            <linearGradient id="load-vault-door" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="30%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>

            {/* Floating Card Gradient */}
            <linearGradient id="load-float-card" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F8FAFC" />
            </linearGradient>

            {/* Sparkle Star Gradient */}
            <linearGradient id="load-sparkle-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>

            {/* Soft Ambient Shadow Filter */}
            <filter id="load-ambient-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* ============================================================ */}
          {/* 1. BACKDROP: Sleek Upright Mobile Smartphone */}
          {/* ============================================================ */}
          <g transform="translate(130, 20)">
            {/* Phone Outer Chassis (Dark Slate Body with Rounded Corners) */}
            <rect
              x="0"
              y="0"
              width="155"
              height="240"
              rx="26"
              fill="#0F172A"
              stroke="#334155"
              strokeWidth="2.5"
              filter="drop-shadow(0 12px 24px rgba(15, 23, 42, 0.25))"
            />

            {/* Phone Screen Glass */}
            <rect x="5" y="5" width="145" height="230" rx="22" fill="url(#load-phone-screen)" />

            {/* Top Speaker / Dynamic Notch */}
            <rect x="56" y="8" width="43" height="4" rx="2" fill="#0F172A" />

            {/* Screen UI - Header (Hamburger, Atheneum Title, Search) */}
            <path
              d="M 16 24 L 25 24 M 16 28 L 25 28"
              stroke="#64748B"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <text
              x="77"
              y="26"
              textAnchor="middle"
              fill="#334155"
              fontSize="8.5"
              fontFamily="sans-serif"
              fontWeight="600"
            >
              Atheneum
            </text>
            <circle cx="132" cy="25" r="3" stroke="#64748B" strokeWidth="1.2" />
            <path d="M 134 27 L 137 30" stroke="#64748B" strokeWidth="1.2" strokeLinecap="round" />

            {/* Screen UI - Greeting */}
            <text
              x="16"
              y="46"
              fill="#94A3B8"
              fontSize="7.5"
              fontFamily="sans-serif"
              fontWeight="500"
            >
              Welcome back
            </text>
            <text
              x="16"
              y="58"
              fill="#0F172A"
              fontSize="10"
              fontFamily="sans-serif"
              fontWeight="700"
            >
              Let's study
            </text>
            <text
              x="16"
              y="70"
              fill="#2563EB"
              fontSize="10"
              fontFamily="sans-serif"
              fontWeight="700"
            >
              smarter <tspan fill="#0F172A">today.</tspan>
            </text>

            {/* Screen UI - Quick Access Card 1: Notes */}
            <g transform="translate(14, 82)">
              <rect width="62" height="44" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
              <rect x="6" y="6" width="12" height="12" rx="3" fill="#EFF6FF" />
              <path
                d="M 9 9 L 15 9 M 9 12 L 15 12 M 9 15 L 12 15"
                stroke="#2563EB"
                strokeWidth="1"
                strokeLinecap="round"
              />
              <text
                x="22"
                y="14"
                fill="#1E293B"
                fontSize="7"
                fontFamily="sans-serif"
                fontWeight="600"
              >
                Notes
              </text>
              <text x="22" y="22" fill="#94A3B8" fontSize="5.5" fontFamily="sans-serif">
                12 Notes
              </text>
            </g>

            {/* Screen UI - Quick Access Card 2: Flashcards */}
            <g transform="translate(80, 82)">
              <rect width="62" height="44" rx="6" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
              <rect x="6" y="6" width="12" height="12" rx="3" fill="#EFF6FF" />
              <rect
                x="8"
                y="8"
                width="8"
                height="8"
                rx="1.5"
                stroke="#2563EB"
                strokeWidth="1"
                fill="none"
              />
              <text
                x="22"
                y="14"
                fill="#1E293B"
                fontSize="7"
                fontFamily="sans-serif"
                fontWeight="600"
              >
                Flashcards
              </text>
              <text x="22" y="22" fill="#94A3B8" fontSize="5.5" fontFamily="sans-serif">
                80 Cards
              </text>
            </g>
          </g>

          {/* ============================================================ */}
          {/* 2. ORBITING RIBBON: Back Half */}
          {/* ============================================================ */}
          <path
            d="M 125 158 C 140 105, 275 80, 342 126 C 362 140, 355 162, 328 180"
            stroke="url(#load-orbital-ring)"
            strokeWidth="15"
            strokeLinecap="round"
            fill="none"
            opacity="0.8"
          />

          {/* ============================================================ */}
          {/* 3. FLOATING PRODUCTIVITY TAGS (Left Side) */}
          {/* ============================================================ */}
          <path
            d="M 110 75 C 88 95, 88 128, 110 142 C 86 160, 92 195, 116 205"
            stroke="#60A5FA"
            strokeWidth="2.5"
            strokeDasharray="4 5"
            fill="none"
            opacity="0.65"
          />

          {/* Floating Tag 1: Bookmark */}
          <g transform="translate(104, 52)">
            <rect
              width="32"
              height="32"
              rx="8"
              fill="url(#load-float-card)"
              stroke="#E2E8F0"
              strokeWidth="1.2"
              filter="drop-shadow(0 4px 6px rgba(0,0,0,0.06))"
            />
            <path
              d="M 11 9 L 21 9 L 21 23 L 16 19 L 11 23 Z"
              fill="#3B82F6"
              stroke="#2563EB"
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </g>

          {/* Floating Tag 2: List */}
          <g transform="translate(104, 108)">
            <rect
              width="32"
              height="32"
              rx="8"
              fill="url(#load-float-card)"
              stroke="#E2E8F0"
              strokeWidth="1.2"
              filter="drop-shadow(0 4px 6px rgba(0,0,0,0.06))"
            />
            <path
              d="M 10 12 L 22 12 M 10 16 L 22 16 M 10 20 L 17 20"
              stroke="#3B82F6"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>

          {/* Floating Tag 3: Checkbox */}
          <g transform="translate(104, 164)">
            <rect
              width="32"
              height="32"
              rx="8"
              fill="url(#load-float-card)"
              stroke="#E2E8F0"
              strokeWidth="1.2"
              filter="drop-shadow(0 4px 6px rgba(0,0,0,0.06))"
            />
            <rect x="9" y="9" width="14" height="14" rx="3.5" fill="#3B82F6" />
            <path
              d="M 12.5 16 L 14.8 18.3 L 19.5 13"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* ============================================================ */}
          {/* 4. FOREGROUND: 3D Open Vault Book Body */}
          {/* ============================================================ */}
          {/* Back Monolith Shell */}
          <path
            d="M 172 74 C 172 58, 185 48, 202 48 L 246 48 C 260 48, 274 58, 274 74 L 274 214 C 274 230, 260 240, 246 240 L 202 240 C 185 240, 172 230, 172 214 Z"
            fill="url(#load-vault-shell)"
            stroke="#334155"
            strokeWidth="1.5"
          />

          {/* Glowing Inner Portal Chamber */}
          <path
            d="M 184 62 C 184 54, 192 50, 202 50 L 238 50 C 248 50, 256 54, 256 62 L 256 226 C 256 234, 248 238, 238 238 L 202 238 C 192 238, 184 234, 184 226 Z"
            fill="url(#load-vault-glow)"
          />

          {/* Inner Light Rim */}
          <path
            d="M 190 66 L 190 222"
            stroke="#E0F2FE"
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.9"
          />

          {/* Vault Book Spine Shadow */}
          <path
            d="M 172 70 L 172 218 C 172 228, 178 236, 188 238 L 188 54 C 178 56, 172 62, 172 70 Z"
            fill="#020617"
            opacity="0.7"
          />

          {/* ============================================================ */}
          {/* 5. 3D OPEN VAULT DOOR with WHITE KEYHOLE */}
          {/* ============================================================ */}
          <g transform="translate(208, 74)">
            {/* Perspective Extruded Door Slab */}
            <path
              d="M 0 0 C 6 -3, 20 -4, 28 3 L 48 124 C 51 132, 40 138, 31 135 L 3 121 C -3 118, -3 110, 0 102 Z"
              fill="#0F172A"
              stroke="#475569"
              strokeWidth="1"
            />
            <path
              d="M 3 3 C 8 0, 20 0, 26 6 L 45 121 C 48 128, 40 132, 31 129 L 6 115 C 2 112, 2 104, 3 3 Z"
              fill="url(#load-vault-door)"
            />

            {/* Glowing Door Edge */}
            <path
              d="M 3 3 L 6 115"
              stroke="#38BDF8"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.9"
            />

            {/* Keyhole Cutout */}
            <g transform="translate(20, 54)">
              <circle cx="5.5" cy="5.5" r="5" fill="#FFFFFF" />
              <path d="M 3 9 L 8 9 L 9 17 L 2 17 Z" fill="#FFFFFF" />
            </g>
          </g>

          {/* ============================================================ */}
          {/* 6. ORBITING RIBBON: Front Half (Sweeping around base) */}
          {/* ============================================================ */}
          <path
            d="M 112 176 C 124 224, 235 254, 310 210 C 342 190, 356 166, 335 152 C 322 144, 302 156, 280 170"
            stroke="url(#load-orbital-ring)"
            strokeWidth="16"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 122 182 C 134 224, 235 248, 304 206"
            stroke="#E0F2FE"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.85"
          />

          {/* ============================================================ */}
          {/* 7. TOP RIGHT 4-POINT SPARKLE STAR */}
          {/* ============================================================ */}
          <g transform="translate(300, 36)">
            <path
              d="M 16 0 C 16 8.8, 23.2 16, 32 16 C 23.2 16, 16 23.2, 16 32 C 16 23.2, 8.8 16, 0 16 C 8.8 16, 16 8.8, 16 0 Z"
              fill="url(#load-sparkle-grad)"
            />
          </g>
        </svg>
      </div>

      {/* Brand Lockup: ATHENEUM + Subtitle + WITH Athen AI */}
      <div className="flex flex-col items-center text-center mt-3">
        {/* Wordmark ATHENEUM with stylized Greek Delta A and Xi E */}
        <div className="flex items-center justify-center gap-1.5 font-bold text-2xl sm:text-3xl tracking-[0.25em] uppercase text-foreground">
          {/* Stylized Delta A */}
          <span className="relative inline-flex items-center justify-center">
            <svg width="22" height="25" viewBox="0 0 24 24" fill="none" className="inline-block">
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
        <div className="flex items-center gap-2 mt-1.5 text-[10px] sm:text-xs tracking-[0.28em] uppercase text-muted-foreground font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
          <span className="h-px w-8 bg-blue-500/60" />
          <span className="text-foreground/85">Personal Study Vault</span>
          <span className="h-px w-8 bg-blue-500/60" />
          <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
        </div>

        {/* WITH Athen AI Pill */}
        <div className="flex items-center gap-2 mt-2.5">
          <span className="text-[10px] tracking-widest uppercase font-bold text-muted-foreground">
            WITH
          </span>
          <div className="flex items-center gap-1.5 rounded-md bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 px-3 py-0.5 text-xs font-semibold text-white shadow-xs border border-blue-500/40">
            <span>Athen AI</span>
          </div>
        </div>
      </div>

      {/* 4 Bottom Core Pillars: ORGANIZE, SECURE, FOCUS, ACHIEVE */}
      {showPillars && (
        <div className="grid grid-cols-4 gap-3 sm:gap-6 mt-6 sm:mt-8 w-full max-w-md px-2">
          {/* Pillar 1: ORGANIZE */}
          <div className="flex flex-col items-center text-center group">
            <div className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border border-border/80 bg-card p-2.5 shadow-xs transition-transform group-hover:scale-105">
              <div className="absolute inset-0 rounded-2xl bg-blue-500/10 pointer-events-none" />
              <BookMarked className="h-5 w-5 sm:h-6 sm:w-6 text-blue-600 dark:text-blue-400" />
            </div>
            <span className="mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-muted-foreground">
              ORGANIZE
            </span>
          </div>

          {/* Pillar 2: SECURE */}
          <div className="flex flex-col items-center text-center group">
            <div className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border border-border/80 bg-card p-2.5 shadow-xs transition-transform group-hover:scale-105">
              <div className="absolute inset-0 rounded-2xl bg-indigo-500/10 pointer-events-none" />
              <ShieldCheck className="h-5 w-5 sm:h-6 sm:w-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <span className="mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-muted-foreground">
              SECURE
            </span>
          </div>

          {/* Pillar 3: FOCUS */}
          <div className="flex flex-col items-center text-center group">
            <div className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border border-border/80 bg-card p-2.5 shadow-xs transition-transform group-hover:scale-105">
              <div className="absolute inset-0 rounded-2xl bg-cyan-500/10 pointer-events-none" />
              <Target className="h-5 w-5 sm:h-6 sm:w-6 text-cyan-600 dark:text-cyan-400" />
            </div>
            <span className="mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-muted-foreground">
              FOCUS
            </span>
          </div>

          {/* Pillar 4: ACHIEVE */}
          <div className="flex flex-col items-center text-center group">
            <div className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl border border-border/80 bg-card p-2.5 shadow-xs transition-transform group-hover:scale-105">
              <div className="absolute inset-0 rounded-2xl bg-purple-500/10 pointer-events-none" />
              <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-purple-600 dark:text-purple-400" />
            </div>
            <span className="mt-1.5 text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-muted-foreground">
              ACHIEVE
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
