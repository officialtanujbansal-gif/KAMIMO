import { createContext } from "react";
import type { FocusPlaylist, SpotifyConnectionStatus } from "./focusMusic.functions";

export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  loadVideoById: (id: string) => void;
}

export interface SoundCloudWidgetInstance {
  play: () => void;
  pause: () => void;
  setVolume: (vol: number) => void;
}

export interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  resume: () => Promise<void>;
  pause: () => Promise<void>;
  setVolume: (vol: number) => Promise<void>;
}

export interface FocusMusicContextType {
  // Master toggle
  enabled: boolean;
  setEnabled: (val: boolean) => void;

  // Playback state
  isPlaying: boolean;
  volume: number; // 0 - 100
  isMuted: boolean;
  isCollapsed: boolean;
  wasPausedByLecture: boolean;
  lectureTitle: string | null;

  // Active track / playlist
  activePlaylist: FocusPlaylist | null;
  playlists: FocusPlaylist[];
  activeSoundPreset: "rain" | "library" | "white_noise" | null;

  // Connectors status
  spotifyStatus: SpotifyConnectionStatus | null;
  youtubeUrl: string;
  soundcloudUrl: string;
  spotifyUrl: string;

  // Actions
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  resumeMusic: () => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleCollapse: () => void;
  selectPlaylist: (playlist: FocusPlaylist) => void;
  selectAmbientSound: (preset: "rain" | "library" | "white_noise") => void;
  addPlaylist: (
    name: string,
    provider: FocusPlaylist["provider"],
    url: string,
    isDefault?: boolean,
  ) => Promise<void>;
  removePlaylist: (id: string) => Promise<void>;
  markDefaultPlaylist: (id: string) => Promise<void>;
  refreshPlaylists: () => Promise<void>;
  refreshSpotifyStatus: () => Promise<void>;
  updateConnectorUrls: (urls: {
    youtube?: string;
    soundcloud?: string;
    spotify?: string;
  }) => Promise<void>;
}

export const FocusMusicContext = createContext<FocusMusicContextType | null>(null);
