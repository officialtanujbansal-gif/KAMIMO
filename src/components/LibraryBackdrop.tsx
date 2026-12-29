const LIBRARY_BG_SRC = "/assets/aistudio/Gemini_Generated_Image__1__c564757e.webp";

const WINDOW_RAIN = [
  { x: 1712, len: 52, dur: 1.7, delay: -0.2, sw: 2.2, op: 0.62 },
  { x: 1744, len: 38, dur: 1.48, delay: -1.1, sw: 1.8, op: 0.48 },
  { x: 1778, len: 64, dur: 2.02, delay: -0.6, sw: 2.4, op: 0.64 },
  { x: 1814, len: 44, dur: 1.62, delay: -1.4, sw: 2.0, op: 0.54 },
  { x: 1850, len: 56, dur: 1.84, delay: -0.9, sw: 2.2, op: 0.6 },
  { x: 1886, len: 36, dur: 1.42, delay: -0.35, sw: 1.7, op: 0.46 },
  { x: 1922, len: 60, dur: 1.94, delay: -1.25, sw: 2.3, op: 0.62 },
  { x: 1954, len: 42, dur: 1.68, delay: -0.75, sw: 1.9, op: 0.5 },
  { x: 2002, len: 54, dur: 1.78, delay: -1.6, sw: 2.2, op: 0.6 },
  { x: 2038, len: 40, dur: 1.52, delay: -0.15, sw: 1.8, op: 0.5 },
  { x: 2074, len: 62, dur: 2.1, delay: -1.85, sw: 2.4, op: 0.64 },
  { x: 2110, len: 38, dur: 1.58, delay: -0.45, sw: 1.8, op: 0.48 },
  { x: 2146, len: 52, dur: 1.88, delay: -1.3, sw: 2.1, op: 0.58 },
  { x: 2182, len: 60, dur: 1.96, delay: -0.5, sw: 2.3, op: 0.62 },
  { x: 2218, len: 42, dur: 1.55, delay: -1.95, sw: 1.9, op: 0.52 },
  { x: 2248, len: 54, dur: 2.08, delay: -0.8, sw: 2.2, op: 0.56 },
  { x: 1762, len: 36, dur: 1.46, delay: -1.5, sw: 1.6, op: 0.42 },
  { x: 1834, len: 66, dur: 2.16, delay: -0.25, sw: 2.2, op: 0.58 },
  { x: 1906, len: 40, dur: 1.5, delay: -1.7, sw: 1.8, op: 0.46 },
  { x: 2022, len: 62, dur: 2.05, delay: -0.4, sw: 2.3, op: 0.56 },
  { x: 2094, len: 44, dur: 1.64, delay: -1.2, sw: 1.9, op: 0.5 },
  { x: 2166, len: 56, dur: 1.9, delay: -0.95, sw: 2.1, op: 0.58 },
];

const CITY_GLINTS = [
  { cx: 1756, cy: 506, r: 4.2, fill: "#bae6fd", delay: "0s" },
  { cx: 1882, cy: 618, r: 4.0, fill: "#fde68a", delay: "1.4s" },
  { cx: 1742, cy: 760, r: 4.4, fill: "#e0f2fe", delay: "2.2s" },
  { cx: 2076, cy: 482, r: 4.2, fill: "#f9a8d4", delay: "0.7s" },
  { cx: 2194, cy: 644, r: 4.5, fill: "#fde68a", delay: "1.9s" },
  { cx: 2140, cy: 842, r: 4.0, fill: "#fed7aa", delay: "2.7s" },
  { cx: 2046, cy: 880, r: 3.8, fill: "#c4b5fd", delay: "1.1s" },
];

const LAMP_DUST = [
  { cx: 942, cy: 716, r: 3.0, delay: "0s", dur: "6.4s" },
  { cx: 1024, cy: 758, r: 2.4, delay: "-1.8s", dur: "7.2s" },
  { cx: 988, cy: 814, r: 2.8, delay: "-3.1s", dur: "6.8s" },
  { cx: 1068, cy: 702, r: 2.2, delay: "-0.7s", dur: "5.9s" },
  { cx: 1624, cy: 540, r: 2.6, delay: "-2.5s", dur: "7.6s" },
  { cx: 1694, cy: 620, r: 2.4, delay: "-4.1s", dur: "6.2s" },
];

export function LibraryBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 top-14 z-0 overflow-hidden bg-[#120d17]"
    >
      {/* Full-bleed illustrated rainy-window library room */}
      <img
        src={LIBRARY_BG_SRC}
        alt=""
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-cover object-center select-none"
      />

      {/* Live ambient rain, warm desk-lamp breathing glow, city glints & dust motes */}
      <svg
        viewBox="0 0 2688 1512"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          {/* Tall window glass panes (split cleanly around the center mullion) */}
          <clipPath id="libBgWindowClip">
            <rect x="1690" y="130" width="272" height="860" rx="4" />
            <rect x="1986" y="130" width="276" height="860" rx="4" />
          </clipPath>

          <radialGradient id="libBgLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.42" />
            <stop offset="40%" stopColor="#fb923c" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="libBgWindowAura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#818cf8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Window falling rain */}
        <g clipPath="url(#libBgWindowClip)">
          {WINDOW_RAIN.map((drop, i) => (
            <line
              key={`lib-rain-${i}`}
              x1={drop.x}
              y1={120}
              x2={drop.x - 10}
              y2={120 + drop.len}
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

        {/* Twinkling city skyline lights */}
        {CITY_GLINTS.map((g, i) => (
          <circle
            key={`lib-glint-${i}`}
            cx={g.cx}
            cy={g.cy}
            r={g.r}
            fill={g.fill}
            className="studyroom-city-twinkle"
            style={{ animationDelay: g.delay }}
          />
        ))}

        {/* Warm desk-lamp light breathing glow */}
        <ellipse
          cx="988"
          cy="742"
          rx="250"
          ry="210"
          fill="url(#libBgLampGlow)"
          className="studyroom-lamp-glow"
        />

        {/* Cool moonlight window aura */}
        <ellipse cx="1974" cy="560" rx="340" ry="420" fill="url(#libBgWindowAura)" />

        {/* Drifting warm dust motes */}
        {LAMP_DUST.map((m, i) => (
          <circle
            key={`lib-dust-${i}`}
            cx={m.cx}
            cy={m.cy}
            r={m.r}
            fill="#fde68a"
            className="studyroom-dust"
            style={{ animationDelay: m.delay, animationDuration: m.dur }}
          />
        ))}
      </svg>

      {/* Balanced dark atmospheric scrim keeping interactive shelves, toolbar & copy legible */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(12,9,18,0.58)_0%,rgba(12,9,18,0.34)_48%,rgba(10,7,16,0.78)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_65%_at_18%_25%,rgba(12,9,18,0.35),transparent_72%)]" />

      {/* Subtle corner floor feather softening the bottom-right edge */}
      <div className="absolute right-0 bottom-0 h-40 w-48 bg-[radial-gradient(ellipse_at_bottom_right,rgba(12,9,18,0.92)_0%,transparent_72%)]" />
    </div>
  );
}
