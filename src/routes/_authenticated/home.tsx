import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ExamCountdownCard } from "@/components/ExamCountdownCard";
import { StudyRoomScene } from "@/components/StudyRoomScene";
import { DeskMonitorBrowser, type MonitorTabId } from "@/components/DeskMonitorBrowser";
import { useGlobalMusic } from "@/lib/musicContext";
import { subjectProgress, useAllMaterials, useSubjects } from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import {
  Coffee,
  Disc3,
  FolderArchive,
  Headphones,
  Maximize2,
  Moon,
  Pause,
  Play,
  Search,
  SkipForward,
  Sun,
  Sunset,
  Youtube,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/home")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Study Room — Kamimo" },
      {
        name: "description",
        content:
          "Your personal late-night study room in Kamimo with an illustrated study clock, exam target poster, and direct access to your physical wooden library.",
      },
      { property: "og:title", content: "Study Room — Kamimo" },
      {
        property: "og:description",
        content: "Kamimo study room lobby with live analog clock and pinned exam target poster.",
      },
    ],
  }),
  component: StudyRoomHome,
});

function formatClockParts(now: Date) {
  const h24 = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const hours = String(h24).padStart(2, "0");
  const minutes = String(m).padStart(2, "0");
  const seconds = String(s).padStart(2, "0");
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const hourAngle = ((h24 % 12) + m / 60) * 30;
  const minuteAngle = (m + s / 60) * 6;
  const secondAngle = s * 6;
  const secondsProgress = s / 60;
  return {
    hours,
    minutes,
    seconds,
    dateLabel,
    hourAngle,
    minuteAngle,
    secondAngle,
    secondsProgress,
  };
}

const DIAL_CIRCUMFERENCE = 2 * Math.PI * 24;

