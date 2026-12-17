import { resetAllDriveRuntimeState } from "@/lib/google-drive";
import { clearAllLocalFiles } from "@/lib/file-store";
import {
  collectMarginaliaNotes,
  disconnectPcVaultFolder,
  saveBlobDirectlyToPc,
} from "@/lib/pcStorage";
import { terminateScholarSession } from "@/lib/authVault";
import {
  getStoredMaterials,
  getStoredSubjects,
  setStoredMaterials,
  setStoredSubjects,
} from "@/lib/atheneum";
import { getLocalDocMetadata, saveLocalDocMetadata } from "@/lib/documents";
import { getUserProgressMap } from "@/lib/userPrivateState";

export interface AtheneumDataExport {
  exportDate: string;
  version: string;
  user: {
    id: string;
    email?: string;
    displayName?: string;
  };
  profile: unknown;
  subjects: unknown[];
  materials: unknown[];
  documents: unknown[];
  userProgress: unknown;
  marginalia: Record<string, unknown>;
  aiConversations: unknown[];
  aiStudyCards: unknown[];
  playlists: unknown[];
}

function safeJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Gathers and exports all of the user's PC-stored study data in Atheneum as a downloadable JSON file.
 */
export async function exportUserDataAsJson(
  userId: string,
  email?: string,
  displayName?: string,
): Promise<{ filename: string; size: number }> {
  if (!userId) {
    throw new Error("No user ID provided for data export");
  }

  const subjects = getStoredSubjects(userId);
  const materials = getStoredMaterials(userId);
  const documents = getLocalDocMetadata(userId);
  const userProgress = getUserProgressMap(userId);
  const marginalia = collectMarginaliaNotes();
  const quizzes = (safeJson(localStorage.getItem(`atheneum_quizzes_${userId}`)) as unknown[]) || [];
  const flashcards =
    (safeJson(localStorage.getItem(`atheneum_flashcards_${userId}`)) as unknown[]) || [];
  const playlists =
    (safeJson(localStorage.getItem(`atheneum_focus_playlists_${userId}`)) as unknown[]) || [];

  const exportPayload: AtheneumDataExport = {
    exportDate: new Date().toISOString(),
    version: "3.0.0-pc",
    user: {
      id: userId,
      email: email || undefined,
      displayName: displayName || undefined,
    },
    profile: {
      id: userId,
      email: email || null,
      displayName: displayName || "Scholar",
    },
    subjects,
    materials,
    documents,
    userProgress,
    marginalia,
    aiConversations: [],
    aiStudyCards: [...quizzes, ...flashcards],
    playlists,
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  const filename = `atheneum-pc-backup-${new Date().toISOString().slice(0, 10)}.json`;

  await saveBlobDirectlyToPc(blob, filename);

  return { filename, size: blob.size };
}

/**
 * Restores subjects, materials, document metadata, notes, and reading progress from an exported JSON file.
 */
export async function importUserVaultBackupJson(
  userId: string,
  jsonString: string,
): Promise<{ subjectsCount: number; materialsCount: number; docsCount: number }> {
  const parsed = JSON.parse(jsonString) as Partial<AtheneumDataExport>;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid Atheneum vault backup file.");
  }

  let subjectsCount = 0;
  let materialsCount = 0;
  let docsCount = 0;

  if (Array.isArray(parsed.subjects)) {
    const normalized = parsed.subjects.map((s) => ({
      ...(s as Record<string, unknown>),
      user_id: userId,
    }));
    setStoredSubjects(userId, normalized as Parameters<typeof setStoredSubjects>[1]);
    subjectsCount = normalized.length;
  }

  if (Array.isArray(parsed.materials)) {
    const normalized = parsed.materials.map((m) => ({
      ...(m as Record<string, unknown>),
      user_id: userId,
    }));
    setStoredMaterials(userId, normalized as Parameters<typeof setStoredMaterials>[1]);
    materialsCount = normalized.length;
  }

  if (Array.isArray(parsed.documents)) {
    const normalized = parsed.documents.map((d) => ({
      ...(d as Record<string, unknown>),
      user_id: userId,
    }));
    saveLocalDocMetadata(userId, normalized as Parameters<typeof saveLocalDocMetadata>[1]);
    docsCount = normalized.length;
  }

  if (parsed.userProgress && typeof parsed.userProgress === "object") {
    localStorage.setItem(`atheneum_user_progress_${userId}`, JSON.stringify(parsed.userProgress));
  }

  if (parsed.marginalia && typeof parsed.marginalia === "object") {
    for (const [k, v] of Object.entries(parsed.marginalia)) {
      localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    }
  }

  return { subjectsCount, materialsCount, docsCount };
}

/**
 * Permanently deletes all local PC study data and signs out cleanly.
 */
export async function deleteUserAccountAndData(userId: string): Promise<void> {
  if (!userId) {
    throw new Error("No user ID provided for vault reset");
  }

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.includes(userId) ||
          key.startsWith("atheneum_marginalia_") ||
          key.startsWith("atheneum_doc_pos_") ||
          key.startsWith("atheneum_reader_") ||
          key === "atheneum_activity_logs" ||
          key === "atheneum_presence_map" ||
          key === "atheneum_onboarding_completed")
      ) {
        keysToRemove.push(key);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }

  await clearAllLocalFiles();
  await disconnectPcVaultFolder();
  await resetAllDriveRuntimeState();
  await terminateScholarSession();
}
