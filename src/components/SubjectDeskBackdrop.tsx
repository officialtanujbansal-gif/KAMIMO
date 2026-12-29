const DESK_BG_SRC = "/assets/aistudio/Gemini_Generated_Image__9__787574bf.webp";

export function SubjectDeskBackdrop({ intensity = "shelf" }: { intensity?: "shelf" | "reader" }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 top-14 z-0 overflow-hidden bg-[#130f1e]"
    >
      {/* Full-bleed illustrated rainy-night study desk */}
      <img
        src={DESK_BG_SRC}
        alt=""
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-cover object-center select-none"
      />

      {/* Ambient animated overlays aligned to the 2688x1512 desk scene */}
      <svg
        viewBox="0 0 2688 1512"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <radialGradient id="deskLampWarmGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.28" />
            <stop offset="48%" stopColor="#fbbf24" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="deskCyanWash" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="deskMagentaWash" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
          </radialGradient>

          <linearGradient id="deskSteamGrad" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.52" />
            <stop offset="60%" stopColor="#e2e8f0" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Warm articulated desk lamp glow */}
        <ellipse
          cx="1175"
          cy="435"
          rx="260"
          ry="190"
          fill="url(#deskLampWarmGlow)"
          className="studyroom-screen-glow"
        />

        {/* Ambient bounce glow from left laptop and right playlist monitor */}
        <ellipse
          cx="440"
          cy="760"
          rx="310"
          ry="240"
          fill="url(#deskCyanWash)"
          className="studyroom-screen-glow"
        />
        <ellipse
          cx="2060"
          cy="740"
          rx="420"
          ry="270"
          fill="url(#deskMagentaWash)"
          className="studyroom-screen-glow"
        />

        {/* Rising coffee cup steam curls aligned to desk mug rim (x=1916, y=1005) */}
        <g className="opacity-85">
          <path
            d="M1900 1004 C1890 968 1920 934 1908 894"
            fill="none"
            stroke="url(#deskSteamGrad)"
            strokeWidth="4.8"
            strokeLinecap="round"
            className="desk-steam-wisp"
          />
          <path
            d="M1920 1002 C1932 966 1906 930 1922 888"
            fill="none"
            stroke="url(#deskSteamGrad)"
            strokeWidth="4"
            strokeLinecap="round"
            className="desk-steam-wisp desk-steam-wisp-delay"
          />
          <path
            d="M1938 1005 C1948 972 1930 942 1942 910"
            fill="none"
            stroke="url(#deskSteamGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            className="desk-steam-wisp desk-steam-wisp-delay-2"
          />
        </g>
      </svg>

      {/* Atmospheric contrast scrim keeping the desk objects visible while ensuring sharp UI readability */}
      <div
        className={
          intensity === "reader"
            ? "absolute inset-0 bg-[linear-gradient(180deg,rgba(14,10,22,0.72)_0%,rgba(14,10,22,0.58)_50%,rgba(11,8,18,0.82)_100%)]"
            : "absolute inset-0 bg-[linear-gradient(180deg,rgba(14,10,22,0.48)_0%,rgba(14,10,22,0.22)_46%,rgba(10,7,17,0.68)_100%)]"
        }
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_46%,rgba(10,8,18,0.22),transparent_78%)]" />
      {/* Soft bottom-right corner vignette over watermark */}
      <div className="absolute right-0 bottom-0 h-36 w-44 bg-[radial-gradient(ellipse_at_bottom_right,rgba(12,9,18,0.94)_0%,transparent_72%)]" />
    </div>
  );
}
