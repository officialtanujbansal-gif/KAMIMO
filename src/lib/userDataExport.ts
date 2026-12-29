import { resetAllDriveRuntimeState } from "@/lib/google-drive";
import { clearAllLocalFiles } from "@/lib/file-store";
import { disconnectPcVaultFolder, saveBlobDirectlyToPc } from "@/lib/pcStorage";
import { terminateScholarSession } from "@/lib/authVault";
import { openDB as openFilesDb } from "@/lib/file-store";
import { openVaultDb } from "@/atelier-pdf/lib/pdfLocalDb";
import { createBackup, restoreBackup, type DbSpec, type RestoreSummary } from "@/lib/vaultBackup";

const VAULT_DATABASES: DbSpec[] = [
  { name: "atheneum_files_db", open: openFilesDb, stores: ["files"] },
  {
    name: "atelier_pdf_local_vault_v1",
    open: openVaultDb,
    stores: ["documents", "blobs", "annotations", "bookmarks", "notes"],
  },
];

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
