import React from "react";

export const AtelierLogoMark: React.FC<{ className?: string }> = ({ className = "h-5 w-4" }) => (
  <svg viewBox="0 0 18 22" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
    <rect x="1" y="2" width="4" height="18" rx="1.5" fill="#E63946" />
    <rect x="7" y="4" width="4" height="16" rx="1.5" fill="#2B59C3" />
    <rect x="13" y="1" width="4" height="19" rx="1.5" fill="#FFC93C" />
  </svg>
);

export const AnimatedThemeToggle: React.FC<{
  isDark: boolean;
  onToggle: () => void;
  className?: string;
}> = ({ isDark, onToggle, className = "" }) => {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? "Switch PDF viewer to light mode" : "Switch PDF viewer to dark mode"}
      title={isDark ? "Light paper theme" : "Dark charcoal theme"}
      className={`sketch-btn-sm btn-paper inline-flex h-8 w-8 items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="atelier-theme-svg"
        aria-hidden="true"
      >
        {/* Sun core */}
        <circle
          cx="12"
          cy="12"
          r="4.2"
          strokeDasharray="28"
          strokeDashoffset={isDark ? 28 : 0}
          className="atelier-sun-core"
          style={{ opacity: isDark ? 0 : 1 }}
        />
        {/* Sun rays */}
        <g
          className="atelier-sun-ray"
          style={{
            opacity: isDark ? 0 : 1,
            transform: isDark ? "rotate(-45deg) scale(0.7)" : "rotate(0deg) scale(1)",
          }}
        >
          <path d="M12 2.5v2" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M12 19.5v2" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M4.9 4.9l1.4 1.4" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M17.7 17.7l1.4 1.4" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M2.5 12h2" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M19.5 12h2" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M4.9 19.1l1.4-1.4" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
          <path d="M17.7 6.3l1.4-1.4" strokeDasharray="3" strokeDashoffset={isDark ? 3 : 0} />
        </g>
        {/* Moon crescent */}
        <path
          d="M20.2 14.5A8.2 8.2 0 1 1 9.5 3.8a6.4 6.4 0 0 0 10.7 10.7Z"
          strokeDasharray="56"
          strokeDashoffset={isDark ? 0 : 56}
          className="atelier-moon-path"
          style={{ opacity: isDark ? 1 : 0 }}
        />
      </svg>
    </button>
  );
};
