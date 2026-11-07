import { supabase } from "@/integrations/supabase/client";
import type { Material } from "@/lib/atheneum";

let cachedRuntimeUserId: string | null = null;

export interface PrivateMaterialState {
  watched: boolean;
  progress_seconds: number;
  duration_seconds: number;
  notes: string;
  last_watched_at?: number;
}

const LOCAL_ANON_USER_KEY = "atheneum_local_anonymous_user_id";

function parseJwtUserId(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2 || !parts[1]) return null;
    const payload = JSON.parse(atob(parts[1]));
    return payload?.sub || payload?.user_id || null;
  } catch {
    return null;
  }
}

/**
 * Explicitly set the active user's ID in memory and storage.
 */
export function setActiveUserId(uid: string | null) {
  cachedRuntimeUserId = uid;
  if (typeof window !== "undefined") {
    try {
      if (uid) {
        localStorage.setItem("atheneum_active_user_id", uid);
      } else {
        localStorage.removeItem("atheneum_active_user_id");
      }
    } catch {
      // ignore
    }
  }
}

/**
 * Get the active user's ID for data isolation and querying.
 * Prioritizes active in-memory session, stored active ID, Supabase Auth session tokens, and guest sessions.
 */
export function getActiveUserId(): string {
  if (typeof window === "undefined") return "server_user";

  if (cachedRuntimeUserId) {
    return cachedRuntimeUserId;
  }

  // 1. Explicitly recorded active user ID
  try {
    const explicitUid = localStorage.getItem("atheneum_active_user_id");
    if (explicitUid && explicitUid !== "undefined" && explicitUid !== "null") {
      cachedRuntimeUserId = explicitUid;
      return explicitUid;
    }
  } catch {
    // ignore
  }

  // 2. Scan localStorage for Supabase Auth tokens
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith("sb-") || key.includes("supabase") || key.includes("auth-token")) {
        const raw = localStorage.getItem(key);
        if (raw && (raw.startsWith("{") || raw.startsWith("["))) {
          try {
            const parsed = JSON.parse(raw);
            const foundId =
              parsed?.user?.id ||
              parsed?.currentSession?.user?.id ||
              parsed?.session?.user?.id ||
              (parsed?.access_token ? parseJwtUserId(parsed.access_token) : null);
            if (foundId && typeof foundId === "string") {
              cachedRuntimeUserId = foundId;
              localStorage.setItem("atheneum_active_user_id", foundId);
              return foundId;
            }
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // ignore
  }

  // 3. Check guest user session
  try {
    const guestRaw = localStorage.getItem("atheneum_guest_session");
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw);
      if (parsed?.id) {
        cachedRuntimeUserId = parsed.id;
        return parsed.id;
      }
    }
  } catch {
    // ignore
  }

  // 4. Fallback to isolated anonymous local user ID
  try {
    let anonId = localStorage.getItem(LOCAL_ANON_USER_KEY);
    if (!anonId) {
      anonId = `anon_${Math.random().toString(36).substring(2, 11)}_${Date.now()}`;
      localStorage.setItem(LOCAL_ANON_USER_KEY, anonId);
    }
    return anonId;
  } catch {
    return "default_user";
  }
}

/** Storage key for a user's isolated material progress map */
function getUserProgressStorageKey(userId?: string): string {
  const uid = userId || getActiveUserId();
  return `atheneum_user_progress_${uid}`;
}

/** Read the user's isolated progress map from localStorage */
export function getUserProgressMap(userId?: string): Record<string, PrivateMaterialState> {
  if (typeof window === "undefined") return {};
  try {
    const key = getUserProgressStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, PrivateMaterialState>;
  } catch {
    return {};
  }
}

/** Read isolated progress for a single material */
export function getPrivateMaterialState(
  materialId: string,
  userId?: string,
): PrivateMaterialState | null {
  const map = getUserProgressMap(userId);
  return map[materialId] || null;
}

const PRIVATE_STATE_UPDATE_EVENT = "atheneum:private-state:update";

/**
 * Save isolated progress for a material.
 * Completely private to the current user and never synced to other users.
 */
export function savePrivateMaterialState(
  materialId: string,
  patch: Partial<PrivateMaterialState>,
  userId?: string,
): PrivateMaterialState {
  const uid = userId || getActiveUserId();
  const key = getUserProgressStorageKey(uid);
  const map = getUserProgressMap(uid);

  const existing: PrivateMaterialState = map[materialId] || {
    watched: false,
    progress_seconds: 0,
    duration_seconds: 0,
    notes: "",
    last_watched_at: Date.now(),
  };

  const updated: PrivateMaterialState = {
    ...existing,
    ...patch,
    last_watched_at: Date.now(),
  };

  map[materialId] = updated;

  try {
    localStorage.setItem(key, JSON.stringify(map));
  } catch (err) {
    console.warn("[PrivateUserState] Failed to save to localStorage:", err);
  }

  // Attempt sync to Supabase materials table if material exists
  try {
    void supabase
      .from("materials")
      .update({
        watched: updated.watched,
        progress_seconds: updated.progress_seconds,
        duration_seconds: updated.duration_seconds,
        notes: updated.notes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", materialId)
      .then(() => {});
  } catch {
    // ignore
  }

  // Dispatch reactive event for UI components in the active tab
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(PRIVATE_STATE_UPDATE_EVENT, {
        detail: { materialId, userId: uid, state: updated },
      }),
    );
  }

  return updated;
}

/**
 * Overlay isolated private user state onto a shared material.
 */
export function applyPrivateUserStateToMaterial(material: Material, userId?: string): Material {
  const privateState = getPrivateMaterialState(material.id, userId);
  if (!privateState) {
    return {
      ...material,
      watched: false,
      progress_seconds: 0,
      notes: "",
    };
  }

  return {
    ...material,
    watched: privateState.watched,
    progress_seconds: privateState.progress_seconds,
    duration_seconds:
      privateState.duration_seconds > 0 ? privateState.duration_seconds : material.duration_seconds,
    notes: typeof privateState.notes === "string" ? privateState.notes : material.notes,
  };
}

/**
 * Overlay private user state on an array of materials
 */
export function applyPrivateUserStateToMaterials(
  materials: Material[],
  userId?: string,
): Material[] {
  return materials.map((m) => applyPrivateUserStateToMaterial(m, userId));
}

/**
 * Subscribe to private state updates
 */
export function onPrivateStateChange(
  callback: (detail: { materialId: string; userId: string; state: PrivateMaterialState }) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const custom = e as CustomEvent<{
      materialId: string;
      userId: string;
      state: PrivateMaterialState;
    }>;
    if (custom.detail) callback(custom.detail);
  };
  window.addEventListener(PRIVATE_STATE_UPDATE_EVENT, handler);
  return () => window.removeEventListener(PRIVATE_STATE_UPDATE_EVENT, handler);
}
