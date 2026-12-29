import type { Material } from "@/lib/atheneum";
import { syncVaultSnapshotToPcFolder } from "@/lib/pcStorage";
import { scheduleQuietDriveAutoSync } from "@/lib/driveSync";

let cachedRuntimeUserId: string | null = null;

export interface PrivateMaterialState {
  watched: boolean;
  progress_seconds: number;
  duration_seconds: number;
  playlist_index?: number;
  notes: string;
  last_watched_at?: number;
}

const LOCAL_ANON_USER_KEY = "atheneum_local_anonymous_user_id";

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
 * Get the active user's ID for data isolation and querying on this PC.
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

  // 2. Check cached AuthVault session
  try {
    const vaultRaw = localStorage.getItem("atheneum_auth_session_v1");
    if (vaultRaw) {
      const parsed = JSON.parse(vaultRaw) as { user?: { id?: string } };
      if (parsed?.user?.id) {
        cachedRuntimeUserId = parsed.user.id;
        return parsed.user.id;
      }
    }
  } catch {
    // ignore
  }

  // 3. Check guest / local PC user session
  try {
    const guestRaw = localStorage.getItem("atheneum_guest_session");
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw) as { id?: string };
      if (parsed?.id) {
        cachedRuntimeUserId = parsed.id;
        return parsed.id;
      }
    }
  } catch {
    // ignore
  }

  // 4. Fallback to isolated persistent local PC user ID
  try {
    let anonId = localStorage.getItem(LOCAL_ANON_USER_KEY);
    if (!anonId) {
      anonId = `pc_${Math.random().toString(36).substring(2, 11)}_${Date.now()}`;
      localStorage.setItem(LOCAL_ANON_USER_KEY, anonId);
    }
    return anonId;
  } catch {
    return "local_pc_scholar";
  }
}

function getUserProgressStorageKey(userId?: string): string {
  const uid = userId || getActiveUserId();
  return `atheneum_user_progress_${uid}`;
}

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

export function getPrivateMaterialState(
  materialId: string,
  userId?: string,
): PrivateMaterialState | null {
  const map = getUserProgressMap(userId);
  return map[materialId] || null;
}

const PRIVATE_STATE_UPDATE_EVENT = "atheneum:private-state:update";

export async function syncUserMaterialStateFromDatabase(_userId?: string): Promise<void> {
  // PC-first storage is always immediately synchronous in localStorage.
}

/**
 * Save isolated progress and private marginalia notes for a material on the user's PC.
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
    playlist_index: 0,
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
    void syncVaultSnapshotToPcFolder(uid);
    scheduleQuietDriveAutoSync(uid);
  } catch (err) {
    console.warn("[PrivateUserState] Failed to save to localStorage:", err);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(PRIVATE_STATE_UPDATE_EVENT, {
        detail: { materialId, userId: uid, state: updated },
      }),
    );
  }

  return updated;
}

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
    notes: typeof privateState.notes === "string" ? privateState.notes : "",
  };
}

export function applyPrivateUserStateToMaterials(
  materials: Material[],
  userId?: string,
): Material[] {
  return materials.map((m) => applyPrivateUserStateToMaterial(m, userId));
}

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
