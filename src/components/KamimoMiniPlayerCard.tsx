import { useState } from "react";
import {
  Disc3,
  FastForward,
  Headphones,
  ListMusic,
  Loader2,
  MessageSquareQuote,
  Minimize2,
  MoreHorizontal,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Rewind,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { formatPlaybackTime, useGlobalMusic } from "@/lib/musicContext";
import { cn } from "@/lib/utils";

interface KamimoMiniPlayerCardProps {
  variant?: "popup" | "headphone" | "tab";
  onMakePill?: () => void;
  onClose?: () => void;
  onOpenFull?: () => void;
  className?: string;
}

export function KamimoMiniPlayerCard({
  variant = "popup",
  onMakePill,
  onClose,
  onOpenFull,
  className,
}: KamimoMiniPlayerCardProps) {
  const {
    activeTrack,
    activeStreamUrl,
    activeAmbient,
    playerEmbedUrl,
    isYouTubeEmbed,
    hasAudio,
    isPlaying,
    isPaused,
    playbackTimeMs,
    durationMs,
    seekToMs,
    shuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    stepTrack,
    togglePlayPause,
    playQuickDefault,
    playTrack,
    volume,
    muted,
    setMasterVolume,
    toggleMute,
    upNextTracks,
    lyricsData,
    isLoadingDetails,
    detailsError,
    retryTrackDetails,
    openMusic,
    stopAll,
  } = useGlobalMusic();

  const [overlayMode, setOverlayMode] = useState<"none" | "lyrics" | "upnext">("none");
  const [volumeOpen, setVolumeOpen] = useState(false);

  const liked = activeTrack ? isTrackLiked(activeTrack.id) : false;
  const isTrackSeekable = isYouTubeEmbed && durationMs > 0;

  const handleOpenFull = (tabTarget?: "nowplaying" | "ytmusic") => {
    if (onOpenFull) {
      onOpenFull();
      return;
    }
    openMusic(tabTarget || (activeTrack ? "nowplaying" : "ytmusic"));
  };

  const titleText = activeTrack
    ? activeTrack.title
    : activeStreamUrl
      ? "External Focus Stream"
      : activeAmbient.size > 0
        ? `Ambient Soundscape (${activeAmbient.size})`
        : "KAMIMO Player";

  const subtitleText = activeTrack
    ? `${activeTrack.artist || "Artist"} — KAMIMO Player`
    : activeStreamUrl
      ? "Live Stream — KAMIMO Player"
      : activeAmbient.size > 0
        ? "Layered Focus Audio — KAMIMO Player"
        : "Study Beats & Soundscapes";

  return (
    <div
      role="region"
      aria-label="KAMIMO Player mini player"
      className={cn(
        "relative flex flex-col justify-between overflow-hidden rounded-[22px] bg-[#181414] text-white shadow-[0_24px_64px_rgba(0,0,0,0.82),0_0_0_1px_rgba(255,255,255,0.14)] select-none",
        variant === "tab"
          ? "w-full max-w-[332px] aspect-[1/0.98]"
          : "w-[min(306px,calc(100vw-1.5rem))] sm:w-[316px] aspect-[1/0.98]",
        className,
      )}
    >
      {/* Full-Bleed Album Artwork */}
      {activeTrack?.thumbnail ? (
        <img
          src={activeTrack.thumbnail}
          alt={activeTrack.title}
          referrerPolicy="no-referrer"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out",
            isPlaying ? "scale-100" : "scale-[1.03] opacity-90",
          )}
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_32%_24%,#5e2028_0%,#26181c_48%,#131114_100%)]">
          <div className="mb-14 flex flex-col items-center gap-2 opacity-90">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-black/35 shadow-2xl">
              <Disc3 className={cn("h-11 w-11 text-[#fa243c]", isPlaying && "animate-spin")} />
            </div>
          </div>
        </div>
      )}

      {/* Smooth Progressive Blur Fade from Mid-Artwork Down (Apple Music MiniPlayer aesthetic) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 backdrop-blur-xl"
        style={{
          maskImage: "linear-gradient(to bottom, transparent 18%, rgba(0,0,0,0.55) 45%, black 68%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 18%, rgba(0,0,0,0.55) 45%, black 68%)",
        }}
      />

      {/* Contrast Scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(12,10,12,0.36)_0%,rgba(12,10,12,0.06)_26%,rgba(14,11,13,0.62)_54%,rgba(10,9,11,0.93)_100%)]"
      />

      {/* Top Glass Header: Window Dots + Pill Switch on Left, Lyrics/Queue/Volume on Right */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-3.5 pt-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <ActionTooltip label={onClose ? "Close popup" : "Stop audio"}>
              <button
                type="button"
                onClick={() => {
                  if (onClose) onClose();
                  else stopAll();
                }}
                aria-label={onClose ? "Close KAMIMO Player popup" : "Stop KAMIMO Player"}
                className="h-3 w-3 rounded-full bg-white/35 hover:bg-[#ff5f57] transition-colors cursor-pointer"
              />
            </ActionTooltip>
            <ActionTooltip
              label={
                onMakePill ? "Convert to small pill" : "Switch to popup view to shrink into pill"
              }
            >
              <button
                type="button"
                onClick={() => {
                  if (onMakePill) onMakePill();
                }}
                disabled={!onMakePill}
                aria-label="Convert to small pill"
                title={onMakePill ? "Make pill" : "Switch to popup view to shrink into pill"}
                className={cn(
                  "h-3 w-3 rounded-full bg-white/35 transition-colors",
                  onMakePill
                    ? "hover:bg-[#febc2e] cursor-pointer"
                    : "opacity-60 cursor-not-allowed",
                )}
              />
            </ActionTooltip>
            <ActionTooltip label="Open full KAMIMO Player">
              <button
                type="button"
                onClick={() => handleOpenFull()}
                aria-label="Open full KAMIMO Player window"
                className="h-3 w-3 rounded-full bg-white/35 hover:bg-[#28c840] transition-colors cursor-pointer"
              />
            </ActionTooltip>
          </div>

          {onMakePill && (
            <button
              type="button"
              onClick={onMakePill}
              aria-label="Convert KAMIMO Player to small pill"
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/35 px-2 py-0.5 text-[10px] font-medium text-white/90 backdrop-blur-md hover:bg-black/60 hover:text-white transition-colors cursor-pointer"
            >
              <Minimize2 className="h-2.5 w-2.5" />
              <span>Pill</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {variant !== "tab" && (
            <div className="inline-flex items-center rounded-full border border-white/14 bg-black/35 p-0.5 backdrop-blur-xl">
              <ActionTooltip label={overlayMode === "lyrics" ? "Hide lyrics" : "Show lyrics"}>
                <button
                  type="button"
                  onClick={() => setOverlayMode((m) => (m === "lyrics" ? "none" : "lyrics"))}
                  aria-label="Toggle lyrics inside KAMIMO Player"
                  className={cn(
                    "flex h-6 w-7 items-center justify-center rounded-full transition-colors cursor-pointer",
                    overlayMode === "lyrics"
                      ? "bg-white/25 text-white"
                      : "text-white/80 hover:bg-white/12 hover:text-white",
                  )}
                >
                  <MessageSquareQuote className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
              <ActionTooltip label={overlayMode === "upnext" ? "Hide Up Next" : "Show Up Next"}>
                <button
                  type="button"
                  onClick={() => setOverlayMode((m) => (m === "upnext" ? "none" : "upnext"))}
                  aria-label="Toggle Up Next queue inside KAMIMO Player"
                  className={cn(
                    "flex h-6 w-7 items-center justify-center rounded-full transition-colors cursor-pointer",
                    overlayMode === "upnext"
                      ? "bg-white/25 text-white"
                      : "text-white/80 hover:bg-white/12 hover:text-white",
                  )}
                >
                  <ListMusic className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
            </div>
          )}

          <ActionTooltip label={volumeOpen ? "Hide volume slider" : "Volume"}>
            <button
              type="button"
              onClick={() => setVolumeOpen((v) => !v)}
              aria-label="Toggle volume control"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full border border-white/14 backdrop-blur-xl transition-colors cursor-pointer",
                volumeOpen || muted || volume === 0
                  ? "bg-black/60 text-white"
                  : "bg-black/35 text-white/85 hover:bg-black/55 hover:text-white",
              )}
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

      {/* Inline Frosted Volume Popover */}
      {volumeOpen && (
        <div className="relative z-30 mx-3.5 mt-1.5 flex items-center gap-2 rounded-full border border-white/16 bg-black/75 px-3 py-1.5 backdrop-blur-2xl shadow-xl">
          <ActionTooltip label={muted ? "Unmute" : "Mute"}>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"}
              className="text-white/85 hover:text-white cursor-pointer shrink-0"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5 text-[#fa243c]" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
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
            className="flex-1 [&_[data-slot=slider-track]]:h-[3px] [&_[data-slot=slider-track]]:bg-white/25 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:h-2.5 [&_[data-slot=slider-thumb]]:w-2.5"
          />
          <ActionTooltip label="Close volume slider">
            <button
              type="button"
              onClick={() => setVolumeOpen(false)}
              aria-label="Close volume slider"
              className="text-white/75 hover:text-white cursor-pointer shrink-0"
            >
              <X className="h-3 w-3" />
            </button>
          </ActionTooltip>
        </div>
      )}

      {/* Inline Frosted Lyrics or Up Next Overlay inside the Card */}
      {overlayMode !== "none" && variant !== "tab" && (
        <div className="relative z-20 mx-3 my-2 flex-1 min-h-0 flex flex-col rounded-2xl border border-white/14 bg-black/72 p-2.5 backdrop-blur-2xl overflow-hidden">
          <div className="flex items-center justify-between pb-1.5 border-b border-white/10 shrink-0">
            <span className="text-[11px] font-semibold text-white/90">
              {overlayMode === "lyrics" ? "Lyrics · KAMIMO Player" : "Up Next · KAMIMO Player"}
            </span>
            <ActionTooltip label="Close panel">
              <button
                type="button"
                onClick={() => setOverlayMode("none")}
                aria-label="Close panel"
                className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </ActionTooltip>
          </div>
          <div className="mt-1.5 flex-1 min-h-0 overflow-y-auto pr-1 holo-scrollbar space-y-1">
            {isLoadingDetails ? (
              <div className="flex items-center justify-center py-6 gap-2 text-xs text-white/75">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#fa243c]" />
                <span>Loading…</span>
              </div>
            ) : detailsError && activeTrack && activeTrack.type !== "playlist" ? (
              <div
                role="alert"
                className="my-2 flex flex-col items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-center"
              >
                <p className="text-[11px] text-amber-100">{detailsError}</p>
                <button
                  type="button"
                  onClick={retryTrackDetails}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              </div>
            ) : overlayMode === "lyrics" ? (
              lyricsData.synced.length > 0 ? (
                lyricsData.synced.map((line, i) => (
                  <button
                    key={`card-lyr-${i}`}
                    type="button"
                    onClick={() => seekToMs(line.timeMs)}
                    className="flex w-full items-baseline gap-2 rounded-md px-1.5 py-0.5 text-left text-[11px] text-white/85 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <span className="text-[9.5px] text-white/70 tabular-nums shrink-0">
                      {formatPlaybackTime(line.timeMs)}
                    </span>
                    <span className="leading-snug">{line.text}</span>
                  </button>
                ))
              ) : lyricsData.plain ? (
                <p className="whitespace-pre-line text-[11px] leading-relaxed text-white/85">
                  {lyricsData.plain}
                </p>
              ) : (
                <p className="py-6 text-center text-[11px] text-white/75">
                  No lyrics available for this track.
                </p>
              )
            ) : upNextTracks.length > 0 ? (
              upNextTracks.map((item) => (
                <button
                  key={`card-next-${item.id}`}
                  type="button"
                  onClick={() => {
                    if (activeTrack) {
                      playTrack(item, [activeTrack, ...upNextTracks]);
                    } else {
                      playTrack(item, upNextTracks);
                    }
                    setOverlayMode("none");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-white/10 cursor-pointer"
                >
                  {item.thumbnail ? (
                    <img
                      src={item.thumbnail}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 rounded object-cover shrink-0"
                    />
                  ) : (
                    <div className="flex h-7 w-7 items-center justify-center rounded bg-white/10 shrink-0">
                      <Music2 className="h-3 w-3 text-white/70" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-white">{item.title}</p>
                    <p className="truncate text-[9.5px] text-white/75">{item.artist}</p>
                  </div>
                </button>
              ))
            ) : (
              <p className="py-6 text-center text-[11px] text-white/75">
                Up Next tracks appear once a song starts.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Idle Quick-Start Prompt when opened from Headphones before audio starts */}
      {!hasAudio && overlayMode === "none" && (
        <div className="relative z-10 mx-3.5 my-auto flex flex-col items-center gap-2 rounded-2xl border border-white/12 bg-black/45 p-3 text-center backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white/90">
            <Headphones className="h-3.5 w-3.5 text-[#fa243c]" />
            <span>KAMIMO Player</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={playQuickDefault}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#181414] hover:bg-[#fa243c] hover:text-white transition-colors cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Play Radio</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenFull("ytmusic")}
              className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <span>Browse</span>
            </button>
          </div>
        </div>
      )}

      {/* Lower Blurred-Glass Apple Music Info + Scrubber + 5-Button Transport */}
      <div className="relative z-20 mt-auto px-3.5 pb-3 pt-2 space-y-2.5">
        {/* Track Metadata + Circular Star & More Actions */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-bold leading-tight tracking-tight text-white drop-shadow-xs">
              {titleText}
            </p>
            <p className="truncate text-[11.5px] font-medium text-white/75 leading-tight mt-0.5">
              {subtitleText}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeTrack && (
              <ActionTooltip label={liked ? "Remove star from track" : "Star track"}>
                <button
                  type="button"
                  onClick={() => toggleLikeTrack(activeTrack)}
                  aria-label={liked ? "Remove star from track" : "Star track"}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-colors cursor-pointer",
                    liked
                      ? "bg-white/24 text-[#fbbf24]"
                      : "bg-white/14 text-white/85 hover:bg-white/24 hover:text-white",
                  )}
                >
                  <Star className={cn("h-3.5 w-3.5", liked && "fill-current")} />
                </button>
              </ActionTooltip>
            )}
            <ActionTooltip label="Browse & more in KAMIMO Player">
              <button
                type="button"
                onClick={() => handleOpenFull("ytmusic")}
                aria-label="More options in KAMIMO Player"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white/14 text-white/85 backdrop-blur-md hover:bg-white/24 hover:text-white transition-colors cursor-pointer"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </ActionTooltip>
          </div>
        </div>

        {/* Hairline Progress Scrubber + Elapsed / Remaining Timestamps */}
        <div className="space-y-1">
          {isTrackSeekable ? (
            <Slider
              aria-label="Seek track in KAMIMO Player"
              value={[Math.min(durationMs, playbackTimeMs)]}
              min={0}
              max={durationMs}
              step={1000}
              onValueChange={(vals) => {
                const target = vals[0];
                if (typeof target === "number") seekToMs(target);
              }}
              className="[&_[data-slot=slider-track]]:h-[3px] [&_[data-slot=slider-track]]:bg-white/25 [&_[data-slot=slider-range]]:bg-white [&_[data-slot=slider-thumb]]:h-2.5 [&_[data-slot=slider-thumb]]:w-2.5 [&_[data-slot=slider-thumb]]:bg-white [&_[data-slot=slider-thumb]]:border-white"
            />
          ) : (
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/22">
              <div
                className={cn(
                  "h-full rounded-full bg-white/85 transition-all",
                  isPlaying ? "w-full" : "w-1/3 opacity-60",
                )}
              />
            </div>
          )}

          <div className="flex items-center justify-between text-[10px] font-medium text-white/75 tabular-nums">
            <span>{formatPlaybackTime(playbackTimeMs)}</span>
            <span>
              {durationMs > 0
                ? `-${formatPlaybackTime(Math.max(0, durationMs - playbackTimeMs))}`
                : activeTrack?.duration || (hasAudio ? "LIVE" : "0:00")}
            </span>
          </div>
        </div>

        {/* Bottom 5-Icon Transport Controls: Shuffle | << | Pause/Play | >> | Repeat */}
        <div className="flex items-center justify-between px-1 pt-0.5">
          <ActionTooltip label={shuffle ? "Disable shuffle" : "Enable shuffle"}>
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label={shuffle ? "Disable shuffle" : "Enable shuffle"}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                shuffle ? "text-[#fa243c]" : "text-white/75 hover:text-white",
              )}
            >
              <Shuffle className="h-4 w-4" />
            </button>
          </ActionTooltip>

          <ActionTooltip label="Previous track">
            <button
              type="button"
              onClick={() => stepTrack(-1)}
              aria-label="Previous track"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/12 transition-colors cursor-pointer"
            >
              <Rewind className="h-5 w-5 fill-current" />
            </button>
          </ActionTooltip>

          <ActionTooltip label={isPaused || !hasAudio ? "Play" : "Pause"}>
            <button
              type="button"
              onClick={playerEmbedUrl && !isYouTubeEmbed ? () => handleOpenFull() : togglePlayPause}
              aria-label={isPaused || !hasAudio ? "Play" : "Pause"}
              className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:scale-110 transition-transform cursor-pointer"
            >
              {isPaused || !playerEmbedUrl ? (
                <Play className="h-6 w-6 fill-current ml-0.5" />
              ) : (
                <Pause className="h-6 w-6 fill-current" />
              )}
            </button>
          </ActionTooltip>

          <ActionTooltip label="Next track">
            <button
              type="button"
              onClick={() => stepTrack(1)}
              aria-label="Next track"
              className="flex h-9 w-9 items-center justify-center rounded-full text-white hover:bg-white/12 transition-colors cursor-pointer"
            >
              <FastForward className="h-5 w-5 fill-current" />
            </button>
          </ActionTooltip>

          <ActionTooltip label={`Repeat: ${repeatMode}`}>
            <button
              type="button"
              onClick={cycleRepeatMode}
              aria-label={`Repeat mode: ${repeatMode}`}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                repeatMode !== "off" ? "text-[#fa243c]" : "text-white/75 hover:text-white",
              )}
            >
              {repeatMode === "one" ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </ActionTooltip>
        </div>
      </div>
    </div>
  );
}
