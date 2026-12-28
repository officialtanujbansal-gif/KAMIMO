import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ExamCountdownCard } from "@/components/ExamCountdownCard";
import { StudyRoomScene } from "@/components/StudyRoomScene";
import { DeskMonitorBrowser, type MonitorTabId } from "@/components/DeskMonitorBrowser";
import { useGlobalMusic } from "@/lib/musicContext";
import { Progress } from "@/components/ui/progress";
import { subjectProgress, useAllMaterials, useSubjects } from "@/lib/atheneum";
import { useUserProfile } from "@/hooks/useUserProfile";
import {
  ArrowRight,
  Coffee,
  FolderArchive,
  Headphones,
  Maximize2,
  Moon,
  Pause,
  Play,
  Search,
  SkipBack,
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
      className="pointer-events-auto relative inline-flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-[#14101c] bg-[linear-gradient(135deg,rgba(14,20,38,0.92)_0%,rgba(22,18,40,0.92)_100%)] px-3.5 py-2.5 backdrop-blur-md shadow-[4px_4px_0_#14101c,0_0_28px_-6px_rgba(34,211,238,0.62)]"
      aria-label={`Current local time ${parts.hours}:${parts.minutes}:${parts.seconds}`}
    >
      {/* Subtle chromatic top pinstripe */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(90deg,#22d3ee_0%,#818cf8_52%,#ec4899_100%)]"
      />

      {/* Illustrated Analog + Neon Seconds Ring Dial */}
      <div className="relative h-14 w-14 shrink-0">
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
        <span className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#cbd5e1]/85">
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
    activeTrack,
    playerEmbedUrl: musicEmbedUrl,
    isYouTubeEmbed: musicIsYouTubeEmbed,
    isPlaying: musicPlaying,
    hasAudio: musicHasAudio,
    isPaused: musicPaused,
    togglePlayPause: toggleMusicPlayPause,
    stepTrack: stepMusicTrack,
  } = useGlobalMusic();
  const showTabletPause = Boolean(musicEmbedUrl && musicIsYouTubeEmbed && !musicPaused);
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

              {/* Exam Target Poster pinned onto the left plaster wall below the sconce without covering the painted wall clock or Kamimo sign */}
              <div className="hidden md:block absolute left-[2.2%] top-[33%] z-30">
                <ExamCountdownCard variant="poster" layoutKey="desktop-poster" />
              </div>

              {/* -------- VERTICAL TABLET SCREEN: Live Headphones Music Player Controls -------- */}
              <div
                aria-label="Tablet screen music player controls"
                style={{ left: "36.0%", top: "49.1%", width: "3.75%", height: "10.0%" }}
                className={
                  musicPlaying
                    ? "group absolute z-20 overflow-hidden rounded-[3px] border border-pink-400/85 bg-[#120c24]/95 text-white shadow-[0_0_20px_rgba(236,72,153,0.62)] flex flex-col justify-between p-[3px] transition-all"
                    : "group absolute z-20 overflow-hidden rounded-[3px] border border-cyan-300/40 bg-[#0e1226]/92 text-white shadow-[0_0_14px_rgba(34,211,238,0.28)] hover:border-pink-400/80 hover:shadow-[0_0_22px_rgba(236,72,153,0.5)] flex flex-col justify-between p-[3px] transition-all"
                }
              >
                <button
                  type="button"
                  onClick={openMusic}
                  title={
                    activeTrack
                      ? `Open player — ${activeTrack.title}`
                      : "Open Headphones Music Player"
                  }
                  aria-label="Open Focus Music player from tablet"
                  className="flex flex-col items-center justify-center gap-[2px] flex-1 min-h-0 rounded-[2px] bg-gradient-to-b from-pink-500/20 via-purple-500/12 to-cyan-500/15 hover:from-pink-500/35 cursor-pointer px-[2px]"
                >
                  <div className="relative flex items-center justify-center">
                    <Headphones className="h-3 w-3 text-cyan-300 group-hover:text-pink-200 transition-colors" />
                    {musicPlaying && (
                      <span className="absolute -top-0.5 -right-1 h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                    )}
                  </div>
                  <span className="truncate w-full text-center font-mono text-[4.5px] font-bold uppercase tracking-wider text-pink-100 leading-none">
                    {activeTrack ? activeTrack.title : musicHasAudio ? "Playing" : "Music"}
                  </span>
                </button>

                {/* Tablet mini transport controls */}
                <div className="flex items-center justify-between gap-[2px] pt-[2px] shrink-0">
                  <button
                    type="button"
                    onClick={() => stepMusicTrack(-1)}
                    aria-label="Previous song"
                    title="Previous song"
                    className="flex flex-1 h-3.5 items-center justify-center rounded-[2px] bg-white/10 hover:bg-white/25 text-white cursor-pointer"
                  >
                    <SkipBack className="h-2 w-2" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleMusicPlayPause}
                    aria-label={showTabletPause ? "Pause music" : "Play music"}
                    title={showTabletPause ? "Pause" : "Play"}
                    className="flex flex-1 h-3.5 items-center justify-center rounded-[2px] bg-rose-500 hover:bg-rose-400 text-white cursor-pointer"
                  >
                    {showTabletPause ? (
                      <Pause className="h-2 w-2 fill-current" />
                    ) : (
                      <Play className="h-2 w-2 fill-current ml-px" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => stepMusicTrack(1)}
                    aria-label="Next song"
                    title="Next song"
                    className="flex flex-1 h-3.5 items-center justify-center rounded-[2px] bg-white/10 hover:bg-white/25 text-white cursor-pointer"
                  >
                    <SkipForward className="h-2 w-2" />
                  </button>
                </div>
              </div>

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
                  <Maximize2 className="h-2.5 w-2.5 text-slate-400 group-hover:text-blue-600 transition-colors shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => openMonitor("search", "web")}
                  className="flex w-full items-center gap-1 rounded-full border border-slate-300 bg-white px-1.5 py-[2px] shadow-2xs cursor-pointer"
                >
                  <Search className="h-2 w-2 text-slate-400 shrink-0" />
                  <span className="truncate text-[6px] text-slate-400 font-medium">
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
                  <Maximize2 className="h-2.5 w-2.5 text-slate-400 group-hover:text-rose-300 transition-colors shrink-0" />
                </div>

                <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-1.5 py-[2px]">
                  <Search className="h-2 w-2 text-rose-300 shrink-0" />
                  <span className="truncate text-[6px] text-white/65 font-medium">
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
        <div className="md:hidden absolute top-3 inset-x-3 z-30 flex flex-col gap-2 pointer-events-none">
          <div className="flex items-start justify-between gap-2">
            <div className="pointer-events-auto">
              <I1StudyClock />
            </div>
            <div className="pointer-events-auto relative mt-1 w-[128px] h-[142px] shrink-0">
              <div className="absolute top-0 left-0 z-30">
                <ExamCountdownCard variant="poster" layoutKey="mobile-poster" />
              </div>
            </div>
          </div>
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => openMonitor("search", "web")}
              className="flex flex-1 items-center gap-2 rounded-xl border border-white/20 bg-[rgba(12,16,32,0.9)] px-3 py-2 text-xs font-semibold text-white backdrop-blur-md cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-cyan-300" />
              <span>Monitor Apps &amp; Search…</span>
            </button>
            <button
              type="button"
              onClick={openMusic}
              aria-label="Open Focus Music headphones player"
              className={
                musicPlaying
                  ? "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-pink-400/80 bg-pink-500/30 text-pink-100 shadow-[0_0_16px_rgba(236,72,153,0.45)] shrink-0 cursor-pointer"
                  : "inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-[rgba(18,12,32,0.9)] text-cyan-200 shrink-0 cursor-pointer"
              }
            >
              <Headphones className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => openMonitor("search", "youtube")}
              aria-label="Open embedded YouTube video search"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#ef4444] text-white shrink-0 cursor-pointer"
            >
              <Youtube className="h-4 w-4" />
            </button>
          </div>
        </div>

        <DeskMonitorBrowser
          open={monitorOpen}
          initialTab={monitorTab}
          initialSearchSource={monitorSearchSource}
          onClose={() => setMonitorOpen(false)}
        />

        {/* Merged Lobby Overlay: Greeting, Real Vault Stats & Direct Actions blended into the room floor */}
        <section
          aria-label="Study room summary and shortcuts"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#070b14]/94 via-[#070b14]/65 to-transparent px-4 pt-10 pb-3.5 sm:px-6 lg:px-8"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="pointer-events-auto min-w-0 space-y-1.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#cbd5e1]">
                <span className="inline-flex items-center gap-1.5 text-[#67e8f9] font-medium">
                  <TimeIcon className="h-3.5 w-3.5" />
                  {period}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-[#f8fafc] font-semibold">
                  {greeting}, <span className="text-[#c4b5fd]">{displayName}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] sm:text-xs text-[#e2e8f0] tabular-nums">
                <span>
                  <strong className="text-white">{subjectList.length}</strong>{" "}
                  {subjectList.length === 1 ? "shelf" : "shelves"}
                </span>
                <span className="text-white/30" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="text-white">{all.length}</strong>{" "}
                  {all.length === 1 ? "book" : "books"}
                </span>
                <span className="text-white/30" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="text-white">{totalChapters}</strong>{" "}
                  {totalChapters === 1 ? "chapter" : "chapters"}
                </span>
                <span className="text-white/30" aria-hidden="true">
                  ·
                </span>
                <span>
                  <strong className="text-[#67e8f9]">{overall.percent}%</strong> read
                </span>
              </div>

              {all.length > 0 && (
                <Progress
                  value={overall.percent}
                  className="h-1 max-w-[260px] bg-white/15 [&>div]:bg-[linear-gradient(90deg,#06b6d4_0%,#6366f1_52%,#ec4899_100%)]"
                />
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={openMusic}
                className={
                  musicPlaying
                    ? "inline-flex h-9 items-center gap-1.5 rounded-lg border border-pink-400/75 bg-pink-500/22 px-3 text-xs font-semibold text-pink-100 shadow-[0_0_16px_rgba(236,72,153,0.35)] backdrop-blur-md hover:bg-pink-500/32 transition-colors whitespace-nowrap cursor-pointer"
                    : "inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/18 bg-[#0b1020]/72 px-3 text-xs font-semibold text-[#e2e8f0] backdrop-blur-md hover:border-pink-400/65 hover:bg-[#1a1030]/85 transition-colors whitespace-nowrap cursor-pointer"
                }
              >
                <Headphones className="h-3.5 w-3.5 text-cyan-300" />
                <span>{musicPlaying ? "Playing" : "Music"}</span>
              </button>

              <Link
                to="/documents"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/18 bg-[#0b1020]/72 px-3 text-xs font-semibold text-[#e2e8f0] backdrop-blur-md hover:border-[#818cf8]/65 hover:bg-[#111933]/85 transition-colors whitespace-nowrap"
              >
                <FolderArchive className="h-3.5 w-3.5 text-[#a5b4fc]" />
                <span>Documents</span>
              </Link>

              <button
                type="button"
                onClick={enterVault}
                className="i2-add-shelf-btn inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-extrabold uppercase tracking-[0.06em] cursor-pointer whitespace-nowrap"
              >
                <span>Enter Library</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
