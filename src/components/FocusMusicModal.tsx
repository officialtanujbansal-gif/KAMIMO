import { useEffect, useRef, useState, type RefObject } from "react";
import {
  Disc3,
  ExternalLink,
  Headphones,
  Heart,
  Image,
  ListMusic,
  Loader2,
  Mic2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { KamimoMiniPlayerCard } from "@/components/KamimoMiniPlayerCard";
import { useDialogFocusTrap } from "@/hooks/useUnsavedChangesWarning";
import {
  AMBIENT_TRACKS,
  formatPlaybackTime,
  useGlobalMusic,
  type MusicFilter,
} from "@/lib/musicContext";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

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
    pinAsPill,
    tab,
    setTab,
    activeAmbient,
    volume,
    muted,
    shuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    likedTracks,
    isTrackLiked,
    toggleLikeTrack,
    playerVisualMode,
    setPlayerVisualMode,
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
    detailsError,
    playerEmbedUrl,
    isYouTubeEmbed,
    isPaused,
    hasAudio,
    autoPlayNext,
    setAutoPlayNext,
    playbackTimeMs,
    durationMs,
    seekToMs,
    seekByMs,
    runSearch,
    retrySearch,
    retryTrackDetails,
    playTrack,
    playQuickDefault,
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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);
  const [searchInputError, setSearchInputError] = useState<string | null>(null);
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);

  useDialogFocusTrap(open, dialogRef, {
    onEscape: () => setOpen(false),
  });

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
    if (open && (dockPanel === "lyrics" || tab === "nowplaying") && activeLyricIndex >= 0) {
      activeLyricRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [open, dockPanel, tab, activeLyricIndex]);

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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filter === "liked") {
      setFilter("songs");
    }
    if (!searchQuery.trim()) {
      setSearchInputError("Enter a song, artist, or mood to search YouTube Music.");
      return;
    }
    setSearchInputError(null);
    void runSearch(searchQuery, filter === "liked" ? "songs" : filter);
  };

  const handleFilterChange = (nextFilter: MusicFilter) => {
    setFilter(nextFilter);
    setSearchInputError(null);
    const activeQuery = searchQuery.trim() || "lofi study beats";
    void runSearch(activeQuery, nextFilter);
  };

  const handleCustomStreamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customUrl.trim()) {
      setCustomUrlError("Paste a YouTube, Spotify, or SoundCloud link first.");
      return;
    }
    const ok = submitCustomStream(customUrl);
    if (!ok) {
      setCustomUrlError("Enter a valid YouTube, Spotify, or SoundCloud URL.");
    } else {
      setCustomUrlError(null);
    }
  };

  const directSearchUrl = `https://music.youtube.com/search?q=${encodeURIComponent(
    searchQuery.trim() || "lofi study beats",
  )}`;

  // Keep component mounted when audio is active so the single <iframe> NEVER reloads or stops on close/navigation
  if (!open && !hasAudio) return null;

  const showVideoFrame = !isYouTubeEmbed || playerVisualMode === "video";
  const isTrackSeekable = isYouTubeEmbed && durationMs > 0;

  return (
    <div
      ref={containerRef}
      onClick={() => open && setOpen(false)}
      aria-hidden={!open}
      className={cn(
        open
          ? "fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
          : "pointer-events-none fixed -left-[9999px] top-0 h-[200px] w-[340px] opacity-0 overflow-hidden",
      )}
    >
      <div
        ref={dialogRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? "true" : undefined}
        aria-label={open ? "KAMIMO Player" : undefined}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          open
            ? "relative flex w-full max-w-3xl max-h-[90vh] flex-col rounded-[24px] border border-white/15 bg-[#1c1c1e]/94 p-4 sm:p-6 text-[#f5f5f7] backdrop-blur-2xl saturate-150 shadow-[0_28px_88px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.12)] overflow-hidden"
            : "h-[200px] w-[340px]",
        )}
      >
        {/* Subtle KAMIMO Player ambient artwork wash */}
        {open && activeTrack?.thumbnail && (
          <img
            src={activeTrack.thumbnail}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-150 object-cover opacity-[0.14] blur-3xl saturate-150"
          />
        )}

        {open && (
          <div className="relative z-10 space-y-2 shrink-0 pb-3 border-b border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2.5 text-lg font-bold text-white min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#fa243c] to-[#fb5c74] text-white shadow-[0_6px_20px_rgba(250,36,60,0.38)]">
                  <Headphones className="h-5 w-5" />
                </span>
                <div className="flex flex-col leading-tight min-w-0">
                  <span className="truncate tracking-tight">KAMIMO Player</span>
                  <span className="text-[11px] font-normal text-white/70 truncate">
                    Plays seamlessly across every Kamimo window
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={pinAsPill}
                  className="h-8 text-xs border-white/15 bg-white/8 text-white hover:bg-white/18 cursor-pointer"
                >
                  Make Pill
                </Button>
                {hasAudio && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={stopAll}
                    className="h-8 text-xs border-white/15 bg-white/8 text-white hover:bg-[#fa243c] hover:border-[#fa243c] cursor-pointer"
                  >
                    Stop All
                  </Button>
                )}
                <ActionTooltip label="Minimize to MiniPlayer (Esc)">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Minimize to KAMIMO Player card"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/85 hover:bg-white/18 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </ActionTooltip>
              </div>
            </div>

            {/* Segmented Apple-style Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white/[0.06] p-1">
              {(
                [
                  { id: "nowplaying", label: "Now Playing", icon: Disc3 },
                  { id: "ytmusic", label: "Browse & Search", icon: Music2 },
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
                      "inline-flex flex-1 min-w-fit items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer",
                      active
                        ? "bg-[#fa243c] text-white shadow-sm"
                        : "text-white/70 hover:bg-white/8 hover:text-white",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          className={cn(
            open
              ? "relative z-10 flex-1 min-h-0 overflow-y-auto space-y-4 pr-1 pt-3 holo-scrollbar"
              : "",
          )}
        >
          {/* ---------------- TAB 0: KAMIMO PLAYER NOW PLAYING TAB ---------------- */}
          {open && tab === "nowplaying" && (
            <div className="grid grid-cols-1 md:grid-cols-[316px_1fr] gap-5 items-start">
              {/* Left Column: Identical Apple-Music-Style KAMIMO Player Card */}
              <div className="flex justify-center">
                <KamimoMiniPlayerCard
                  variant="tab"
                  onMakePill={pinAsPill}
                  onOpenFull={() => setTab("ytmusic")}
                />
              </div>

              {/* Right Column: Fine Seek, Master Volume, Art/Video Switch & Up Next / Lyrics */}
              <div className="space-y-3">
                {!playerEmbedUrl ? (
                  <div className="flex flex-col items-start justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                    <h3 className="text-sm font-semibold text-white">Quick Focus Controls</h3>
                    <p className="text-xs text-white/60 leading-relaxed">
                      Start lofi radio right from the card, mix rain or cafe soundscapes, or search
                      any song in Browse &amp; Search.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        onClick={playQuickDefault}
                        className="bg-[#fa243c] hover:bg-[#fb5c74] text-white gap-1.5 cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Play Lofi Radio</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTab("ytmusic")}
                        className="border-white/15 bg-white/8 text-white hover:bg-white/15 cursor-pointer"
                      >
                        Browse Songs
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white/80">
                        Audio &amp; Display
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isYouTubeEmbed && (
                          <>
                            <button
                              type="button"
                              onClick={() => seekByMs(-10000)}
                              aria-label="Rewind 10 seconds"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/12 bg-white/6 px-2 text-[11px] font-semibold text-white/80 hover:bg-white/14 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>10s</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => seekByMs(10000)}
                              aria-label="Forward 10 seconds"
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-white/12 bg-white/6 px-2 text-[11px] font-semibold text-white/80 hover:bg-white/14 cursor-pointer"
                            >
                              <span>10s</span>
                              <RotateCw className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-1 min-w-[140px] items-center gap-2">
                        <ActionTooltip label={muted ? "Unmute" : "Mute"}>
                          <button
                            type="button"
                            onClick={toggleMute}
                            aria-label={muted ? "Unmute" : "Mute"}
                            className="text-white/80 hover:text-white cursor-pointer"
                          >
                            {muted || volume === 0 ? (
                              <VolumeX className="h-4 w-4 text-[#fa243c]" />
                            ) : (
                              <Volume2 className="h-4 w-4" />
                            )}
                          </button>
                        </ActionTooltip>
                        <Slider
                          aria-label="KAMIMO Player volume"
                          value={[muted ? 0 : volume]}
                          min={0}
                          max={1}
                          step={0.02}
                          onValueChange={setMasterVolume}
                          className="flex-1"
                        />
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="inline-flex rounded-lg border border-white/12 bg-white/5 p-0.5">
                          <button
                            type="button"
                            onClick={() => setPlayerVisualMode("art")}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors",
                              playerVisualMode === "art"
                                ? "bg-[#fa243c] text-white"
                                : "text-white/75 hover:text-white",
                            )}
                          >
                            <Image className="h-3 w-3" />
                            <span>Art</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPlayerVisualMode("video")}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer transition-colors",
                              playerVisualMode === "video"
                                ? "bg-white text-[#1c1c1e]"
                                : "text-white/75 hover:text-white",
                            )}
                          >
                            <Video className="h-3 w-3" />
                            <span>Video</span>
                          </button>
                        </div>

                        {activeTrack && (
                          <ActionTooltip label="Open on YouTube Music">
                            <a
                              href={activeTrack.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open in YouTube Music"
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-white/12 bg-white/5 text-white/80 hover:text-white"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </ActionTooltip>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeTrack && activeTrack.type !== "playlist" && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDockPanel((prev) => (prev === "upnext" ? "none" : "upnext"))
                        }
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer",
                          dockPanel === "upnext"
                            ? "border-[#fa243c]/60 bg-[#fa243c]/20 text-white"
                            : "border-white/12 bg-white/6 text-white/75 hover:text-white",
                        )}
                      >
                        <ListMusic className="h-3.5 w-3.5" />
                        <span>
                          Up Next{upNextTracks.length > 0 ? ` (${upNextTracks.length})` : ""}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDockPanel((prev) => (prev === "lyrics" ? "none" : "lyrics"))
                        }
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer",
                          dockPanel === "lyrics"
                            ? "border-[#fa243c]/60 bg-[#fa243c]/20 text-white"
                            : "border-white/12 bg-white/6 text-white/75 hover:text-white",
                        )}
                      >
                        <Mic2 className="h-3.5 w-3.5" />
                        <span>Lyrics</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAutoPlayNext((v) => !v)}
                      className={cn(
                        "inline-flex h-8 items-center rounded-lg border px-2.5 text-[11px] font-medium transition-colors cursor-pointer",
                        autoPlayNext
                          ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                          : "border-white/10 bg-white/5 text-white/50 hover:text-white",
                      )}
                    >
                      {autoPlayNext ? "Autoplay On" : "Autoplay Off"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- TAB 1: YOUTUBE MUSIC SEARCH ---------------- */}
          {open && tab === "ytmusic" && (
            <div className="space-y-3">
              <form noValidate onSubmit={handleSearchSubmit} className="space-y-1">
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <div className="relative min-w-0 w-full sm:flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        if (searchInputError) setSearchInputError(null);
                      }}
                      aria-label="Search YouTube Music"
                      aria-invalid={Boolean(searchInputError)}
                      aria-describedby={searchInputError ? "music-search-input-error" : undefined}
                      placeholder="Search any song, artist, album, or playlist on YouTube Music…"
                      className="h-10 bg-black/40 border-white/15 pl-9 pr-3 text-sm text-white placeholder:text-white/55 focus:border-[#fa243c]"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isSearching}
                    title={isSearching ? "Searching YouTube Music…" : undefined}
                    className="h-10 w-full sm:w-auto bg-[#fa243c] hover:bg-[#fb5c74] text-white font-semibold px-4 shrink-0 cursor-pointer"
                  >
                    {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
                  </Button>
                </div>
                {searchInputError && (
                  <p
                    id="music-search-input-error"
                    role="alert"
                    className="text-[11px] font-medium text-rose-300"
                  >
                    {searchInputError}
                  </p>
                )}
              </form>

              {/* Filter + Quick Moods */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {(["songs", "videos", "playlists", "liked"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => handleFilterChange(f)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors cursor-pointer",
                        filter === f
                          ? "bg-white text-[#1c1c1e]"
                          : "bg-white/8 text-white/80 hover:bg-white/14 hover:text-white",
                      )}
                    >
                      {f === "liked" && (
                        <Heart
                          className={cn(
                            "h-3 w-3",
                            filter === "liked" ? "fill-[#fa243c] text-[#fa243c]" : "text-[#fa243c]",
                          )}
                        />
                      )}
                      <span>{f === "liked" ? `Liked (${likedTracks.length})` : f}</span>
                    </button>
                  ))}
                </div>

                <a
                  href={directSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white underline-offset-2 hover:underline"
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
                      setSearchInputError(null);
                      const targetFilter = filter === "liked" ? "songs" : filter;
                      if (filter === "liked") setFilter("songs");
                      void runSearch(mood, targetFilter);
                    }}
                    className="rounded-lg border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] text-white/85 hover:border-[#fa243c]/60 hover:bg-[#fa243c]/15 hover:text-white transition-colors cursor-pointer"
                  >
                    {mood}
                  </button>
                ))}
              </div>

              {searchError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                >
                  <span>{searchError}</span>
                  <button
                    type="button"
                    onClick={retrySearch}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {/* Track Results List */}
              <div className="space-y-1">
                <div className="flex items-center justify-between px-1 pb-0.5">
                  <span className="text-[11px] font-medium text-white/55">
                    {filter === "liked"
                      ? `${results.length} Liked Study Tracks`
                      : isSearching
                        ? "Searching YouTube Music…"
                        : sourceLabel === "ytmusic"
                          ? `${results.length} YouTube Music results`
                          : sourceLabel === "youtube"
                            ? `${results.length} YouTube audio results`
                            : "Featured Study Stations"}
                  </span>
                </div>

                {filter === "liked" && results.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] py-6 text-center text-xs text-white/55">
                    Tap the heart button on any song to save it to your Liked study tracks.
                  </div>
                ) : (
                  <div className="max-h-[210px] overflow-y-auto space-y-1 pr-1 holo-scrollbar">
                    {results.map((track) => {
                      const isPlayingThis =
                        activeTrack?.id === track.id && activeTrack?.type === track.type;
                      const liked = isTrackLiked(track.id);
                      return (
                        <div
                          key={`${track.type}-${track.id}`}
                          className={cn(
                            "group flex items-center gap-3 rounded-xl border p-2 transition-all",
                            isPlayingThis
                              ? "border-[#fa243c]/70 bg-[#fa243c]/15"
                              : "border-white/8 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.08]",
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
                              <div className="flex h-full w-full items-center justify-center bg-[#2c2c2e]">
                                <Music2 className="h-4 w-4 text-white/55" />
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
                                isPlayingThis ? "text-[#ff6b7f]" : "text-white",
                              )}
                            >
                              {track.title}
                            </p>
                            <p className="truncate text-[11px] text-white/70">
                              {track.artist}
                              {track.album ? ` · ${track.album}` : ""}
                            </p>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {track.duration && (
                              <span className="text-[11px] text-white/70 tabular-nums mr-1">
                                {track.duration}
                              </span>
                            )}
                            <ActionTooltip label={liked ? "Unlike track" : "Like track"}>
                              <button
                                type="button"
                                onClick={() => toggleLikeTrack(track)}
                                aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                                className={cn(
                                  "flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer",
                                  liked
                                    ? "text-[#fa243c] hover:bg-white/10"
                                    : "text-white/70 hover:bg-white/10 hover:text-[#fa243c]",
                                )}
                              >
                                <Heart className={cn("h-3.5 w-3.5", liked && "fill-current")} />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Open on YouTube Music">
                              <a
                                href={track.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Open ${track.title} on YouTube Music`}
                                className="flex h-7 w-7 items-center justify-center rounded-md text-white/70 hover:bg-white/10 hover:text-white transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            </ActionTooltip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ---------------- TAB 2: AMBIENT SOUNDSCAPES MIXER ---------------- */}
          {open && tab === "ambient" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-semibold text-white/85">
                  Layer Study Sounds ({activeAmbient.size} active)
                </span>
                <div className="flex items-center gap-2 w-full sm:w-48">
                  <ActionTooltip label={muted ? "Unmute" : "Mute"}>
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="text-white/80 hover:text-white cursor-pointer"
                      aria-label={muted ? "Unmute" : "Mute"}
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="h-4 w-4 text-[#fa243c]" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  </ActionTooltip>
                  <Slider
                    aria-label="Master volume"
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
                          ? "border-[#fa243c]/80 bg-[#fa243c]/18 shadow-sm"
                          : "border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10",
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon className={cn("h-4 w-4", on ? "text-[#ff6b7f]" : "text-white/75")} />
                        {on ? (
                          <Pause className="h-3.5 w-3.5 text-[#ff6b7f]" />
                        ) : (
                          <Play className="h-3.5 w-3.5 text-white/65" />
                        )}
                      </div>
                      <span className="text-xs font-semibold text-white">{track.label}</span>
                      <span className="text-[10px] text-white/70 leading-tight">{track.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------------- TAB 3: STREAMS & CUSTOM LINKS ---------------- */}
          {open && tab === "streams" && (
            <div className="space-y-3">
              <span className="text-xs font-semibold text-white/85 block">
                Featured Stations &amp; Custom Links (YouTube · Spotify · SoundCloud)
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
                          ? "border-[#fa243c] bg-[#fa243c]/20 text-white"
                          : "border-white/15 bg-white/5 text-white/85 hover:bg-white/10",
                      )}
                    >
                      {isActive ? (
                        <X className="h-3.5 w-3.5 text-[#ff6b7f]" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#ff6b7f]" />
                      )}
                      <span>{preset.label}</span>
                      <span className="text-[10px] text-white/70">· {preset.provider}</span>
                    </button>
                  );
                })}
              </div>

              <form noValidate onSubmit={handleCustomStreamSubmit} className="space-y-1">
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  <Input
                    value={customUrl}
                    onChange={(e) => {
                      setCustomUrl(e.target.value);
                      if (customUrlError) setCustomUrlError(null);
                    }}
                    aria-label="Custom YouTube, Spotify, or SoundCloud stream URL"
                    aria-invalid={Boolean(customUrlError)}
                    aria-describedby={customUrlError ? "custom-stream-url-error" : undefined}
                    placeholder="Paste any YouTube, Spotify, or SoundCloud playlist URL…"
                    className="h-9 min-w-0 w-full sm:flex-1 bg-black/35 border-white/15 text-xs text-white placeholder:text-white/55"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9 w-full sm:w-auto bg-[#fa243c] text-white hover:bg-[#fb5c74] font-semibold shrink-0 cursor-pointer"
                  >
                    Play
                  </Button>
                </div>
                {customUrlError && (
                  <p
                    id="custom-stream-url-error"
                    role="alert"
                    className="text-[11px] font-medium text-rose-300"
                  >
                    {customUrlError}
                  </p>
                )}
              </form>

              <div className="flex flex-wrap gap-2 pt-1">
                <a
                  href="https://music.youtube.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-white/85 hover:bg-white/12"
                >
                  <Music2 className="h-3.5 w-3.5 text-[#fa243c]" />
                  <span>Open YouTube Music</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
                <a
                  href="https://open.spotify.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-xs text-white/85 hover:bg-white/12"
                >
                  <Disc3 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Open Spotify</span>
                  <ExternalLink className="h-3 w-3 opacity-70" />
                </a>
              </div>
            </div>
          )}

          {/* ---------------- PERSISTENT SINGLE AUDIO IFRAME & DOCK ---------------- */}
          {playerEmbedUrl && (
            <div
              className={cn(
                open
                  ? tab === "nowplaying"
                    ? "relative space-y-2.5 shrink-0"
                    : "relative space-y-2.5 rounded-2xl border border-white/12 bg-black/45 p-3 shrink-0"
                  : "h-[180px] w-[320px]",
              )}
            >
              {/* Compact Apple Music Footer Dock when browsing Search/Ambient/Streams */}
              {open && tab !== "nowplaying" && activeTrack && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setTab("nowplaying")}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      {activeTrack.thumbnail ? (
                        <img
                          src={activeTrack.thumbnail}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-lg object-cover border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#2c2c2e] border border-white/15 shrink-0">
                          <Disc3
                            className={cn("h-4 w-4 text-[#fa243c]", !isPaused && "animate-spin")}
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">{activeTrack.title}</p>
                        <p className="truncate text-[10.5px] text-white/55">{activeTrack.artist}</p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <ActionTooltip label={shuffle ? "Disable shuffle" : "Enable shuffle"}>
                        <button
                          type="button"
                          onClick={toggleShuffle}
                          aria-label="Toggle shuffle"
                          className={cn(
                            "hidden sm:flex h-7 w-7 items-center justify-center rounded-md cursor-pointer",
                            shuffle ? "text-[#fa243c]" : "text-white/70 hover:text-white",
                          )}
                        >
                          <Shuffle className="h-3.5 w-3.5" />
                        </button>
                      </ActionTooltip>
                      <ActionTooltip label="Previous track">
                        <button
                          type="button"
                          onClick={() => stepTrack(-1)}
                          aria-label="Previous track"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/10 cursor-pointer"
                        >
                          <SkipBack className="h-3.5 w-3.5 fill-current" />
                        </button>
                      </ActionTooltip>
                      {isYouTubeEmbed && (
                        <ActionTooltip label={isPaused ? "Play" : "Pause"}>
                          <button
                            type="button"
                            onClick={togglePlayPause}
                            aria-label={isPaused ? "Play" : "Pause"}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1c1c1e] hover:bg-[#fa243c] hover:text-white transition-colors cursor-pointer"
                          >
                            {isPaused ? (
                              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                            ) : (
                              <Pause className="h-3.5 w-3.5 fill-current" />
                            )}
                          </button>
                        </ActionTooltip>
                      )}
                      <ActionTooltip label="Next track">
                        <button
                          type="button"
                          onClick={() => stepTrack(1)}
                          aria-label="Next track"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/85 hover:bg-white/10 cursor-pointer"
                        >
                          <SkipForward className="h-3.5 w-3.5 fill-current" />
                        </button>
                      </ActionTooltip>
                      <ActionTooltip label={`Repeat: ${repeatMode}`}>
                        <button
                          type="button"
                          onClick={cycleRepeatMode}
                          aria-label={`Repeat: ${repeatMode}`}
                          className={cn(
                            "hidden sm:flex h-7 w-7 items-center justify-center rounded-md cursor-pointer",
                            repeatMode !== "off"
                              ? "text-[#fa243c]"
                              : "text-white/70 hover:text-white",
                          )}
                        >
                          {repeatMode === "one" ? (
                            <Repeat1 className="h-3.5 w-3.5" />
                          ) : (
                            <Repeat className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </ActionTooltip>
                      <ActionTooltip label={muted ? "Unmute" : "Mute"}>
                        <button
                          type="button"
                          onClick={toggleMute}
                          aria-label={muted ? "Unmute" : "Mute"}
                          className="flex h-7 w-7 items-center justify-center rounded-md text-white/75 hover:text-white cursor-pointer"
                        >
                          {muted || volume === 0 ? (
                            <VolumeX className="h-3.5 w-3.5 text-[#fa243c]" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </ActionTooltip>
                    </div>
                  </div>

                  {isYouTubeEmbed && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-white/50 tabular-nums w-8">
                        {formatPlaybackTime(playbackTimeMs)}
                      </span>
                      {isTrackSeekable ? (
                        <Slider
                          aria-label="Seek track"
                          value={[Math.min(durationMs, playbackTimeMs)]}
                          min={0}
                          max={durationMs}
                          step={1000}
                          onValueChange={(vals) => {
                            const target = vals[0];
                            if (typeof target === "number") seekToMs(target);
                          }}
                          className="flex-1 [&_[data-slot=slider-range]]:bg-[#fa243c]"
                        />
                      ) : (
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/12">
                          <div className="h-full w-full bg-[#fa243c]/80" />
                        </div>
                      )}
                      <span className="text-[10px] text-white/50 tabular-nums w-10 text-right">
                        {durationMs > 0
                          ? formatPlaybackTime(durationMs)
                          : activeTrack?.duration || "LIVE"}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Persistent single iframe: hidden cleanly off-flow in Art mode so playback NEVER restarts */}
              <div
                className={cn(
                  open && !showVideoFrame
                    ? "pointer-events-none absolute -left-[9999px] top-0 h-px w-px overflow-hidden opacity-0"
                    : "overflow-hidden rounded-xl bg-black",
                )}
              >
                <iframe
                  ref={iframeRef}
                  key={playerEmbedUrl}
                  src={playerEmbedUrl}
                  title="YouTube Music Player"
                  tabIndex={open && showVideoFrame ? undefined : -1}
                  onLoad={onIframeLoad}
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  referrerPolicy="strict-origin-when-cross-origin"
                  className={
                    open && showVideoFrame
                      ? "h-[170px] w-full border-0"
                      : "h-[180px] w-full border-0"
                  }
                />
              </div>

              {/* SimpMusic Up Next Panel */}
              {open && activeTrack && dockPanel === "upnext" && (
                <div className="rounded-xl border border-white/12 bg-black/45 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-1 gap-2">
                    <span className="text-[11px] font-semibold text-white/80">
                      Up Next {autoPlayNext ? "· Autoplay On" : ""}
                    </span>
                    {upNextTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueue([activeTrack, ...upNextTracks]);
                          toast.success("Loaded Up Next radio into queue");
                        }}
                        className="text-[11px] font-semibold text-[#fa243c] hover:text-[#ff6b7f] cursor-pointer"
                      >
                        Load all to queue
                      </button>
                    )}
                  </div>
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-4 text-xs text-white/70 gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#fa243c]" />
                      <span>Loading related tracks…</span>
                    </div>
                  ) : detailsError ? (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                    >
                      <span>{detailsError}</span>
                      <button
                        type="button"
                        onClick={retryTrackDetails}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  ) : upNextTracks.length === 0 ? (
                    <p className="py-3 text-center text-xs text-white/70">
                      No related tracks returned for this item.
                    </p>
                  ) : (
                    <div className="max-h-[168px] overflow-y-auto space-y-1 pr-1 holo-scrollbar">
                      {upNextTracks.map((item) => {
                        const liked = isTrackLiked(item.id);
                        return (
                          <div
                            key={`next-${item.id}`}
                            className="flex w-full items-center gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 hover:border-white/20 hover:bg-white/[0.08]"
                          >
                            <button
                              type="button"
                              onClick={() => playTrack(item, [activeTrack, ...upNextTracks])}
                              className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                            >
                              {item.thumbnail ? (
                                <img
                                  src={item.thumbnail}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="h-8 w-8 rounded object-cover shrink-0 bg-black/40"
                                />
                              ) : (
                                <div className="flex h-8 w-8 items-center justify-center rounded bg-[#2c2c2e] shrink-0">
                                  <Music2 className="h-3.5 w-3.5 text-white/70" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[11.5px] font-semibold text-white">
                                  {item.title}
                                </p>
                                <p className="truncate text-[10px] text-white/70">{item.artist}</p>
                              </div>
                            </button>
                            {item.duration && (
                              <span className="text-[10px] text-white/70 tabular-nums shrink-0">
                                {item.duration}
                              </span>
                            )}
                            <ActionTooltip label={liked ? "Unlike track" : "Like track"}>
                              <button
                                type="button"
                                onClick={() => toggleLikeTrack(item)}
                                aria-label={liked ? `Unlike ${item.title}` : `Like ${item.title}`}
                                className={cn(
                                  "flex h-6 w-6 items-center justify-center rounded cursor-pointer shrink-0",
                                  liked ? "text-[#fa243c]" : "text-white/70 hover:text-[#fa243c]",
                                )}
                              >
                                <Heart className={cn("h-3 w-3", liked && "fill-current")} />
                              </button>
                            </ActionTooltip>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SimpMusic Synced Lyrics Panel */}
              {open && activeTrack && dockPanel === "lyrics" && (
                <div className="rounded-xl border border-white/12 bg-black/45 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold text-white/85">
                      Lyrics{lyricsData.synced.length > 0 ? " · Tap any line to jump" : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      {playbackTimeMs > 0 && (
                        <span className="text-[10px] text-[#ff6b7f] tabular-nums">
                          {formatPlaybackTime(playbackTimeMs)}
                        </span>
                      )}
                      {lyricsData.source !== "none" && (
                        <span className="text-[10px] text-white/70">
                          via {lyricsData.source === "ytmusic" ? "YouTube Music" : "LRCLIB"}
                        </span>
                      )}
                    </div>
                  </div>
                  {isLoadingDetails ? (
                    <div className="flex items-center justify-center py-4 text-xs text-white/70 gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#fa243c]" />
                      <span>Fetching lyrics…</span>
                    </div>
                  ) : detailsError ? (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                    >
                      <span>{detailsError}</span>
                      <button
                        type="button"
                        onClick={retryTrackDetails}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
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
                                ? "bg-[#fa243c]/20 text-white font-semibold"
                                : "text-white/75 hover:bg-white/8 hover:text-white",
                            )}
                          >
                            <span
                              className={cn(
                                "text-[10px] tabular-nums shrink-0 w-9",
                                isActive ? "text-[#ff6b7f] font-bold" : "text-white/65",
                              )}
                            >
                              {formatPlaybackTime(line.timeMs)}
                            </span>
                            <span className="leading-relaxed">{line.text}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : lyricsData.plain ? (
                    <div className="max-h-[180px] overflow-y-auto whitespace-pre-line text-xs leading-relaxed text-white/90 pr-1 holo-scrollbar">
                      {lyricsData.plain}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-xs text-white/70">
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
