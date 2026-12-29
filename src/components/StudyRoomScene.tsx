import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

interface StudyRoomSceneProps {
  /** Called when the user clicks the glowing "Enter Vault →" button beneath the chair */
  onEnterVault: () => void;
  /** Optional overlays positioned inside the 16:9 room stage (e.g., clock, wall poster) */
  stageOverlay?: ReactNode;
  /** Label for the center button */
  ctaLabel?: string;
}

const ROOM_IMAGE_SRC = "/assets/aistudio/Gemini_Generated_Image__6__e929b9e1.webp";

const LEFT_RAIN = [
  { x: 676, len: 46, dur: 1.72, delay: -0.2, sw: 2.2, op: 0.72 },
  { x: 700, len: 34, dur: 1.48, delay: -1.1, sw: 1.8, op: 0.56 },
  { x: 724, len: 56, dur: 2.02, delay: -0.6, sw: 2.4, op: 0.74 },
  { x: 750, len: 38, dur: 1.62, delay: -1.4, sw: 1.9, op: 0.62 },
  { x: 778, len: 48, dur: 1.84, delay: -0.9, sw: 2.1, op: 0.68 },
  { x: 806, len: 32, dur: 1.42, delay: -0.35, sw: 1.7, op: 0.52 },
  { x: 834, len: 54, dur: 1.94, delay: -1.25, sw: 2.3, op: 0.72 },
  { x: 862, len: 40, dur: 1.68, delay: -0.75, sw: 1.9, op: 0.6 },
  { x: 890, len: 46, dur: 1.78, delay: -1.6, sw: 2.1, op: 0.68 },
  { x: 918, len: 36, dur: 1.52, delay: -0.15, sw: 1.8, op: 0.58 },
  { x: 946, len: 52, dur: 2.1, delay: -1.85, sw: 2.3, op: 0.7 },
  { x: 974, len: 34, dur: 1.58, delay: -0.45, sw: 1.8, op: 0.55 },
  { x: 1002, len: 44, dur: 1.88, delay: -1.3, sw: 2.0, op: 0.66 },
  { x: 690, len: 28, dur: 1.38, delay: -1.7, sw: 1.6, op: 0.48 },
  { x: 742, len: 60, dur: 2.18, delay: -0.5, sw: 2.3, op: 0.66 },
  { x: 794, len: 36, dur: 1.55, delay: -1.95, sw: 1.9, op: 0.58 },
  { x: 848, len: 54, dur: 2.08, delay: -0.8, sw: 2.2, op: 0.64 },
  { x: 904, len: 30, dur: 1.46, delay: -1.5, sw: 1.6, op: 0.5 },
  { x: 960, len: 50, dur: 1.98, delay: -0.25, sw: 2.1, op: 0.65 },
];

const RIGHT_RAIN = [
  { x: 1674, len: 44, dur: 1.78, delay: -0.5, sw: 2.1, op: 0.66 },
  { x: 1700, len: 54, dur: 2.0, delay: -1.2, sw: 2.3, op: 0.72 },
  { x: 1726, len: 34, dur: 1.5, delay: -0.1, sw: 1.8, op: 0.54 },
  { x: 1754, len: 52, dur: 2.1, delay: -0.85, sw: 2.3, op: 0.7 },
  { x: 1782, len: 38, dur: 1.64, delay: -1.45, sw: 1.9, op: 0.6 },
  { x: 1810, len: 48, dur: 1.88, delay: -0.3, sw: 2.1, op: 0.68 },
  { x: 1838, len: 32, dur: 1.56, delay: -1.1, sw: 1.8, op: 0.55 },
  { x: 1866, len: 58, dur: 2.04, delay: -0.7, sw: 2.4, op: 0.74 },
  { x: 1894, len: 40, dur: 1.68, delay: -1.7, sw: 1.9, op: 0.6 },
  { x: 1922, len: 48, dur: 1.92, delay: -0.4, sw: 2.1, op: 0.68 },
  { x: 1950, len: 34, dur: 1.52, delay: -1.6, sw: 1.8, op: 0.56 },
  { x: 1978, len: 52, dur: 2.16, delay: -0.95, sw: 2.3, op: 0.7 },
  { x: 1688, len: 30, dur: 1.44, delay: -1.9, sw: 1.6, op: 0.5 },
  { x: 1740, len: 56, dur: 2.12, delay: -0.55, sw: 2.3, op: 0.66 },
  { x: 1796, len: 36, dur: 1.54, delay: -1.75, sw: 1.9, op: 0.58 },
  { x: 1852, len: 50, dur: 1.96, delay: -0.2, sw: 2.1, op: 0.66 },
  { x: 1908, len: 34, dur: 1.48, delay: -1.05, sw: 1.7, op: 0.52 },
  { x: 1964, len: 46, dur: 1.84, delay: -0.65, sw: 2.0, op: 0.64 },
];

