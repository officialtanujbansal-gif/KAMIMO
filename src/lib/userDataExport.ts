import { resetAllDriveRuntimeState } from "@/lib/google-drive";
import { clearAllLocalFiles, openDB as openFilesDb } from "@/lib/file-store";
import {
  collectMarginaliaNotes,
  disconnectPcVaultFolder,
  saveBlobDirectlyToPc,
} from "@/lib/pcStorage";
import { terminateScholarSession } from "@/lib/authVault";
import { openVaultDb } from "@/atelier-pdf/lib/pdfLocalDb";
import { createBackup, restoreBackup, type DbSpec, type RestoreSummary } from "@/lib/vaultBackup";

export interface UserVaultExportPayload {
  format: string;
  version: number;
  exportDate: string;
  user: {
    id: string;
    email?: string;
    displayName?: string;
  };
  subjects: unknown[];
  materials: unknown[];
  documents: unknown[];
  userProgress: unknown;
  aiStudyCards: unknown[];
  playlists: unknown[];
  marginalia: Record<string, unknown>;
  scratchpadNote: string;
}

const VAULT_DATABASES: DbSpec[] = [
  { name: "atheneum_files_db", open: openFilesDb, stores: ["files"] },
  {
    name: "atelier_pdf_local_vault_v1",
    open: openVaultDb,
    stores: ["documents", "blobs", "annotations", "bookmarks", "notes"],
  },
];

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Builds a JSON-serializable snapshot of a user's study vault for Google Drive sync. */
export function buildUserVaultExportPayload(
  userId: string,
  email?: string,
  displayName?: string,
): UserVaultExportPayload {
  if (!userId) {
    throw new Error("No user ID provided for vault snapshot");
  }

  const readArray = (key: string): unknown[] => {
    if (typeof window === "undefined") return [];
    const parsed = safeParseJson<unknown>(window.localStorage.getItem(key), []);
    return Array.isArray(parsed) ? parsed : [];
  };

  const subjects = readArray(`atheneum_subjects_${userId}`);
  const materials = readArray(`atheneum_materials_${userId}`);
  const documents = readArray(`atheneum_docs_${userId}`);
  const userProgress =
    typeof window !== "undefined"
      ? safeParseJson<unknown>(
          window.localStorage.getItem(`atheneum_user_progress_${userId}`),
          null,
        )
      : null;
  const quizzes = readArray(`atheneum_quizzes_${userId}`);
  const flashcards = readArray(`atheneum_flashcards_${userId}`);
  const playlists = readArray(`atheneum_focus_playlists_${userId}`);
  const marginalia = collectMarginaliaNotes();
  const scratchpadNote =
    typeof window !== "undefined"
      ? window.localStorage.getItem("atheneum_scratchpad_content") || ""
      : "";

  return {
    format: "kamimo-drive-snapshot",
    version: 3,
    exportDate: new Date().toISOString(),
    user: {
      id: userId,
      ...(email ? { email } : {}),
      ...(displayName ? { displayName } : {}),
    },
    subjects,
    materials,
    documents,
    userProgress,
    aiStudyCards: [...quizzes, ...flashcards],
    playlists,
    marginalia,
    scratchpadNote,
  };
}

/** Saves all of the user's study data and files on this device as a .zip backup. */
export async function exportUserData(userId: string): Promise<{ filename: string; size: number }> {
  if (!userId) {
    throw new Error("No user ID provided for data export");
  }
  const blob = await createBackup(userId, VAULT_DATABASES);
  const filename = `kamimo-backup-${new Date().toISOString().slice(0, 10)}.zip`;
  await saveBlobDirectlyToPc(blob, filename);
  return { filename, size: blob.size };
}

/** Restores a .zip backup, or an older .json one. */
export async function importUserVaultBackup(userId: string, file: Blob): Promise<RestoreSummary> {
  if (!userId) {
    throw new Error("No user ID provided for restore");
  }
  return restoreBackup(userId, file, VAULT_DATABASES);
}

/** Restores a JSON snapshot downloaded from Google Drive into the active user's vault. */
export async function importUserVaultBackupJson(
  userId: string,
  jsonText: string,
): Promise<RestoreSummary> {
  if (!userId) {
    throw new Error("No user ID provided for restore");
  }
  const blob = new Blob([jsonText], { type: "application/json" });
  return restoreBackup(userId, blob, VAULT_DATABASES);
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
