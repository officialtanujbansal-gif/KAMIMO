import { getLocalDocMetadata, saveLocalDocMetadata, type DocumentRow } from "@/lib/documents";
import { registerLocalFileAliases, saveLocalFile } from "@/lib/file-store";
import {
  clearDriveToken,
  downloadGoogleDriveFile,
  ensureAtheneumVaultFolder,
  getActiveDriveToken,
  isGoogleDriveConnectedLocally,
  KAMIMO_VAULT_SNAPSHOT_NAME,
  listDriveFolderFiles,
  listDriveVaultSnapshots,
  requestGoogleDriveToken,
  upsertJsonSnapshotFileInDrive,
  verifySameGoogleUserDriveAccount,
  type DriveRemoteFileItem,
  type GoogleDriveAccountInfo,
  type GoogleDriveFileResult,
} from "@/lib/google-drive";
import { buildUserVaultExportPayload, importUserVaultBackupJson } from "@/lib/userDataExport";
import { getActiveUserId } from "@/lib/userPrivateState";

const MAX_PREHYDRATE_BYTES = 10 * 1024 * 1024;
const MAX_PREHYDRATE_FILES = 6;

export interface DriveVaultScanResult {
  account: GoogleDriveAccountInfo;
  folder: { folderId: string; webViewLink: string };
  snapshots: DriveRemoteFileItem[];
  studyFiles: DriveRemoteFileItem[];
  allFolderFiles: DriveRemoteFileItem[];
}

export interface DriveSyncResult {
  file: GoogleDriveFileResult;
  account: GoogleDriveAccountInfo;
  folder: { folderId: string; webViewLink: string };
  updated: boolean;
}

export interface DriveRetrieveResult {
  account: GoogleDriveAccountInfo;
  subjectsCount: number;
  materialsCount: number;
  docsCount: number;
  driveFilesImported: number;
  blobsHydrated: number;
}

export function getDriveVaultLastSyncAt(userId: string): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    return localStorage.getItem(`atheneum_gdrive_last_vault_sync_${userId}`);
  } catch {
    return null;
  }
}

function setDriveVaultLastSyncAt(userId: string, iso: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.setItem(`atheneum_gdrive_last_vault_sync_${userId}`, iso);
  } catch {
    // ignore storage quota errors
  }
}

export const DRIVE_AUTOSYNC_EVENT = "kamimo:drive-autosync";

function getCachedSnapshotFileId(userId: string): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    return localStorage.getItem(`atheneum_gdrive_snapshot_id_${userId}`);
  } catch {
    return null;
  }
}

function setCachedSnapshotFileId(userId: string, fileId: string | null): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    if (fileId) {
      localStorage.setItem(`atheneum_gdrive_snapshot_id_${userId}`, fileId);
    } else {
      localStorage.removeItem(`atheneum_gdrive_snapshot_id_${userId}`);
    }
  } catch {
    // ignore
  }
}

