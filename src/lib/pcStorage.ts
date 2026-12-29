/**
 * PC-First Storage & File System Engine for Atheneum
 *
 * Keeps all user documents, reading progress, marginalia, and backups safely
 * on the user's own PC via:
 *   1. IndexedDB binary vault (works across all browsers & embedded frames)
 *   2. User-scoped localStorage metadata & notes
 *   3. Optional File System Access API folder link (mirrors files + JSON vault
 *      directly to a folder on the user's PC when permitted)
 *   4. Native Open / Save-As / Export Bundle helpers
 */

import { isNativeApp, saveWithShareSheet } from "@/lib/nativeDownload";

const HANDLE_DB_NAME = "atheneum_pc_handles_db";
const HANDLE_STORE_NAME = "directory_handles";
const FOLDER_KEY = "primary_vault_folder";
const PC_META_KEY = "atheneum_pc_folder_meta_v1";

export interface PcFolderInfo {
  connected: boolean;
  folderName: string | null;
  lastSyncedAt: string | null;
  supported: boolean;
  sandboxedIframe: boolean;
}

function isSandboxedIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
    "function"
  );
}

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDLE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE_NAME)) {
        db.createObjectStore(HANDLE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openHandlesDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE_NAME, "readwrite");
    tx.objectStore(HANDLE_STORE_NAME).put(handle, FOLDER_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openHandlesDb();
    return new Promise((resolve) => {
      const tx = db.transaction(HANDLE_STORE_NAME, "readonly");
      const req = tx.objectStore(HANDLE_STORE_NAME).get(FOLDER_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function clearDirectoryHandle(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openHandlesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(HANDLE_STORE_NAME, "readwrite");
      tx.objectStore(HANDLE_STORE_NAME).delete(FOLDER_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

function getPcFolderMeta(): { folderName: string | null; lastSyncedAt: string | null } {
  if (typeof window === "undefined") return { folderName: null, lastSyncedAt: null };
  try {
    const raw = window.localStorage.getItem(PC_META_KEY);
    if (!raw) return { folderName: null, lastSyncedAt: null };
    return JSON.parse(raw);
  } catch {
    return { folderName: null, lastSyncedAt: null };
  }
}

function setPcFolderMeta(meta: { folderName: string | null; lastSyncedAt: string | null }) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

async function verifyHandlePermission(
  handle: FileSystemDirectoryHandle,
  requestIfNeeded = false,
): Promise<boolean> {
  try {
    const h = handle as FileSystemDirectoryHandle & {
      queryPermission?: (opts: { mode: "readwrite" | "read" }) => Promise<PermissionState>;
      requestPermission?: (opts: { mode: "readwrite" | "read" }) => Promise<PermissionState>;
    };
    if (typeof h.queryPermission === "function") {
      const current = await h.queryPermission({ mode: "readwrite" });
      if (current === "granted") return true;
      if (requestIfNeeded && typeof h.requestPermission === "function") {
        const next = await h.requestPermission({ mode: "readwrite" });
        return next === "granted";
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function getConnectedPcFolderInfo(): Promise<PcFolderInfo> {
  const supported = isFileSystemAccessSupported();
  const sandboxedIframe = isSandboxedIframe();
  const meta = getPcFolderMeta();
  const handle = await loadDirectoryHandle();

  if (!handle) {
    return {
      connected: false,
      folderName: null,
      lastSyncedAt: meta.lastSyncedAt,
      supported,
      sandboxedIframe,
    };
  }

  return {
    connected: true,
    folderName: handle.name || meta.folderName,
    lastSyncedAt: meta.lastSyncedAt,
    supported,
    sandboxedIframe,
  };
}

export async function connectPcVaultFolder(): Promise<PcFolderInfo> {
  if (!isFileSystemAccessSupported()) {
    throw new Error(
      "Direct folder linking requires a Chromium browser (Chrome, Edge, Brave). Your files are still saved locally in your browser's PC vault, and you can export or save individual copies anytime.",
    );
  }

  try {
    const picker = (
      window as unknown as {
        showDirectoryPicker: (opts?: {
          id?: string;
          mode?: "readwrite" | "read";
          startIn?: string;
        }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;

    const handle = await picker({
      id: "atheneum-vault",
      mode: "readwrite",
      startIn: "documents",
    });

    const granted = await verifyHandlePermission(handle, true);
    if (!granted) {
      throw new Error("Folder write permission was not granted.");
    }

    await storeDirectoryHandle(handle);
    const info: PcFolderInfo = {
      connected: true,
      folderName: handle.name,
      lastSyncedAt: new Date().toISOString(),
      supported: true,
      sandboxedIframe: isSandboxedIframe(),
    };
    setPcFolderMeta({ folderName: handle.name, lastSyncedAt: info.lastSyncedAt });
    return info;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Folder selection cancelled.");
    }
    if (err instanceof DOMException && err.name === "SecurityError") {
      throw new Error(
        "Browser security blocks live folder linking inside an embedded preview frame. Open Atheneum in a standalone tab to link a folder, or use Export Vault / Save Copy to PC.",
      );
    }
    throw err instanceof Error ? err : new Error("Could not connect PC folder.");
  }
}

export async function disconnectPcVaultFolder(): Promise<void> {
  await clearDirectoryHandle();
  setPcFolderMeta({ folderName: null, lastSyncedAt: null });
}

function sanitizePcFileName(fileName: string): string {
  const withoutControls = Array.from(fileName || "document.pdf")
    .map((ch) => (ch.charCodeAt(0) < 32 ? "_" : ch))
    .join("");
  return withoutControls
    .replace(/[<>:"/\\|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

async function getSubDirectory(
  root: FileSystemDirectoryHandle,
  name: string,
  create = true,
): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await root.getDirectoryHandle(name, { create });
  } catch {
    return null;
  }
}

export async function writeFileToConnectedPcFolder(
  storageKey: string,
  fileName: string,
  blob: Blob,
): Promise<boolean> {
  const handle = await loadDirectoryHandle();
  if (!handle) return false;

  const granted = await verifyHandlePermission(handle, false);
  if (!granted) return false;

  try {
    const filesDir = (await getSubDirectory(handle, "files", true)) || handle;
    const safeName = `${sanitizePcFileName(storageKey)}__${sanitizePcFileName(fileName)}`;
    const fileHandle = await filesDir.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();

    setPcFolderMeta({ folderName: handle.name, lastSyncedAt: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

export async function readFileFromConnectedPcFolder(
  storageKey: string,
  fileName: string,
): Promise<Blob | null> {
  const handle = await loadDirectoryHandle();
  if (!handle) return null;

  const granted = await verifyHandlePermission(handle, false);
  if (!granted) return null;

  try {
    const filesDir = (await getSubDirectory(handle, "files", false)) || handle;
    const safeName = `${sanitizePcFileName(storageKey)}__${sanitizePcFileName(fileName)}`;
    const fileHandle = await filesDir.getFileHandle(safeName);
    return await fileHandle.getFile();
  } catch {
    // Also try bare filename in root folder
    try {
      const fileHandle = await handle.getFileHandle(sanitizePcFileName(fileName));
      return await fileHandle.getFile();
    } catch {
      return null;
    }
  }
}

export async function deleteFileFromConnectedPcFolder(
  storageKey: string,
  fileName: string,
): Promise<void> {
  const handle = await loadDirectoryHandle();
  if (!handle) return;
  const granted = await verifyHandlePermission(handle, false);
  if (!granted) return;

  try {
    const filesDir = (await getSubDirectory(handle, "files", false)) || handle;
    const safeName = `${sanitizePcFileName(storageKey)}__${sanitizePcFileName(fileName)}`;
    await filesDir.removeEntry(safeName);
  } catch {
    // ignore missing file
  }
}

export async function syncVaultSnapshotToPcFolder(userId: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const handle = await loadDirectoryHandle();
  if (!handle) return false;

  const granted = await verifyHandlePermission(handle, false);
  if (!granted) return false;

  try {
    const snapshot: Record<string, unknown> = {
      exportedAt: new Date().toISOString(),
      userId,
      subjects: safeParseJson(window.localStorage.getItem(`atheneum_subjects_${userId}`)),
      materials: safeParseJson(window.localStorage.getItem(`atheneum_materials_${userId}`)),
      documents: safeParseJson(window.localStorage.getItem(`atheneum_docs_${userId}`)),
      userState: safeParseJson(window.localStorage.getItem(`atheneum_user_progress_${userId}`)),
      marginalia: collectMarginaliaNotes(),
    };

    const fileHandle = await handle.getFileHandle("atheneum-vault-backup.json", {
      create: true,
    });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(snapshot, null, 2));
    await writable.close();

    setPcFolderMeta({ folderName: handle.name, lastSyncedAt: new Date().toISOString() });
    return true;
  } catch {
    return false;
  }
}

function safeParseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function collectMarginaliaNotes(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  const notes: Record<string, unknown> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (
      key &&
      (key.startsWith("atheneum_marginalia_") ||
        key.startsWith("atheneum_doc_pos_") ||
        key.startsWith("atheneum_reader_"))
    ) {
      notes[key] =
        safeParseJson(window.localStorage.getItem(key)) ?? window.localStorage.getItem(key);
    }
  }
  return notes;
}

export async function saveBlobDirectlyToPc(blob: Blob, filename: string): Promise<void> {
  const safeName = sanitizePcFileName(filename || "document.pdf");

  if (isNativeApp()) {
    await saveWithShareSheet(blob, safeName);
    return;
  }

  const showSaveFilePicker = (
    window as unknown as {
      showSaveFilePicker?: (opts: {
        suggestedName: string;
        types?: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<FileSystemFileHandle>;
    }
  ).showSaveFilePicker;

  if (typeof showSaveFilePicker === "function" && !isSandboxedIframe()) {
    try {
      const handle = await showSaveFilePicker({ suggestedName: safeName });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error("Save cancelled.");
      }
      // Fall through to anchor download if SecurityError
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function pickLocalDocumentFiles(
  accept = ".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,image/*",
): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = false;
    input.onchange = () => {
      const files = input.files ? Array.from(input.files) : [];
      resolve(files);
    };
    input.click();
  });
}
