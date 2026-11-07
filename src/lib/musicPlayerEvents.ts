export const OPEN_MUSIC_PLAYER_EVENT = "atheneum-open-music-player";

export function openMusicPlayer() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_MUSIC_PLAYER_EVENT));
  }
}

export type MusicPlatform = "spotify" | "youtube" | "apple" | "amazon" | "ambient";

export interface StudyStation {
  id: string;
  title: string;
  creator: string;
  platform: MusicPlatform;
  url: string;
  embedUrl?: string;
  badge: string;
  icon: string;
  color: string;
}

export const PRESET_STATIONS: StudyStation[] = [
  {
    id: "spotify-lofi",
    title: "Lofi Beats to Study & Relax",
    creator: "Lofi Girl / ChilledCow",
    platform: "spotify",
    url: "https://open.spotify.com/playlist/0vvXsWCC9xrXsKd4FyS8kM",
    embedUrl:
      "https://open.spotify.com/embed/playlist/0vvXsWCC9xrXsKd4FyS8kM?utm_source=generator&theme=0",
    badge: "SPOTIFY LO-FI",
    icon: "🟢",
    color: "#1db954",
  },
  {
    id: "yt-ambient-focus",
    title: "Deep Focus Academic Flow (Synth & Piano)",
    creator: "Atheneum Curated",
    platform: "youtube",
    url: "https://music.youtube.com/watch?v=jfKfPfyJRdk",
    embedUrl: "https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?autoplay=1&enablejsapi=1",
    badge: "YT MUSIC",
    icon: "🔴",
    color: "#ff0000",
  },
  {
    id: "apple-classical-study",
    title: "Classical Study Essentials",
    creator: "Apple Music Classical",
    platform: "apple",
    url: "https://music.apple.com/us/playlist/classical-focus/pl.801bc473fc34426b885ae068a0ba7367",
    embedUrl:
      "https://embed.music.apple.com/us/playlist/classical-focus/pl.801bc473fc34426b885ae068a0ba7367",
    badge: "APPLE MUSIC",
    icon: "🍎",
    color: "#fa243c",
  },
  {
    id: "amazon-chill-focus",
    title: "Brain Food Instrumental Beats",
    creator: "Amazon Music",
    platform: "amazon",
    url: "https://music.amazon.com/playlists/B07DYPPPY5",
    embedUrl: "https://music.amazon.com/embed/B07DYPPPY5",
    badge: "AMAZON MUSIC",
    icon: "📦",
    color: "#00a8e1",
  },
  {
    id: "yt-cyber-ambient",
    title: "Blade Runner Cyberpunk Lore & Coding",
    creator: "Deep Space Lore",
    platform: "youtube",
    url: "https://www.youtube.com/watch?v=sDXv4l2F6m0",
    embedUrl: "https://www.youtube-nocookie.com/embed/sDXv4l2F6m0?autoplay=1&enablejsapi=1",
    badge: "CYBER AMBIENT",
    icon: "👾",
    color: "#a855f7",
  },
];

/** Convert raw music link to appropriate embed link when possible */
export function normalizeMusicUrl(
  rawUrl: string,
  platform: MusicPlatform,
): { embedUrl: string; directUrl: string } {
  const url = rawUrl.trim();
  if (!url) return { embedUrl: "", directUrl: "" };

  if (platform === "spotify" || url.includes("spotify.com")) {
    // Spotify playlist or track embed conversion
    const clean = url.split("?")[0];
    const match = clean.match(/open\.spotify\.com\/(track|playlist|album|artist)\/([a-zA-Z0-9]+)/);
    if (match) {
      const type = match[1];
      const id = match[2];
      return {
        embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
        directUrl: url,
      };
    }
  }

  if (platform === "youtube" || url.includes("youtube.com") || url.includes("youtu.be")) {
    let videoId = "";
    if (url.includes("youtu.be/")) {
      videoId = url.split("youtu.be/")[1]?.split("?")[0] || "";
    } else if (url.includes("watch?v=")) {
      videoId = url.split("watch?v=")[1]?.split("&")[0] || "";
    } else if (url.includes("embed/")) {
      videoId = url.split("embed/")[1]?.split("?")[0] || "";
    }
    if (videoId) {
      return {
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&enablejsapi=1`,
        directUrl: url,
      };
    }
  }

  if (platform === "apple" || url.includes("music.apple.com")) {
    if (!url.includes("embed.music.apple.com")) {
      return {
        embedUrl: url.replace("https://music.apple.com", "https://embed.music.apple.com"),
        directUrl: url,
      };
    }
  }

  return { embedUrl: url, directUrl: url };
}
