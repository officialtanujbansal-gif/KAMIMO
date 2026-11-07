/**
 * Atheneum Session Telemetry & Page Marks System
 * Tracks live video timestamps, playlist video indices, and document reading page marks.
 */

import { getActiveUserId } from "@/lib/userPrivateState";

export interface VideoSessionState {
  subjectId: string;
  subjectName: string;
  materialId?: string;
  videoId: string;
  videoTitle: string;
  playlistId?: string;
  playlistIndex?: number;
  currentTime: number; // in seconds
  duration: number; // in seconds
  progressPercent: number;
  isPlaying: boolean;
  timestamp: number; // Date.now()
  userId?: string;
}

export interface DocumentSessionState {
  subjectId?: string;
  subjectName?: string;
  documentId?: string;
  documentTitle: string;
  currentPage: number;
  totalPages: number;
  timestamp: number; // Date.now()
  userId?: string;
}

export interface LastSessionMarker {
  subjectId: string;
  subjectName: string;
  userId?: string;
  video?: {
    videoId: string;
    videoTitle: string;
    playlistIndex?: number;
    currentTime: number;
    duration: number;
    progressPercent: number;
  };
  document?: {
    documentTitle: string;
    currentPage: number;
    totalPages: number;
  };
  endedAt: string;
  timestamp: number;
}

const TELEMETRY_VIDEO_EVENT = "atheneum:telemetry:video";
const TELEMETRY_DOC_EVENT = "atheneum:telemetry:doc";
const TELEMETRY_SEEK_EVENT = "atheneum:telemetry:seek";

// In-memory latest state cache keyed by `${userId}:${subjectId}`
const latestVideoState: Record<string, VideoSessionState> = {};
const latestGlobalVideoStateByUser: Record<string, VideoSessionState> = {};
const latestDocStateByUser: Record<string, DocumentSessionState> = {};

// Format seconds into MM:SS or HH:MM:SS
export function formatTime(totalSeconds: number): string {
  if (isNaN(totalSeconds) || totalSeconds < 0) return "00:00";
  const s = Math.floor(totalSeconds);
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/**
 * Update video playback telemetry (Isolated per user)
 */
export function updateVideoTelemetry(
  data: Partial<VideoSessionState> & { subjectId: string; videoId: string },
) {
  const uid = data.userId || getActiveUserId();
  const cacheKey = `${uid}:${data.subjectId}`;
  const existing: Partial<VideoSessionState> = latestVideoState[cacheKey] || {};
  const updated: VideoSessionState = {
    subjectId: data.subjectId,
    subjectName: data.subjectName || existing.subjectName || "Study Subject",
    materialId: data.materialId ?? existing.materialId,
    videoId: data.videoId,
    videoTitle: data.videoTitle || existing.videoTitle || "Lecture Video",
    playlistId: data.playlistId ?? existing.playlistId,
    playlistIndex: data.playlistIndex ?? existing.playlistIndex ?? 0,
    currentTime:
      typeof data.currentTime === "number" ? data.currentTime : existing.currentTime || 0,
    duration: typeof data.duration === "number" ? data.duration : existing.duration || 0,
    progressPercent:
      typeof data.progressPercent === "number"
        ? data.progressPercent
        : data.duration && data.duration > 0 && typeof data.currentTime === "number"
          ? Math.min(100, Math.round((data.currentTime / data.duration) * 100))
          : existing.progressPercent || 0,
    isPlaying: typeof data.isPlaying === "boolean" ? data.isPlaying : existing.isPlaying || false,
    timestamp: Date.now(),
    userId: uid,
  };

  latestVideoState[cacheKey] = updated;
  latestGlobalVideoStateByUser[uid] = updated;

  // Persist to localStorage scoped by user
  try {
    localStorage.setItem(
      `atheneum_session_telemetry_${uid}_${data.subjectId}`,
      JSON.stringify(updated),
    );
    localStorage.setItem(`atheneum_latest_video_session_${uid}`, JSON.stringify(updated));
  } catch {
    // Ignore localStorage write error
  }

  // Dispatch event for reactive UI
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TELEMETRY_VIDEO_EVENT, { detail: updated }));
  }
}

/**
 * Update document reading session page mark (Isolated per user)
 */
export function updateDocumentTelemetry(
  data: Partial<DocumentSessionState> & { documentTitle: string; currentPage: number },
) {
  const uid = data.userId || getActiveUserId();
  const updated: DocumentSessionState = {
    subjectId: data.subjectId,
    documentId: data.documentId,
    documentTitle: data.documentTitle,
    currentPage: data.currentPage,
    totalPages: data.totalPages || 1,
    timestamp: Date.now(),
    userId: uid,
  };

  latestDocStateByUser[uid] = updated;

  try {
    localStorage.setItem(`atheneum_latest_doc_session_${uid}`, JSON.stringify(updated));
    if (data.subjectId) {
      localStorage.setItem(
        `atheneum_doc_telemetry_${uid}_${data.subjectId}`,
        JSON.stringify(updated),
      );
    }
  } catch {
    // Ignore localStorage write error
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TELEMETRY_DOC_EVENT, { detail: updated }));
  }
}

