import { useEffect, useRef, type RefObject } from "react";
import {
  Disc3,
  ExternalLink,
  Headphones,
  ListMusic,
  Loader2,
  Mic2,
  Music2,
  Pause,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { AMBIENT_TRACKS, useGlobalMusic, type MusicFilter } from "@/lib/musicContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function formatLyricTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

const QUICK_MOODS = [
  "Lofi study beats",
  "Anime piano",
  "Rainy jazz",
  "Instrumental focus",
  "Studio Ghibli piano",
  "Ambient synthwave",
];

const STREAM_PRESETS = [
  {
    id: "lofi",
    label: "Lofi Study Beats",
    provider: "YouTube",
    embedUrl: "https://www.youtube.com/embed/jfKfPfyJRdk?autoplay=1&rel=0&enablejsapi=1",
    externalUrl: "https://music.youtube.com/watch?v=jfKfPfyJRdk",
  },
  {
    id: "synthwave",
    label: "Synthwave Focus",
    provider: "YouTube",
    embedUrl: "https://www.youtube.com/embed/4xDzrJKXOOY?autoplay=1&rel=0&enablejsapi=1",
    externalUrl: "https://music.youtube.com/watch?v=4xDzrJKXOOY",
  },
  {
    id: "spotify",
    label: "Lofi Focus Playlist",
    provider: "Spotify",
    embedUrl: "https://open.spotify.com/embed/playlist/0vvXsWCC9xrXsKd4FyS8kM?utm_source=generator",
    externalUrl: "https://open.spotify.com/playlist/0vvXsWCC9xrXsKd4FyS8kM",
  },
];

export function FocusMusicModal({
  iframeRef,
  onIframeLoad,
}: {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  onIframeLoad?: () => void;
}) {
  const {
    open,
    setOpen,
    tab,
    setTab,
    activeAmbient,
    volume,
    muted,
    searchQuery,
    setSearchQuery,
    filter,
    setFilter,
    results,
    sourceLabel,
    isSearching,
    searchError,
    activeTrack,
    setQueue,
    activeStreamUrl,
    customUrl,
    setCustomUrl,
    dockPanel,
    setDockPanel,
    upNextTracks,
    lyricsData,
    isLoadingDetails,
    playerEmbedUrl,
    isYouTubeEmbed,
    isPaused,
    hasAudio,
    autoPlayNext,
    setAutoPlayNext,
    playbackTimeMs,
    seekToMs,
    runSearch,
    playTrack,
    stepTrack,
    togglePlayPause,
    selectStreamPreset,
    submitCustomStream,
    toggleAmbient,
    setMasterVolume,
    toggleMute,
    stopAll,
  } = useGlobalMusic();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  const activeLyricIndex = (() => {
    if (lyricsData.synced.length === 0) return -1;
    let match = -1;
    const target = playbackTimeMs + 250;
    for (let i = 0; i < lyricsData.synced.length; i += 1) {
      if (lyricsData.synced[i]!.timeMs <= target) {
        match = i;
      } else {
        break;
      }
    }
    return match;
  })();

  useEffect(() => {
    if (open && dockPanel === "lyrics" && activeLyricIndex >= 0) {
      activeLyricRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [open, dockPanel, activeLyricIndex]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!open) {
      if (el.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      el.setAttribute("inert", "");
    } else {
      el.removeAttribute("inert");
    }
  }, [open, hasAudio]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      toast.info("Type a song, artist, or mood to search YouTube Music.");
      return;
    }
    void runSearch(searchQuery, filter);
  };

  const handleFilterChange = (nextFilter: MusicFilter) => {
    setFilter(nextFilter);
    const activeQuery = searchQuery.trim() || "lofi study beats";
    void runSearch(activeQuery, nextFilter);
  };

  const handleCustomStreamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCustomStream(customUrl);
  };

  const directSearchUrl = `https://music.youtube.com/search?q=${encodeURIComponent(
    searchQuery.trim() || "lofi study beats",
  )}`;

  // Keep component mounted when audio is active so the single <iframe> NEVER reloads or stops on close/navigation
  if (!open && !hasAudio) return null;

  return (
    <div
      ref={containerRef}
      onClick={() => open && setOpen(false)}
      aria-hidden={!open}
      className={cn(
        open
          ? "fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-4"
          : "pointer-events-none fixed -left-[9999px] top-0 h-[200px] w-[340px] opacity-0 overflow-hidden",
      )}
    >
      <div
        role={open ? "dialog" : undefined}
        aria-modal={open ? "true" : undefined}
        aria-label={open ? "Focus Music Player" : undefined}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          open
            ? "relative flex w-full max-w-3xl max-h-[88vh] flex-col rounded-2xl border border-cyan-400/35 bg-[#0f0c1d]/96 p-4 sm:p-6 text-[#f4f1ea] backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.88)] overflow-hidden"
            : "h-[200px] w-[340px]",
        )}
      >
        {open && (
          <div className="space-y-1.5 shrink-0 pb-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-lg font-bold text-white min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 via-pink-500 to-cyan-400 text-white shadow-[0_0_20px_rgba(244,63,94,0.4)]">
                  <Headphones className="h-5 w-5" />
                </span>
                <span className="flex flex-col leading-tight min-w-0">
                  <span className="truncate">Focus Music</span>
                  <span className="font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-cyan-300/85 truncate">
                    SimpMusic · YouTube Music API · Plays across every window
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {hasAudio && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={stopAll}
                    className="h-8 text-[11px] border-white/20 bg-white/5 text-white hover:bg-rose-500/70 hover:border-rose-400 cursor-pointer"
                  >
                    Stop All
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Minimize music player (keeps playing)"
                  title="Minimize (keeps playing)"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/6 text-white hover:bg-white/16 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Clean Mode Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {(
                [
                  { id: "ytmusic", label: "YouTube Music", icon: Music2 },
                  {
                    id: "ambient",
                    label: `Ambient (${activeAmbient.size})`,
                    icon: Sliders,
                  },
                  { id: "streams", label: "Streams & Links", icon: ListMusic },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      active
                        ? "border-pink-400/80 bg-pink-500/20 text-white shadow-[0_0_16px_rgba(236,72,153,0.28)]"
                        : "border-white/12 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          className={cn(
            open ? "flex-1 min-h-0 overflow-y-auto space-y-4 pr-1 pt-1 holo-scrollbar" : "",
          )}
        >
          {/* ---------------- TAB 1: YOUTUBE MUSIC SEARCH ---------------- */}
          {open && tab === "ytmusic" && (
            <div className="space-y-3">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search any song, artist, album, or playlist on YouTube Music…"
                    className="h-10 bg-black/45 border-white/15 pl-9 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-pink-400"
                  />
                </div>
                <Button
                  type="submit"
                  disabled={isSearching}
                  className="h-10 bg-rose-500 hover:bg-rose-400 text-white font-semibold px-4 shrink-0 cursor-pointer"
                >
                  {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
                </Button>
              </form>

              {/* Filter + Quick Moods */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(["songs", "videos", "playlists"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleFilterChange(f)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer",
                        filter === f
                          ? "bg-cyan-400 text-[#041320]"
                          : "bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white",
                      )}
                    >
                      {f}
                    </button>
                  ))}
                </div>

                <a
                  href={directSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[10px] text-pink-300 hover:text-pink-200 underline-offset-2 hover:underline"
                >
                  <span>Open in YT Music</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_MOODS.map((mood) => (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => {
                      setSearchQuery(mood);
                      void runSearch(mood, filter);
                    }}
                    className="rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:border-pink-400/60 hover:bg-pink-500/15 hover:text-white transition-colors cursor-pointer"
                  >
                    {mood}
                  </button>
                ))}
              </div>

              {searchError && (
                <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  {searchError}
                </div>
              )}

              {/* Track Results List */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1 pb-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                    {isSearching
                      ? "Searching YouTube Music…"
                      : sourceLabel === "ytmusic"
                        ? `${results.length} YouTube Music results`
                        : sourceLabel === "youtube"
                          ? `${results.length} YouTube audio results`
                          : "Featured Study Stations"}
                  </span>
                </div>

                <div className="max-h-[240px] overflow-y-auto space-y-1 pr-1 holo-scrollbar">
                  {results.map((track) => {
                    const isPlayingThis =
                      activeTrack?.id === track.id && activeTrack?.type === track.type;
                    return (
                      <div
                        key={`${track.type}-${track.id}`}
                        className={cn(
                          "group flex items-center gap-3 rounded-xl border p-2 transition-all",
                          isPlayingThis
                            ? "border-pink-400/80 bg-pink-500/15 shadow-[0_0_16px_rgba(236,72,153,0.2)]"
                            : "border-white/8 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.08]",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => playTrack(track, results)}
                          className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-black/50 cursor-pointer"
                          aria-label={`Play ${track.title}`}
                        >
                          {track.thumbnail ? (
                            <img
                              src={track.thumbnail}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-slate-800">
                              <Music2 className="h-4 w-4 text-slate-400" />
                            </div>
                          )}
                          <span
                            className={cn(
                              "absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity",
                              isPlayingThis ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                            )}
                          >
                            <Play className="h-4 w-4 fill-white text-white ml-0.5" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => playTrack(track, results)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p
                            className={cn(
                              "truncate text-xs sm:text-[13px] font-semibold",
                              isPlayingThis ? "text-pink-200" : "text-white",
                            )}
                          >
                            {track.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {track.artist}
                            {track.album ? ` · ${track.album}` : ""}
                          </p>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          {track.duration && (
                            <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                              {track.duration}
                            </span>
                          )}
                          <a
                            href={track.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open on YouTube Music"
                            aria-label={`Open ${track.title} on YouTube Music`}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ---------------- TAB 2: AMBIENT SOUNDSCAPES MIXER ---------------- */}
          {open && tab === "ambient" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-300">
                  Layer Study Sounds ({activeAmbient.size} active)
                </span>
                <div className="flex items-center gap-2 w-48">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="text-slate-300 hover:text-white cursor-pointer"
                    aria-label={muted ? "Unmute" : "Mute"}
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4 text-pink-400" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-cyan-300" />
                    )}
                  </button>
                  <Slider
                    value={[muted ? 0 : volume]}
                    min={0}
                    max={1}
                    step={0.02}
                    onValueChange={setMasterVolume}
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AMBIENT_TRACKS.map((track) => {
                  const Icon = track.icon;
                  const on = activeAmbient.has(track.id);
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => toggleAmbient(track)}
                      className={cn(
                        "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all cursor-pointer",
                        on
                          ? "border-cyan-300/80 bg-cyan-400/15 shadow-[0_0_18px_rgba(34,211,238,0.28)]"
                          : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10",
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon className={cn("h-4 w-4", on ? "text-cyan-300" : "text-slate-300")} />
                        {on ? (
                          <Pause className="h-3.5 w-3.5 text-cyan-200" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-slate-400" />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-white">{track.label}</span>
                      <span className="text-[10px] text-slate-400 leading-tight">{track.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------------- TAB 3: STREAMS & CUSTOM LINKS ---------------- */}
          {open && tab === "streams" && (
            <div className="space-y-3">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-pink-300 block">
                Featured Stations & Custom Links (YouTube · Spotify · SoundCloud)
              </span>

              <div className="flex flex-wrap gap-2">
                {STREAM_PRESETS.map((preset) => {
                  const isActive =
                    !activeTrack && Boolean(activeStreamUrl?.startsWith(preset.embedUrl));
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => selectStreamPreset(isActive ? null : preset.embedUrl)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        isActive
                          ? "border-pink-400 bg-pink-500/20 text-white"
                          : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/10",
                      )}
                    >
                      {isActive ? (
                        <X className="h-3.5 w-3.5 text-pink-300" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-pink-300" />
                      )}
                      <span>{preset.label}</span>
                      <span className="text-[10px] text-slate-400">· {preset.provider}</span>
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleCustomStreamSubmit} className="flex items-center gap-2">
                <Input
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="Paste any YouTube, Spotify, or SoundCloud playlist URL…"
                  className="h-9 bg-black/35 border-white/15 text-xs text-white placeholder:text-slate-400"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-9 bg-cyan-400 text-[#041320] hover:bg-cyan-300 font-semibold shrink-0 cursor-pointer"
                >
                  Play
                </Button>
              </form>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="https://music.youtube.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/12"
                >
                  <Music2 className="h-3.5 w-3.5 text-rose-400" />
                  <span>Open YouTube Music</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
                <a
                  href="https://open.spotify.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/12"
                >
                  <Disc3 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Open Spotify</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </div>
            </div>
          )}

          {/* ---------------- ACTIVE SINGLE PERSISTENT PLAYER DOCK ---------------- */}
          {playerEmbedUrl && (
            <div
              className={cn(
                open
                  ? "space-y-2 rounded-xl border border-white/15 bg-black/55 p-2.5 shrink-0"
                  : "h-[180px] w-[320px]",
              )}
            >
              {open && activeTrack && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full shrink-0",
                        isPaused ? "bg-slate-400" : "bg-rose-400 animate-pulse",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{activeTrack.title}</p>
                      <p className="truncate text-[10px] text-slate-400">{activeTrack.artist}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {activeTrack.type !== "playlist" && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setDockPanel((prev) => (prev === "upnext" ? "none" : "upnext"))
                          }
                          aria-label="Toggle Up Next radio queue"
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-semibold transition-colors cursor-pointer",
                            dockPanel === "upnext"
                              ? "border-cyan-300 bg-cyan-400/20 text-cyan-200"
                              : "border-white/10 bg-white/6 text-slate-200 hover:bg-white/15",
                          )}
                        >
                          <ListMusic className="h-3 w-3" />
                          <span>
                            Up Next{upNextTracks.length > 0 ? ` (${upNextTracks.length})` : ""}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDockPanel((prev) => (prev === "lyrics" ? "none" : "lyrics"))
                          }
                          aria-label="Toggle Lyrics"
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-semibold transition-colors cursor-pointer",
                            dockPanel === "lyrics"
                              ? "border-pink-400 bg-pink-500/20 text-pink-200"
                              : "border-white/10 bg-white/6 text-slate-200 hover:bg-white/15",
                          )}
                        >
                          <Mic2 className="h-3 w-3" />
                          <span>Lyrics</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAutoPlayNext((v) => !v)}
                          title="Auto-advance through Up Next queue when song ends"
                          className={cn(
                            "inline-flex h-7 items-center gap-1 rounded-md border px-2 font-mono text-[10px] font-semibold transition-colors cursor-pointer",
                            autoPlayNext
                              ? "border-emerald-400/75 bg-emerald-500/20 text-emerald-200"
                              : "border-white/10 bg-white/6 text-slate-400 hover:bg-white/15 hover:text-white",
                          )}
                        >
                          <span>{autoPlayNext ? "Auto-next On" : "Auto-next Off"}</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => stepTrack(-1)}
                      aria-label="Previous track"
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white/8 text-white hover:bg-white/18 cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5" />
                    </button>
                    {isYouTubeEmbed && (
                      <button
                        type="button"
                        onClick={togglePlayPause}
                        aria-label={isPaused ? "Play" : "Pause"}
                        className="flex h-7 w-7 items-center justify-center rounded-md bg-pink-500/85 text-white hover:bg-pink-400 cursor-pointer"
                      >
                        {isPaused ? (
                          <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                        ) : (
                          <Pause className="h-3.5 w-3.5 fill-current" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => stepTrack(1)}
                      aria-label="Next track"
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white/8 text-white hover:bg-white/18 cursor-pointer"
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={activeTrack.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open in YouTube Music"
                      className="flex h-7 w-7 items-center justify-center rounded-md bg-white/8 text-slate-200 hover:bg-white/18"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}

              <div className="overflow-hidden rounded-lg bg-black">
                <iframe
                  ref={iframeRef}
                  key={playerEmbedUrl}
                  src={playerEmbedUrl}
                  title="YouTube Music Player"
                  tabIndex={open ? undefined : -1}
                  onLoad={onIframeLoad}
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="h-[180px] w-full border-0"
                />
              </div>

              {/* SimpMusic Up Next Panel */}
              {open && activeTrack && dockPanel === "upnext" && (
                <div className="rounded-lg border border-cyan-400/25 bg-[#0b1020]/95 p-2 space-y-1.5">
                  <div className="flex items-center justify-between px-1 gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                      Up Next · SimpMusic Radio {autoPlayNext ? "· Auto" : ""}
                    </span>
                    {upNextTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueue([activeTrack, ...upNextTracks]);
                          toast.success("Loaded Up Next radio into queue");
                        }}
                        className="font-mono text-[9.5px] font-semibold text-pink-300 hover:text-pink-200 cursor-pointer"
                      >
                        Load all to queue
                      </button>
                    )}
                  </div>
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-4 text-xs text-slate-400 gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                      <span>Loading related tracks…</span>
                    </div>
                  ) : upNextTracks.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">
                      No related tracks returned for this item.
                    </p>
                  ) : (
                    <div className="max-h-[168px] overflow-y-auto space-y-1 pr-1 holo-scrollbar">
                      {upNextTracks.map((item) => (
                        <button
                          key={`next-${item.id}`}
                          type="button"
                          onClick={() => playTrack(item, [activeTrack, ...upNextTracks])}
                          className="flex w-full items-center gap-2.5 rounded-md border border-white/8 bg-white/[0.03] px-2 py-1.5 text-left hover:border-cyan-300/50 hover:bg-white/[0.08] cursor-pointer"
                        >
                          {item.thumbnail ? (
                            <img
                              src={item.thumbnail}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-8 w-8 rounded object-cover shrink-0 bg-black/40"
                            />
                          ) : (
                            <div className="flex h-8 w-8 items-center justify-center rounded bg-slate-800 shrink-0">
                              <Music2 className="h-3.5 w-3.5 text-slate-400" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-semibold text-white">
                              {item.title}
                            </p>
                            <p className="truncate text-[10px] text-slate-400">{item.artist}</p>
                          </div>
                          {item.duration && (
                            <span className="font-mono text-[9.5px] text-slate-400 tabular-nums shrink-0">
                              {item.duration}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* SimpMusic Lyrics Panel */}
              {open && activeTrack && dockPanel === "lyrics" && (
                <div className="rounded-lg border border-pink-400/25 bg-[#120c1f]/95 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-pink-300">
                      Lyrics{lyricsData.synced.length > 0 ? " · Tap a line to jump" : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      {playbackTimeMs > 0 && (
                        <span className="font-mono text-[9.5px] text-cyan-300 tabular-nums">
                          {formatLyricTime(playbackTimeMs)}
                        </span>
                      )}
                      {lyricsData.source !== "none" && (
                        <span className="font-mono text-[9px] uppercase text-slate-400">
                          via {lyricsData.source === "ytmusic" ? "YouTube Music" : "LRCLIB"}
                        </span>
                      )}
                    </div>
                  </div>
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-4 text-xs text-slate-400 gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-pink-300" />
                      <span>Fetching lyrics…</span>
                    </div>
                  ) : lyricsData.synced.length > 0 ? (
                    <div className="max-h-[190px] overflow-y-auto space-y-1 pr-1 holo-scrollbar">
                      {lyricsData.synced.map((line, i) => {
                        const isActive = i === activeLyricIndex;
                        return (
                          <button
                            key={`lyr-${i}`}
                            ref={isActive ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => seekToMs(line.timeMs)}
                            className={cn(
                              "flex w-full items-baseline gap-2.5 rounded-md px-2 py-1 text-left text-xs transition-colors cursor-pointer",
                              isActive
                                ? "bg-pink-500/20 text-white font-semibold"
                                : "text-slate-300 hover:bg-white/8 hover:text-white",
                            )}
                          >
                            <span
                              className={cn(
                                "font-mono text-[9.5px] tabular-nums shrink-0 w-9",
                                isActive ? "text-cyan-300 font-bold" : "text-pink-300/65",
                              )}
                            >
                              {formatLyricTime(line.timeMs)}
                            </span>
                            <span className="leading-relaxed">{line.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : lyricsData.plain ? (
                    <div className="max-h-[180px] overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-slate-100 pr-1 holo-scrollbar">
                      {lyricsData.plain}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-xs text-slate-400">
                      No lyrics found for this track (instrumental or live mix).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