function getCachedDriveUserMeta(userId: string): { email?: string; displayName?: string } {
  if (typeof window === "undefined" || !userId) return {};
  try {
    const raw = localStorage.getItem(`atheneum_gdrive_account_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as GoogleDriveAccountInfo;
      return { email: parsed.emailAddress, displayName: parsed.displayName };
    }
  } catch {
    // ignore
  }
  return {};
}

const autoSyncTimers = new Map<string, number>();
const autoSyncInFlight = new Set<string>();
const autoSyncPending = new Set<string>();

function emitAutoSyncEvent(
  userId: string,
  status: "syncing" | "synced" | "idle",
  syncedAt?: string,
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(DRIVE_AUTOSYNC_EVENT, {
      detail: { userId, status, syncedAt },
    }),
  );
}

async function runQuietDriveSyncNow(userId: string): Promise<boolean> {
  if (typeof window === "undefined" || !userId) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return false;
  if (!isGoogleDriveConnectedLocally(userId)) return false;

  const token = await getActiveDriveToken(userId);
  if (!token) return false;

  if (autoSyncInFlight.has(userId)) {
    autoSyncPending.add(userId);
    return false;
  }

  autoSyncInFlight.add(userId);
  emitAutoSyncEvent(userId, "syncing");

  try {
    const folder = await ensureAtheneumVaultFolder(token);
    let snapshotId = getCachedSnapshotFileId(userId);

    if (!snapshotId) {
      const snapshots = await listDriveVaultSnapshots(token);
      const exactMatch = snapshots.find(
        (s) => (s.name || "").toLowerCase() === KAMIMO_VAULT_SNAPSHOT_NAME,
      );
      snapshotId = exactMatch?.id || null;
      if (snapshotId) {
        setCachedSnapshotFileId(userId, snapshotId);
      }
    }

    const meta = getCachedDriveUserMeta(userId);
    const payload = buildUserVaultExportPayload(userId, meta.email, meta.displayName);
    const jsonContent = JSON.stringify(payload, null, 2);

    let saved: GoogleDriveFileResult;
    try {
      saved = await upsertJsonSnapshotFileInDrive({
        token,
        folderId: folder.folderId,
        filename: KAMIMO_VAULT_SNAPSHOT_NAME,
        jsonContent,
        existingFileId: snapshotId || undefined,
        appProperties: {
          kamimoVault: "true",
          ...(meta.email ? { kamimoUserEmail: meta.email.toLowerCase() } : {}),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      // If cached snapshot file was deleted in Drive (404), recreate once cleanly
      if (snapshotId && msg.includes("(404)")) {
        setCachedSnapshotFileId(userId, null);
        saved = await upsertJsonSnapshotFileInDrive({
          token,
          folderId: folder.folderId,
          filename: KAMIMO_VAULT_SNAPSHOT_NAME,
          jsonContent,
          appProperties: {
            kamimoVault: "true",
            ...(meta.email ? { kamimoUserEmail: meta.email.toLowerCase() } : {}),
          },
        });
      } else {
        throw err;
      }
    }

    if (saved.id) {
      setCachedSnapshotFileId(userId, saved.id);
    }
    const nowIso = new Date().toISOString();
    setDriveVaultLastSyncAt(userId, nowIso);
    emitAutoSyncEvent(userId, "synced", nowIso);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("(401)") || msg.toLowerCase().includes("unauthorized")) {
      await clearDriveToken(userId);
    }
    emitAutoSyncEvent(userId, "idle");
    return false;
  } finally {
    autoSyncInFlight.delete(userId);
    if (autoSyncPending.has(userId)) {
      autoSyncPending.delete(userId);
      scheduleQuietDriveAutoSync(userId, 1200);
    }
  }
}

/**
 * Quietly schedules a background Google Drive vault snapshot update whenever local
 * study data changes. Never opens OAuth popups or displays disruptive errors.
 */
export function scheduleQuietDriveAutoSync(userId?: string, delayMs = 2500): void {
  if (typeof window === "undefined") return;
  const uid = userId || getActiveUserId();
  if (!uid || !isGoogleDriveConnectedLocally(uid)) return;

  const existingTimer = autoSyncTimers.get(uid);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }

  const timer = window.setTimeout(() => {
    autoSyncTimers.delete(uid);
    void runQuietDriveSyncNow(uid);
  }, delayMs);
  autoSyncTimers.set(uid, timer);
}

/**
 * Immediately flushes any pending quiet Google Drive auto-sync (e.g. on tab hide or sign-in token refresh).
 */
export async function flushQuietDriveAutoSync(userId?: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const uid = userId || getActiveUserId();
  if (!uid) return false;
  const existingTimer = autoSyncTimers.get(uid);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    autoSyncTimers.delete(uid);
  }
  return runQuietDriveSyncNow(uid);
}

export function isVaultSnapshotFile(
  file: Pick<DriveRemoteFileItem, "name" | "appProperties">,
): boolean {
  const lower = (file.name || "").toLowerCase();
  return (
    file.appProperties?.["kamimoVault"] === "true" ||
    lower === KAMIMO_VAULT_SNAPSHOT_NAME ||
    lower === "atheneum-vault-backup.json" ||
    lower.startsWith("atheneum-pc-backup-")
  );
}

async function resolveSameUserToken(params: {
  userId?: string;
  expectedUserEmail?: string | null;
  promptAccountSelect?: boolean;
}): Promise<{ token: string; account: GoogleDriveAccountInfo }> {
  const uid = params.userId || getActiveUserId();
  let token = params.promptAccountSelect ? null : await getActiveDriveToken(uid);
  if (!token) {
    token = await requestGoogleDriveToken(
      params.promptAccountSelect ? "select_account" : "",
      params.expectedUserEmail || undefined,
    );
  }
  const account = await verifySameGoogleUserDriveAccount(token, params.expectedUserEmail);
  return { token, account };
}

export async function scanSameUserDriveVault(params: {
  expectedUserEmail?: string | null;
  promptAccountSelect?: boolean;
}): Promise<DriveVaultScanResult> {
  const uid = getActiveUserId();
  const { token, account } = await resolveSameUserToken({
    userId: uid,
    expectedUserEmail: params.expectedUserEmail,
    promptAccountSelect: params.promptAccountSelect,
  });

  const folder = await ensureAtheneumVaultFolder(token);
  const [snapshots, allFolderFiles] = await Promise.all([
    listDriveVaultSnapshots(token),
    listDriveFolderFiles(token, folder.folderId),
  ]);

  const studyFiles = allFolderFiles.filter((file) => !isVaultSnapshotFile(file));
  const latestKamimoSnap = snapshots.find(
    (s) => (s.name || "").toLowerCase() === KAMIMO_VAULT_SNAPSHOT_NAME,
  );
  if (latestKamimoSnap?.id) {
    setCachedSnapshotFileId(uid, latestKamimoSnap.id);
  }

  return {
    account,
    folder,
    snapshots,
    studyFiles,
    allFolderFiles,
  };
}

export async function syncUserVaultToGoogleDrive(params: {
  userId: string;
  email?: string | null;
  displayName?: string | null;
  existingSnapshotId?: string | null;
}): Promise<DriveSyncResult> {
  const { userId, email, displayName, existingSnapshotId } = params;
  const { token, account } = await resolveSameUserToken({
    userId,
    expectedUserEmail: email,
  });

  const folder = await ensureAtheneumVaultFolder(token);
  const resolvedEmail = account.emailAddress || email || undefined;
  const resolvedName = displayName || account.displayName || undefined;
  const payload = buildUserVaultExportPayload(userId, resolvedEmail, resolvedName);
  const jsonContent = JSON.stringify(payload, null, 2);

  const file = await upsertJsonSnapshotFileInDrive({
    token,
    folderId: folder.folderId,
    filename: KAMIMO_VAULT_SNAPSHOT_NAME,
    jsonContent,
    existingFileId: existingSnapshotId || undefined,
    appProperties: {
      kamimoVault: "true",
      ...(resolvedEmail ? { kamimoUserEmail: resolvedEmail.toLowerCase() } : {}),
    },
  });

  if (file.id) {
    setCachedSnapshotFileId(userId, file.id);
  }
  setDriveVaultLastSyncAt(userId, new Date().toISOString());

  return {
    file,
    account,
    folder,
    updated: Boolean(existingSnapshotId),
  };
}

export async function retrieveUserDataFromGoogleDrive(params: {
  userId: string;
  expectedUserEmail?: string | null;
  snapshotFileId?: string | null;
  importFolderFiles?: boolean;
}): Promise<DriveRetrieveResult> {
  const { userId, expectedUserEmail, snapshotFileId, importFolderFiles = true } = params;
  const { token, account } = await resolveSameUserToken({
    userId,
    expectedUserEmail,
  });

  let subjectsCount = 0;
  let materialsCount = 0;
  let docsCount = 0;
  let driveFilesImported = 0;
  let blobsHydrated = 0;

  if (snapshotFileId) {
    const snapshotBlob = await downloadGoogleDriveFile(snapshotFileId, "application/json", token);
    const jsonText = await snapshotBlob.text();
    const parsedMeta = JSON.parse(jsonText) as { user?: { email?: string } };
    const backupEmail = parsedMeta?.user?.email?.trim().toLowerCase();
    const activeEmail = (expectedUserEmail || account.emailAddress || "").trim().toLowerCase();

    if (backupEmail && activeEmail && backupEmail !== activeEmail) {
      throw new Error(
        `This Drive vault snapshot belongs to ${parsedMeta.user?.email}, which does not match your verified account (${expectedUserEmail || account.emailAddress}).`,
      );
    }

    const imported = await importUserVaultBackupJson(userId, jsonText);
    subjectsCount = imported.subjectsCount;
    materialsCount = imported.materialsCount;
    docsCount = imported.docsCount;
  }

  if (importFolderFiles) {
    const folder = await ensureAtheneumVaultFolder(token);
    const allFolderFiles = await listDriveFolderFiles(token, folder.folderId);
    const studyFiles = allFolderFiles.filter((file) => !isVaultSnapshotFile(file));

    const existingDocs = getLocalDocMetadata(userId);
    const existingDriveIds = new Set(
      existingDocs.map((d) => d.drive_file_id).filter((id): id is string => Boolean(id)),
    );
    const existingPaths = new Set(existingDocs.map((d) => d.storage_path));

    const now = new Date().toISOString();
    const newlyAddedDocs: DocumentRow[] = [];

    for (const remote of studyFiles) {
      const storageUrl = remote.webViewLink || `https://drive.google.com/file/d/${remote.id}/view`;
      if (existingDriveIds.has(remote.id) || existingPaths.has(storageUrl)) {
        continue;
      }

      const newDoc: DocumentRow = {
        id: `doc_drv_${remote.id.slice(0, 12)}_${Date.now().toString(36)}`,
        user_id: userId,
        subject_id: null,
        name: remote.name || "Google Drive File",
        file_type: remote.mimeType || "application/pdf",
        size_bytes: Math.max(0, Number(remote.size || 0)),
        storage_path: storageUrl,
        storage_provider: "google_drive",
        drive_file_id: remote.id,
        status: "available",
        created_at: remote.modifiedTime || now,
        updated_at: remote.modifiedTime || now,
      };
      newlyAddedDocs.push(newDoc);
      existingDriveIds.add(remote.id);
    }

    if (newlyAddedDocs.length > 0) {
      saveLocalDocMetadata(userId, [...newlyAddedDocs, ...existingDocs]);
      driveFilesImported = newlyAddedDocs.length;
    }

    const candidatesToHydrate = [...newlyAddedDocs, ...existingDocs]
      .filter(
        (doc) =>
          Boolean(doc.drive_file_id) &&
          doc.size_bytes <= MAX_PREHYDRATE_BYTES &&
          !doc.file_type.startsWith("application/vnd.google-apps."),
      )
      .slice(0, MAX_PREHYDRATE_FILES);

    for (const doc of candidatesToHydrate) {
      if (!doc.drive_file_id) continue;
      try {
        const blob = await downloadGoogleDriveFile(doc.drive_file_id, doc.file_type, token);
        if (blob && blob.size > 0) {
          await saveLocalFile(doc.id, blob, doc.name);
          registerLocalFileAliases(
            [doc.id, doc.storage_path, doc.drive_file_id, doc.name],
            blob,
            doc.name,
          );
          blobsHydrated += 1;
        }
      } catch {
        // Non-fatal: remaining Drive files still open cleanly on demand via resolveDocumentResource
      }
    }
  }

  setDriveVaultLastSyncAt(userId, new Date().toISOString());

  return {
    account,
    subjectsCount,
    materialsCount,
    docsCount,
    driveFilesImported,
    blobsHydrated,
  };
}