/**
 * Get the current or persisted video telemetry for a subject (Scoped by user)
 */
export function getVideoTelemetry(subjectId?: string, userId?: string): VideoSessionState | null {
  const uid = userId || getActiveUserId();
  const cacheKey = subjectId ? `${uid}:${subjectId}` : null;
  if (cacheKey && latestVideoState[cacheKey]) {
    return latestVideoState[cacheKey];
  }
  if (!subjectId && latestGlobalVideoStateByUser[uid]) {
    return latestGlobalVideoStateByUser[uid];
  }

  try {
    const key = subjectId
      ? `atheneum_session_telemetry_${uid}_${subjectId}`
      : `atheneum_latest_video_session_${uid}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as VideoSessionState;
      if (cacheKey) latestVideoState[cacheKey] = parsed;
      else latestGlobalVideoStateByUser[uid] = parsed;
      return parsed;
    }
  } catch {
    // Ignore parse error
  }

  return null;
}

/**
 * Get the current or persisted document telemetry (Scoped by user)
 */
export function getDocumentTelemetry(
  subjectId?: string,
  userId?: string,
): DocumentSessionState | null {
  const uid = userId || getActiveUserId();
  if (latestDocStateByUser[uid]) return latestDocStateByUser[uid];

  try {
    const key = subjectId
      ? `atheneum_doc_telemetry_${uid}_${subjectId}`
      : `atheneum_latest_doc_session_${uid}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as DocumentSessionState;
      latestDocStateByUser[uid] = parsed;
      return parsed;
    }
  } catch {
    // Ignore parse error
  }

  return null;
}

/**
 * Save a dedicated session endpoint mark (Scoped by user)
 */
export function recordSessionEndMarker(
  subjectId: string,
  subjectName: string,
  userId?: string,
): LastSessionMarker {
  const uid = userId || getActiveUserId();
  const vid = getVideoTelemetry(subjectId, uid);
  const doc = getDocumentTelemetry(subjectId, uid);

  const marker: LastSessionMarker = {
    subjectId,
    subjectName,
    userId: uid,
    video: vid
      ? {
          videoId: vid.videoId,
          videoTitle: vid.videoTitle,
          playlistIndex: vid.playlistIndex,
          currentTime: vid.currentTime,
          duration: vid.duration,
          progressPercent: vid.progressPercent,
        }
      : undefined,
    document: doc
      ? {
          documentTitle: doc.documentTitle,
          currentPage: doc.currentPage,
          totalPages: doc.totalPages,
        }
      : undefined,
    endedAt: new Date().toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    timestamp: Date.now(),
  };

  try {
    localStorage.setItem(
      `atheneum_last_session_marker_${uid}_${subjectId}`,
      JSON.stringify(marker),
    );
    localStorage.setItem(`atheneum_latest_session_marker_${uid}`, JSON.stringify(marker));
  } catch {
    // Ignore localStorage write error
  }

  return marker;
}

export function getLastSessionMarker(
  subjectId?: string,
  userId?: string,
): LastSessionMarker | null {
  const uid = userId || getActiveUserId();
  try {
    const key = subjectId
      ? `atheneum_last_session_marker_${uid}_${subjectId}`
      : `atheneum_latest_session_marker_${uid}`;
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as LastSessionMarker;
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

/**
 * Request seeking the video player to a given timestamp and/or playlist video
 */
export function seekToVideoSession(detail: {
  seconds: number;
  videoId?: string;
  playlistIndex?: number;
  autoPlay?: boolean;
}) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(TELEMETRY_SEEK_EVENT, { detail }));
  }
}

/**
 * Subscribe to video telemetry changes
 */
export function onVideoTelemetryChange(callback: (state: VideoSessionState) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<VideoSessionState>;
    if (custom.detail) callback(custom.detail);
  };
  window.addEventListener(TELEMETRY_VIDEO_EVENT, handler);
  return () => window.removeEventListener(TELEMETRY_VIDEO_EVENT, handler);
}

/**
 * Subscribe to document page mark changes
 */
export function onDocumentTelemetryChange(
  callback: (state: DocumentSessionState) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<DocumentSessionState>;
    if (custom.detail) callback(custom.detail);
  };
  window.addEventListener(TELEMETRY_DOC_EVENT, handler);
  return () => window.removeEventListener(TELEMETRY_DOC_EVENT, handler);
}

/**
 * Subscribe to seek requests
 */
export function onSeekRequest(
  callback: (detail: {
    seconds: number;
    videoId?: string;
    playlistIndex?: number;
    autoPlay?: boolean;
  }) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{
      seconds: number;
      videoId?: string;
      playlistIndex?: number;
      autoPlay?: boolean;
    }>;
    if (custom.detail) callback(custom.detail);
  };
  window.addEventListener(TELEMETRY_SEEK_EVENT, handler);
  return () => window.removeEventListener(TELEMETRY_SEEK_EVENT, handler);
}