const GLINT_LIGHTS = [
  { cx: 742, cy: 468, r: 3.4, fill: "#bae6fd", delay: "0s" },
  { cx: 922, cy: 520, r: 3.8, fill: "#fde68a", delay: "1.3s" },
  { cx: 704, cy: 716, r: 3.2, fill: "#e0f2fe", delay: "2.1s" },
  { cx: 1742, cy: 454, r: 4.0, fill: "#fde68a", delay: "0.6s" },
  { cx: 1918, cy: 520, r: 3.6, fill: "#fce7f3", delay: "1.8s" },
  { cx: 1824, cy: 794, r: 3.8, fill: "#fed7aa", delay: "2.6s" },
  { cx: 1942, cy: 874, r: 3.5, fill: "#fef08a", delay: "0.9s" },
];

const DUST_MOTES = [
  { cx: 236, cy: 392, r: 3.0, delay: "0s", dur: "6.4s" },
  { cx: 306, cy: 448, r: 2.4, delay: "-1.8s", dur: "7.2s" },
  { cx: 188, cy: 472, r: 2.7, delay: "-3.1s", dur: "6.8s" },
  { cx: 1120, cy: 676, r: 2.6, delay: "-0.7s", dur: "5.9s" },
  { cx: 1218, cy: 708, r: 2.2, delay: "-2.5s", dur: "7.6s" },
  { cx: 1094, cy: 748, r: 2.5, delay: "-4.1s", dur: "6.2s" },
  { cx: 1312, cy: 660, r: 2.3, delay: "-1.4s", dur: "8.1s" },
  { cx: 1524, cy: 682, r: 2.6, delay: "-3.6s", dur: "6.9s" },
];

