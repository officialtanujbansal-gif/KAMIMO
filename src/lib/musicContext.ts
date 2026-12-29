import { createContext, useContext } from "react";
import { CloudRain, Coffee, Disc3, Headphones, Library, Radio, Waves, Wind } from "lucide-react";
import { soundscapes } from "@/lib/ambientSoundscapes";

export type AmbientId =
  "rain" | "library" | "white_noise" | "waves" | "cafe" | "vinyl" | "brown" | "binaural";

export type MusicModalTab = "nowplaying" | "ytmusic" | "ambient" | "streams";
export type MusicFilter = "songs" | "videos" | "playlists" | "liked";
export type RepeatMode = "off" | "all" | "one";
export type PlayerVisualMode = "art" | "video";

export function parseDurationToMs(durationStr?: string): number {
  const clean = (durationStr || "").trim();
  if (!clean || clean.toUpperCase() === "LIVE") return 0;
  const parts = clean.split(":").map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) {
    return (parts[0]! * 60 + parts[1]!) * 1000;
  }
  if (parts.length === 3) {
    return (parts[0]! * 3600 + parts[1]! * 60 + parts[2]!) * 1000;
  }
  return 0;
}

export function formatPlaybackTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: string;
  thumbnail: string;
  type: "song" | "video" | "playlist";
  url: string;
};

export type SyncedLyricLine = {
  timeMs: number;
  text: string;
};

export type TrackLyricsState = {
  source: "ytmusic" | "lrclib" | "none";
  plain: string;
  synced: SyncedLyricLine[];
};

export const AMBIENT_TRACKS: Array<{
  id: AmbientId;
  label: string;
  desc: string;
  icon: typeof CloudRain;
  toggle: (vol: number) => boolean;
}> = [
  {
    id: "rain",
    label: "Rainstorm",
    desc: "Soft window rain",
    icon: CloudRain,
    toggle: (v) => soundscapes.toggleRain(v),
  },
  {
    id: "library",
    label: "Study Hall",
    desc: "Warm quiet hush",
    icon: Library,
    toggle: (v) => soundscapes.toggleLibrary(v),
  },
  {
    id: "cafe",
    label: "Late Cafe",
    desc: "Low room murmur",
    icon: Coffee,
    toggle: (v) => soundscapes.toggleCafe(v),
  },
  {
    id: "vinyl",
    label: "Vinyl Crackle",
    desc: "Cozy analog warmth",
    icon: Disc3,
    toggle: (v) => soundscapes.toggleVinyl(v),
  },
  {
    id: "waves",
    label: "Ocean Waves",
    desc: "Rolling gentle tide",
    icon: Waves,
    toggle: (v) => soundscapes.toggleWaves(v),
  },
  {
    id: "white_noise",
    label: "White Noise",
    desc: "Steady focus mask",
    icon: Wind,
    toggle: (v) => soundscapes.toggleWhiteNoise(v),
  },
  {
    id: "brown",
    label: "Brown Noise",
    desc: "Deep soft rumble",
    icon: Radio,
    toggle: (v) => soundscapes.toggleBrownNoise(v),
  },
  {
    id: "binaural",
    label: "Binaural Drone",
    desc: "Gentle focus tone",
    icon: Headphones,
    toggle: (v) => soundscapes.toggleBinauralDrone(v),
  },
];

