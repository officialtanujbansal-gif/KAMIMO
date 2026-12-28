import { getActiveUserId } from "@/lib/userPrivateState";

export type SavedVideoResume = {
  seconds: number;
  duration: number;
  updatedAt: number;
};

const MAX_ENTRIES = 300;
const MIN_SAVE_SECONDS = 2;

function storageKey(): string {
  return `kamimo_video_resume_${getActiveUserId()}`;
}

function readMap(): Record<string, SavedVideoResume> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, SavedVideoResume>;
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, SavedVideoResume>): void {
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_ENTRIES) {
      entries.sort((a, b) => (b[1]?.updatedAt ?? 0) - (a[1]?.updatedAt ?? 0));
      const trimmed = Object.fromEntries(entries.slice(0, MAX_ENTRIES));
      window.localStorage.setItem(storageKey(), JSON.stringify(trimmed));
      return;
    }
    window.localStorage.setItem(storageKey(), JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Returns the saved timestamp (in whole seconds) for a video entry or YouTube video ID.
 * Prefers the specific entry key (`materialId::entryId`) and falls back to `yt:${videoId}`.
 */
export function getSavedVideoPosition(key: string, videoId?: string | null): number {
  const map = readMap();
  const specific = key ? map[key] : undefined;
  if (specific && typeof specific.seconds === "number" && specific.seconds >= MIN_SAVE_SECONDS) {
    return Math.floor(specific.seconds);
  }
  if (videoId) {
    const byVideo = map[`yt:${videoId}`];
    if (byVideo && typeof byVideo.seconds === "number" && byVideo.seconds >= MIN_SAVE_SECONDS) {
      return Math.floor(byVideo.seconds);
    }
  }
  return 0;
}

/**
 * Synchronously persists the playback position to localStorage so closing a tab,
 * leaving a page, or unmounting the player never drops the latest second.
 * If the video reached the end (>= 97% or within 5s of end), clears the saved spot.
 */
export function saveVideoPosition(
  key: string,
  seconds: number,
  duration?: number,
  videoId?: string | null,
): void {
  if (!Number.isFinite(seconds) || seconds < 0) return;

  const isFinished =
    typeof duration === "number" &&
    duration > 10 &&
    (seconds / duration >= 0.97 || duration - seconds <= 5);

  const map = readMap();
  const now = Date.now();

  if (isFinished) {
    if (key) delete map[key];
    if (videoId) delete map[`yt:${videoId}`];
    writeMap(map);
    return;
  }

  const floored = Math.floor(seconds);
  if (floored < MIN_SAVE_SECONDS) return;

  const record: SavedVideoResume = {
    seconds: floored,
    duration: typeof duration === "number" && duration > 0 ? Math.floor(duration) : 0,
    updatedAt: now,
  };

  if (key) map[key] = record;
  if (videoId) map[`yt:${videoId}`] = record;
  writeMap(map);
}

/**
 * Clears the saved resume timestamp for a video (e.g., when clicking Restart or marking finished).
 */
export function clearVideoPosition(key: string, videoId?: string | null): void {
  const map = readMap();
  let changed = false;
  if (key && key in map) {
    delete map[key];
    changed = true;
  }
  if (videoId && `yt:${videoId}` in map) {
    delete map[`yt:${videoId}`];
    changed = true;
  }
  if (changed) writeMap(map);
}