function I1StudyClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = now
    ? formatClockParts(now)
    : {
        hours: "--",
        minutes: "--",
        seconds: "--",
        dateLabel: "Loading…",
        hourAngle: 0,
        minuteAngle: 0,
        secondAngle: 0,
        secondsProgress: 0,
      };

  const dashOffset = DIAL_CIRCUMFERENCE * (1 - parts.secondsProgress);

  return (
    <div
      className="pointer-events-auto relative inline-flex max-w-full items-center gap-2 sm:gap-3 overflow-hidden rounded-2xl border-2 border-[#14101c] bg-[linear-gradient(135deg,rgba(14,20,38,0.92)_0%,rgba(22,18,40,0.92)_100%)] px-2.5 py-2 sm:px-3.5 sm:py-2.5 backdrop-blur-md shadow-[4px_4px_0_#14101c,0_0_28px_-6px_rgba(34,211,238,0.62)]"
      aria-label={`Current local time ${parts.hours}:${parts.minutes}:${parts.seconds}`}
    >
      {/* Subtle chromatic top pinstripe */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,#22d3ee_0%,#818cf8_52%,#ec4899_100%)]"
      />

      {/* Illustrated Analog + Neon Seconds Ring Dial */}
      <div className="relative h-11 w-11 sm:h-14 sm:w-14 shrink-0">
        <svg
          viewBox="0 0 60 60"
          className="h-full w-full drop-shadow-[0_0_10px_rgba(34,211,238,0.4)]"
        >
          <defs>
            <linearGradient id="i1ClockRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22d3ee" />
              <stop offset="55%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#f472b6" />
            </linearGradient>
            <radialGradient id="i1ClockFace" cx="50%" cy="40%" r="60%">
              <stop offset="0%" stopColor="#222d4d" />
              <stop offset="100%" stopColor="#0b1020" />
            </radialGradient>
          </defs>

          {/* Outer brass/ink bezel */}
          <circle cx="30" cy="30" r="28" fill="#14101c" />
          <circle
            cx="30"
            cy="30"
            r="26"
            fill="url(#i1ClockFace)"
            stroke="rgba(148,163,184,0.28)"
            strokeWidth="1"
          />

          {/* Sweeping neon seconds progress ring */}
          <circle
            cx="30"
            cy="30"
            r="24"
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="2.4"
          />
          <circle
            cx="30"
            cy="30"
            r="24"
            fill="none"
            stroke="url(#i1ClockRingGrad)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeDasharray={DIAL_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 30 30)"
            style={{ transition: "stroke-dashoffset 320ms linear" }}
          />

          {/* 12 crisp dial hour ticks */}
          {Array.from({ length: 12 }).map((_, i) => {
            const angle = i * 30;
            const isQuarter = i % 3 === 0;
            return (
              <line
                key={i}
                x1="30"
                y1={isQuarter ? 9.5 : 11}
                x2="30"
                y2="13.5"
                stroke={isQuarter ? "#fbbf24" : "rgba(226,232,240,0.48)"}
                strokeWidth={isQuarter ? 1.9 : 1}
                strokeLinecap="round"
                transform={`rotate(${angle} 30 30)`}
              />
            );
          })}

          {/* Hour hand */}
          <line
            x1="30"
            y1="30"
            x2="30"
            y2="18.5"
            stroke="#f8fafc"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${parts.hourAngle} 30 30)`}
          />
          {/* Minute hand */}
          <line
            x1="30"
            y1="30"
            x2="30"
            y2="13.5"
            stroke="#67e8f9"
            strokeWidth="1.9"
            strokeLinecap="round"
            transform={`rotate(${parts.minuteAngle} 30 30)`}
          />
          {/* Second hand */}
          <line
            x1="30"
            y1="33"
            x2="30"
            y2="11.5"
            stroke="#f472b6"
            strokeWidth="1.2"
            strokeLinecap="round"
            transform={`rotate(${parts.secondAngle} 30 30)`}
          />
          {/* Center brass pin */}
          <circle cx="30" cy="30" r="2.6" fill="#fbbf24" stroke="#14101c" strokeWidth="1" />
        </svg>
      </div>

      {/* Crisp Digital Readout + Date */}
      <div className="leading-none pr-1">
        <div className="flex items-baseline gap-1 font-mono tabular-nums">
          <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_0_10px_rgba(34,211,238,0.35)]">
            {parts.hours}:{parts.minutes}
          </span>
          <span className="text-xs font-bold text-[#f472b6]">:{parts.seconds}</span>
        </div>
        <span className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-200">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22d3ee]" aria-hidden="true" />
          <span>{parts.dateLabel}</span>
        </span>
      </div>
    </div>
  );
}

function StudyRoomHome() {
  const navigate = useNavigate();
  const subjects = useSubjects("recent");
  const materials = useAllMaterials();
  const { displayName } = useUserProfile();
  const {
    openMusic,
    toggleCornerPopup,
    activeTrack,
    playerEmbedUrl: musicEmbedUrl,
    isYouTubeEmbed: musicIsYouTubeEmbed,
    isPlaying: musicPlaying,
    hasAudio: musicHasAudio,
    isPaused: musicPaused,
    playbackTimeMs: musicPlaybackMs,
    durationMs: musicDurationMs,
    togglePlayPause: toggleMusicPlayPause,
    stepTrack: stepMusicTrack,
  } = useGlobalMusic();
  const tabletProgressPercent =
    musicDurationMs > 0 ? Math.min(100, Math.max(0, (musicPlaybackMs / musicDurationMs) * 100)) : 0;
  const [monitorOpen, setMonitorOpen] = useState(false);
  const [monitorTab, setMonitorTab] = useState<MonitorTabId>("search");
  const [monitorSearchSource, setMonitorSearchSource] = useState<"web" | "youtube">("web");

  const openMonitor = (tab: MonitorTabId, searchSource: "web" | "youtube" = "web") => {
    setMonitorTab(tab);
    setMonitorSearchSource(searchSource);
    setMonitorOpen(true);
  };

  const { greeting, TimeIcon, period } = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) {
      return { greeting: "Good Morning", TimeIcon: Sun, period: "Morning Reading Hall" };
    }
    if (hour >= 12 && hour < 17) {
      return { greeting: "Good Afternoon", TimeIcon: Sunset, period: "Afternoon Stacks" };
    }
    if (hour >= 17 && hour < 22) {
      return { greeting: "Good Evening", TimeIcon: Moon, period: "Evening Study Room" };
    }
    return { greeting: "Quiet Night Hours", TimeIcon: Coffee, period: "Late Reading Room" };
  }, []);

  const all = useMemo(() => materials.data ?? [], [materials.data]);
  const subjectList = subjects.data ?? [];
  const overall = subjectProgress(all);
  const totalChapters = all.reduce((sum, b) => sum + 1 + (b.chapters?.length ?? 0), 0);

  const enterVault = () => {
    void navigate({ to: "/dashboard" });
  };

  return (
    <AppShell variant="fullbleed">
      <div
        data-exam-stage-bounds="true"
        className="relative flex-1 min-h-[540px] lg:h-[calc(100vh-3.75rem)] w-full overflow-hidden bg-[#0c0814] text-[#f1f5f9]"
      >
        <StudyRoomScene
          onEnterVault={enterVault}
          stageOverlay={
            <>
              {/* Illustrated Analog/Digital Study Clock tucked cleanly in top-left above the sconce & wall clock */}
              <div className="hidden md:block absolute top-3 left-3.5 z-20">
                <I1StudyClock />
              </div>

              {/* Exam Target Poster pinned onto the left plaster wall cleanly below the clock */}
              <div className="hidden md:block absolute left-[2.2%] top-[36%] z-30">
                <ExamCountdownCard variant="poster" layoutKey="desktop-poster" />
              </div>

              {/* Compact Top-Right Scholar Room HUD (keeps bottom-left & room floor 100% unobstructed) */}
              <div className="hidden md:flex absolute top-3 right-3.5 z-20 items-center gap-2 rounded-2xl border border-white/15 bg-[#0b1020]/80 px-3 py-2 text-xs shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md">
                <div className="flex items-center gap-2 pr-1 text-[#cbd5e1] min-w-0">
                  <TimeIcon className="h-3.5 w-3.5 text-[#67e8f9] shrink-0" />
                  <span className="truncate font-semibold text-white max-w-[140px]">
                    {displayName}
                  </span>
                  <span className="text-white/30" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-white/80 whitespace-nowrap">
                    {subjectList.length}s · {all.length}b ·{" "}
                    <strong className="text-[#67e8f9]">{overall.percent}%</strong>
                  </span>
                </div>

                <span className="h-4 w-px bg-white/15" aria-hidden="true" />

                <button
                  type="button"
                  onClick={toggleCornerPopup}
                  className={
                    musicPlaying
                      ? "inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#fa243c]/75 bg-[#fa243c]/20 px-2.5 text-[11px] font-semibold text-white hover:bg-[#fa243c]/30 transition-colors whitespace-nowrap cursor-pointer"
                      : "inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[11px] font-semibold text-[#e2e8f0] hover:border-[#fa243c]/65 hover:bg-white/14 transition-colors whitespace-nowrap cursor-pointer"
                  }
                >
                  <Headphones className="h-3 w-3 text-[#fa243c]" />
                  <span>{musicPlaying ? "Playing" : "KAMIMO Player"}</span>
                </button>

                <Link
                  to="/documents"
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[11px] font-semibold text-[#e2e8f0] hover:border-[#818cf8]/65 hover:bg-white/14 transition-colors whitespace-nowrap"
                >
                  <FolderArchive className="h-3 w-3 text-[#a5b4fc]" />
                  <span>Docs</span>
                </Link>
              </div>

              {/* -------- VERTICAL TABLET SCREEN: Playing Screen Only (opens KAMIMO Player on click) -------- */}
              <button
                type="button"
                onClick={() => openMusic(activeTrack ? "nowplaying" : "ytmusic")}
                aria-label="Open KAMIMO Player from tablet screen"
                title={
                  activeTrack
                    ? `Playing: ${activeTrack.title} — Open KAMIMO Player`
                    : "Open KAMIMO Player"
                }
                style={{ left: "36.0%", top: "49.1%", width: "3.75%", height: "10.0%" }}
                className={
                  musicPlaying
                    ? "group absolute z-20 overflow-hidden rounded-[5px] border border-white/30 bg-[#181414] text-left text-white shadow-[0_0_20px_rgba(250,36,60,0.45)] flex flex-col justify-end transition-all cursor-pointer hover:scale-[1.03]"
                    : "group absolute z-20 overflow-hidden rounded-[5px] border border-white/20 bg-[#181414] text-left text-white shadow-[0_0_14px_rgba(0,0,0,0.5)] hover:border-white/45 flex flex-col justify-end transition-all cursor-pointer hover:scale-[1.03]"
                }
              >
                {/* Full-bleed album artwork */}
                {activeTrack?.thumbnail ? (
                  <img
                    src={activeTrack.thumbnail}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_35%_25%,#5e2028_0%,#24161a_52%,#121012_100%)]">
                    <Disc3
                      className={
                        musicPlaying
                          ? "mb-3 h-4 w-4 text-[#fa243c] animate-spin"
                          : "mb-3 h-4 w-4 text-[#fa243c]"
                      }
                    />
                  </span>
                )}

                {/* Progressive bottom blur & dark scrim */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(12,10,12,0.18)_0%,rgba(12,10,12,0.06)_36%,rgba(14,11,13,0.68)_66%,rgba(10,9,11,0.95)_100%)]"
                />

                {/* Clean Playing Screen Metadata & Progress Only (no controls) */}
                <span className="relative z-10 w-full px-[3px] pb-[3.5px] space-y-[2px]">
                  <span className="block truncate text-[4.8px] font-bold leading-tight text-white">
                    {activeTrack
                      ? activeTrack.title
                      : musicHasAudio
                        ? "Now Playing"
                        : "KAMIMO Player"}
                  </span>
                  <span className="block truncate text-[3.8px] font-medium leading-none text-white/75">
                    {activeTrack
                      ? activeTrack.artist
                      : musicPlaying
                        ? "Focus Audio"
                        : "Tap to play"}
                  </span>
                  <span className="block h-[1.5px] w-full overflow-hidden rounded-full bg-white/25">
                    <span
                      className={
                        musicDurationMs > 0
                          ? "block h-full bg-white transition-[width] duration-300"
                          : musicPlaying
                            ? "block h-full w-2/3 bg-white"
                            : "block h-full w-1/4 bg-white/55"
                      }
                      style={
                        musicDurationMs > 0 ? { width: `${tabletProgressPercent}%` } : undefined
                      }
                    />
                  </span>
                </span>
              </button>

              {/* -------- LEFT DESK MONITOR: Embedded Google Workspace & Search -------- */}
              <div
                aria-label="Left desk monitor with embedded Google apps and search"
                style={{ left: "41.75%", top: "48.65%", width: "9.85%", height: "10.05%" }}
                className="group absolute z-20 overflow-hidden rounded-[3px] border border-cyan-300/35 bg-[#f8fafc] text-[#0f172a] shadow-[0_0_16px_rgba(56,189,248,0.28)] hover:border-cyan-400 hover:ring-2 hover:ring-cyan-300/80 hover:shadow-[0_0_26px_rgba(56,189,248,0.65)] transition-all flex flex-col justify-between p-[5px] text-left"
              >
                <button
                  type="button"
                  onClick={() => openMonitor("search", "web")}
                  className="flex w-full items-center justify-between gap-1 cursor-pointer"
                  aria-label="Open embedded Search monitor"
                >
                  <span className="font-sans text-[8px] font-black tracking-tight leading-none">
                    <span className="text-[#4285F4]">G</span>
                    <span className="text-[#EA4335]">o</span>
                    <span className="text-[#FBBC05]">o</span>
                    <span className="text-[#4285F4]">g</span>
                    <span className="text-[#34A853]">l</span>
                    <span className="text-[#EA4335]">e</span>
                  </span>
                  <Maximize2 className="h-2.5 w-2.5 text-slate-600 group-hover:text-blue-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => openMonitor("search", "web")}
                  className="flex w-full items-center gap-1 rounded-full border border-slate-300 bg-white px-1.5 py-[2px] shadow-2xs cursor-pointer"
                >
                  <Search className="h-2 w-2 text-slate-600 shrink-0" />
                  <span className="truncate text-[6px] text-slate-600 font-medium">
                    Search inside…
                  </span>
                </button>

                <div className="flex items-center gap-[2px] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => openMonitor("drive")}
                    className="rounded-[2px] bg-emerald-100 px-1 py-[1px] text-[4.8px] font-bold text-emerald-700 hover:bg-emerald-200 cursor-pointer"
                  >
                    Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => openMonitor("calendar")}
                    className="rounded-[2px] bg-indigo-100 px-1 py-[1px] text-[4.8px] font-bold text-indigo-700 hover:bg-indigo-200 cursor-pointer"
                  >
                    Cal
                  </button>
                  <button
                    type="button"
                    onClick={() => openMonitor("gmail")}
                    className="rounded-[2px] bg-rose-100 px-1 py-[1px] text-[4.8px] font-bold text-rose-700 hover:bg-rose-200 cursor-pointer"
                  >
                    Mail
                  </button>
                </div>
              </div>

              {/* -------- RIGHT DESK MONITOR: Embedded YouTube Video Search -------- */}
              <button
                type="button"
                onClick={() => openMonitor("search", "youtube")}
                aria-label="Open embedded YouTube video search in monitor"
                style={{ left: "53.35%", top: "48.1%", width: "11.05%", height: "11.0%" }}
                className="group absolute z-20 overflow-hidden rounded-[3px] border border-pink-400/40 bg-[#121024] text-white shadow-[0_0_16px_rgba(244,63,94,0.3)] hover:border-rose-400 hover:ring-2 hover:ring-rose-400/80 hover:shadow-[0_0_26px_rgba(244,63,94,0.65)] transition-all cursor-pointer flex flex-col justify-between p-[5px] text-left"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-0.5 font-sans text-[7.5px] font-extrabold text-white leading-none">
                    <Youtube className="h-2.5 w-2.5 text-[#ef4444] shrink-0" />
                    <span>YouTube</span>
                  </span>
                  <Maximize2 className="h-2.5 w-2.5 text-slate-300 group-hover:text-rose-300 transition-colors shrink-0" />
                </div>

                <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-1.5 py-[2px]">
                  <Search className="h-2 w-2 text-rose-300 shrink-0" />
                  <span className="truncate text-[6px] text-white/80 font-medium">
                    Search videos…
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-[3px]" aria-hidden="true">
                  <div className="h-3 rounded-[2px] bg-gradient-to-br from-rose-500/85 to-purple-700/85" />
                  <div className="h-3 rounded-[2px] bg-gradient-to-br from-indigo-500/85 to-cyan-500/85" />
                  <div className="h-3 rounded-[2px] bg-gradient-to-br from-pink-500/85 to-amber-400/85" />
                </div>
              </button>
            </>
          }
        />

        {/* Mobile clock, pinned exam poster & embedded desk monitor launchers */}
        <div className="md:hidden absolute top-3 inset-x-2.5 sm:inset-x-3 z-30 flex flex-col gap-2 pointer-events-none">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto min-w-0 max-w-full">
              <I1StudyClock />
            </div>
            <div className="pointer-events-auto relative mt-1 w-[122px] sm:w-[128px] h-[142px] shrink-0">
              <div className="absolute top-0 left-0 z-30">
                <ExamCountdownCard variant="poster" layoutKey="mobile-poster" />
              </div>
            </div>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => openMonitor("search", "web")}
              className="flex flex-1 min-w-0 items-center gap-2 rounded-xl border border-white/20 bg-[rgba(12,16,32,0.9)] px-2.5 sm:px-3 py-2 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
              <span className="truncate">Monitor Apps &amp; Search…</span>
            </button>
            <ActionTooltip label="Open KAMIMO Player popup">
              <button
                type="button"
                onClick={toggleCornerPopup}
                aria-label="Open KAMIMO Player headphones popup"
                className={
                  musicPlaying
                    ? "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#fa243c]/80 bg-[#fa243c]/25 text-white shadow-md shrink-0 cursor-pointer"
                    : "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[rgba(28,28,30,0.9)] text-white/90 shrink-0 cursor-pointer"
                }
              >
                <Headphones className="h-4 w-4" />
              </button>
            </ActionTooltip>
            {musicHasAudio && musicIsYouTubeEmbed && (
              <>
                <ActionTooltip label={musicPaused ? "Play music" : "Pause music"}>
                  <button
                    type="button"
                    onClick={toggleMusicPlayPause}
                    aria-label={musicPaused ? "Play music" : "Pause music"}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#1c1c1e] shrink-0 cursor-pointer"
                  >
                    {musicPaused ? (
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    ) : (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    )}
                  </button>
                </ActionTooltip>
                {activeTrack && (
                  <ActionTooltip label="Next song">
                    <button
                      type="button"
                      onClick={() => stepMusicTrack(1)}
                      aria-label="Next song"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[rgba(28,28,30,0.9)] text-white shrink-0 cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5 fill-current" />
                    </button>
                  </ActionTooltip>
                )}
              </>
            )}
            <ActionTooltip label="Open embedded YouTube search">
              <button
                type="button"
                onClick={() => openMonitor("search", "youtube")}
                aria-label="Open embedded YouTube video search"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#ef4444] text-white shrink-0 cursor-pointer"
              >
                <Youtube className="h-4 w-4" />
              </button>
            </ActionTooltip>
          </div>
        </div>

        <DeskMonitorBrowser
          open={monitorOpen}
          initialTab={monitorTab}
          initialSearchSource={monitorSearchSource}
          onClose={() => setMonitorOpen(false)}
        />

        {/* Compact Mobile Summary Bar (desktop uses clean top-right HUD + scene Enter Vault CTA) */}
        <section
          aria-label="Mobile study room summary"
          className="md:hidden pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#070b14]/95 via-[#070b14]/70 to-transparent px-4 pt-8 pb-3"
        >
          <div className="pointer-events-auto flex items-center justify-between gap-2 text-xs text-[#cbd5e1]">
            <div className="flex items-center gap-1.5 min-w-0">
              <TimeIcon className="h-3.5 w-3.5 text-[#67e8f9] shrink-0" />
              <span className="truncate font-semibold text-white">
                {greeting}, {displayName}
              </span>
            </div>
            <span className="font-mono text-[11px] text-white/85 tabular-nums shrink-0">
              {subjectList.length}s · {all.length}b ·{" "}
              <strong className="text-[#67e8f9]">{overall.percent}%</strong>
            </span>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