export const FALLBACK_TRACKS: MusicTrack[] = [
  {
    id: "jfKfPfyJRdk",
    title: "lofi hip hop radio — beats to relax/study to",
    artist: "Lofi Girl",
    album: "Live Study Radio",
    duration: "LIVE",
    thumbnail: "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
    type: "song",
    url: "https://music.youtube.com/watch?v=jfKfPfyJRdk",
  },
  {
    id: "4xDzrJKXOOY",
    title: "synthwave radio — beats to chill/game to",
    artist: "Lofi Girl",
    album: "Night Coding",
    duration: "LIVE",
    thumbnail: "https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg",
    type: "song",
    url: "https://music.youtube.com/watch?v=4xDzrJKXOOY",
  },
  {
    id: "rUxyKA_-grg",
    title: "lofi hip hop radio — beats to sleep/chill to",
    artist: "Lofi Girl",
    album: "Late Night",
    duration: "LIVE",
    thumbnail: "https://i.ytimg.com/vi/rUxyKA_-grg/hqdefault.jpg",
    type: "song",
    url: "https://music.youtube.com/watch?v=rUxyKA_-grg",
  },
  {
    id: "lTRiuFIWV54",
    title: "1 A.M Study Session [lofi hip hop]",
    artist: "Lofi Girl",
    album: "Study Sessions",
    duration: "1:01:14",
    thumbnail: "https://i.ytimg.com/vi/lTRiuFIWV54/hqdefault.jpg",
    type: "song",
    url: "https://music.youtube.com/watch?v=lTRiuFIWV54",
  },
];

export interface GlobalMusicContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  openMusic: (initialTab?: MusicModalTab) => void;
  miniExpanded: boolean;
  setMiniExpanded: (next: boolean | ((prev: boolean) => boolean)) => void;
  pinAsPill: () => void;
  toggleCornerPopup: () => void;
  tab: MusicModalTab;
  setTab: (next: MusicModalTab) => void;
  activeAmbient: Set<AmbientId>;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  toggleShuffle: () => void;
  repeatMode: RepeatMode;
  cycleRepeatMode: () => void;
  likedTracks: MusicTrack[];
  isTrackLiked: (trackId: string) => boolean;
  toggleLikeTrack: (track: MusicTrack) => void;
  playerVisualMode: PlayerVisualMode;
  setPlayerVisualMode: (next: PlayerVisualMode) => void;
  searchQuery: string;
  setSearchQuery: (next: string) => void;
  filter: MusicFilter;
  setFilter: (next: MusicFilter) => void;
  results: MusicTrack[];
  sourceLabel: "ytmusic" | "youtube" | "curated";
  isSearching: boolean;
  searchError: string | null;
  activeTrack: MusicTrack | null;
  queue: MusicTrack[];
  setQueue: (list: MusicTrack[]) => void;
  activeStreamUrl: string | null;
  customUrl: string;
  setCustomUrl: (next: string) => void;
  dockPanel: "none" | "upnext" | "lyrics";
  setDockPanel: (
    next:
      | "none"
      | "upnext"
      | "lyrics"
      | ((prev: "none" | "upnext" | "lyrics") => "none" | "upnext" | "lyrics"),
  ) => void;
  upNextTracks: MusicTrack[];
  lyricsData: TrackLyricsState;
  isLoadingDetails: boolean;
  detailsError: string | null;
  playerEmbedUrl: string | null;
  isYouTubeEmbed: boolean;
  isPaused: boolean;
  hasAudio: boolean;
  isPlaying: boolean;
  autoPlayNext: boolean;
  setAutoPlayNext: (next: boolean | ((prev: boolean) => boolean)) => void;
  playbackTimeMs: number;
  durationMs: number;
  seekToMs: (ms: number) => void;
  seekByMs: (deltaMs: number) => void;
  runSearch: (q: string, nextFilter: MusicFilter) => Promise<void>;
  retrySearch: () => void;
  retryTrackDetails: () => void;
  playTrack: (track: MusicTrack, list?: MusicTrack[]) => void;
  playQuickDefault: () => void;
  stepTrack: (delta: number) => void;
  togglePlayPause: () => void;
  selectStreamPreset: (embedUrl: string | null) => void;
  submitCustomStream: (raw: string) => boolean;
  toggleAmbient: (track: (typeof AMBIENT_TRACKS)[number]) => void;
  setMasterVolume: (vals: number[]) => void;
  toggleMute: () => void;
  stopAll: () => void;
}

export const GlobalMusicContext = createContext<GlobalMusicContextValue | null>(null);

export function useGlobalMusic(): GlobalMusicContextValue {
  const ctx = useContext(GlobalMusicContext);
  if (!ctx) {
    throw new Error("useGlobalMusic must be used inside GlobalMusicProvider");
  }
  return ctx;
}