export function StudyRoomScene({
  onEnterVault,
  stageOverlay,
  ctaLabel = "Enter Vault",
}: StudyRoomSceneProps) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0c0814] select-none">
      {/* Blurred ambient room fill so ultrawide and tall screens stay edge-to-edge */}
      <img
        src={ROOM_IMAGE_SRC}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover blur-2xl opacity-55 select-none"
      />

      {/* Styled CSS gradient fallback beneath the image */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_65%_at_50%_40%,rgba(147,51,234,0.28),transparent_70%),radial-gradient(ellipse_40%_50%_at_12%_30%,rgba(251,146,60,0.24),transparent_68%),linear-gradient(180deg,#25192e_0%,#191022_62%,#0c0814_100%)]"
      />

      {/* Centered aspect-locked 16:9 study room artwork + live animated SVG overlay */}
      <div className="relative flex h-full w-full items-center justify-center">
        <div
          data-exam-stage-bounds="true"
          className="relative aspect-[2688/1512] w-full max-w-[1920px] max-h-full overflow-hidden shadow-[0_32px_96px_-22px_rgba(0,0,0,0.92)]"
        >
          <h1 className="sr-only">Kamimo — Your Personal Study Vault</h1>

          <img
            src={ROOM_IMAGE_SRC}
            alt="Kamimo late-night study room with rainy twilight city windows, wall clock, wall sconce, Kamimo sign above bookshelves, desk lamp, dual study monitors, corkboard, dresser with sewing machine, bed with backpack, and red rain boots"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-cover select-none block"
          />

          {/* Live animated rain, breathing sconce/lamp glows, twinkling city glints & floating dust motes */}
          <svg
            viewBox="0 0 2688 1512"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full z-10"
          >
            <defs>
              {/* Left window unobstructed glass clip paths (stops cleanly behind laptop/tablet/desk lamp) */}
              <clipPath id="srImgLeftGlassClip">
                <rect x="660" y="336" width="362" height="248" rx="2" />
                <path d="M660 616 L1022 616 L1022 718 L948 718 L948 742 L760 742 L760 956 L660 956 Z" />
              </clipPath>

              {/* Right window unobstructed glass clip paths (stops cleanly behind right monitor bezel) */}
              <clipPath id="srImgRightGlassClip">
                <rect x="1658" y="382" width="348" height="210" rx="2" />
                <path d="M1658 626 L2006 626 L2006 960 L1742 960 L1742 720 L1658 720 Z" />
              </clipPath>

              <radialGradient id="srImgSconceGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde68a" stopOpacity="0.46" />
                <stop offset="40%" stopColor="#fb923c" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="srImgLampGlow" cx="50%" cy="40%" r="55%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0.38" />
                <stop offset="50%" stopColor="#c084fc" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="srImgScreenGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="srImgBtnFloorGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#c026d3" stopOpacity="0.34" />
                <stop offset="65%" stopColor="#7c3aed" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0" />
              </radialGradient>

              <radialGradient id="srImgCornerMask" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#26192c" stopOpacity="0.96" />
                <stop offset="65%" stopColor="#26192c" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#26192c" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Left window falling rain */}
            <g clipPath="url(#srImgLeftGlassClip)">
              {LEFT_RAIN.map((drop, i) => (
                <line
                  key={`lr-${i}`}
                  x1={drop.x}
                  y1={330}
                  x2={drop.x - 6}
                  y2={330 + drop.len}
                  stroke="#e0f2fe"
                  strokeWidth={drop.sw}
                  strokeLinecap="round"
                  opacity={drop.op}
                  className="studyroom-rain-streak"
                  style={{
                    animationDuration: `${drop.dur}s`,
                    animationDelay: `${drop.delay}s`,
                  }}
                />
              ))}
            </g>

            {/* Right window falling rain */}
            <g clipPath="url(#srImgRightGlassClip)">
              {RIGHT_RAIN.map((drop, i) => (
                <line
                  key={`rr-${i}`}
                  x1={drop.x}
                  y1={376}
                  x2={drop.x - 6}
                  y2={376 + drop.len}
                  stroke="#fce7f3"
                  strokeWidth={drop.sw}
                  strokeLinecap="round"
                  opacity={drop.op}
                  className="studyroom-rain-streak"
                  style={{
                    animationDuration: `${drop.dur}s`,
                    animationDelay: `${drop.delay}s`,
                  }}
                />
              ))}
            </g>

            {/* Subtle twinkling skyline window glints */}
            {GLINT_LIGHTS.map((g, idx) => (
              <circle
                key={`gl-${idx}`}
                cx={g.cx}
                cy={g.cy}
                r={g.r}
                fill={g.fill}
                className="studyroom-city-twinkle"
                style={{ animationDelay: g.delay }}
              />
            ))}

            {/* Soft breathing sconce light pool */}
            <ellipse
              cx="212"
              cy="332"
              rx="255"
              ry="255"
              fill="url(#srImgSconceGlow)"
              className="studyroom-lamp-glow"
            />

            {/* Soft breathing desk lamp cone glow */}
            <ellipse
              cx="1186"
              cy="638"
              rx="182"
              ry="152"
              fill="url(#srImgLampGlow)"
              className="studyroom-lamp-glow"
            />

            {/* Subtle monitor screen ambient shimmer */}
            <ellipse
              cx="1330"
              cy="810"
              rx="455"
              ry="140"
              fill="url(#srImgScreenGlow)"
              className="studyroom-screen-glow"
            />

            {/* Soft floor aura behind the interactive Enter Vault button */}
            <ellipse cx="1344" cy="1172" rx="300" ry="96" fill="url(#srImgBtnFloorGlow)" />

            {/* Soft corner shadow blending the tiny bottom-right watermark into the bedspread */}
            <ellipse cx="2574" cy="1406" rx="115" ry="96" fill="url(#srImgCornerMask)" />

            {/* Drifting warm dust motes */}
            {DUST_MOTES.map((m, i) => (
              <circle
                key={`dm-${i}`}
                cx={m.cx}
                cy={m.cy}
                r={m.r}
                fill="#fde68a"
                className="studyroom-dust"
                style={{ animationDelay: m.delay, animationDuration: m.dur }}
              />
            ))}
          </svg>

          {/* Real glowing interactive "Enter Vault →" button centered below the chair seat */}
          <div className="pointer-events-none absolute inset-x-0 top-[74.5%] z-20 flex justify-center">
            <button
              type="button"
              onClick={onEnterVault}
              className="studyroom-enter-btn pointer-events-auto inline-flex h-8 sm:h-10 md:h-11 items-center gap-1.5 sm:gap-2 rounded-full px-4 sm:px-6 text-[11px] sm:text-xs md:text-sm font-bold tracking-wide cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f472b6]"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </button>
          </div>

          {/* Optional room overlays (e.g., analog-digital clock & wall-taped Exam Target poster on /home) */}
          {stageOverlay}
        </div>
      </div>
    </div>
  );
}
