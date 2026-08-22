/**
 * Robust IndexedDB storage for offline & local document caching.
 * Ensures study files (PDFs, DOCX, etc.) can always be saved and read seamlessly
 * even if backend cloud storage has connection or credential issues.
 */

const DB_NAME = "atheneum_files_db";
const STORE_NAME = "files";
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "path" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open IndexedDB"));
  });
}

export type StoredFileRecord = {
  path: string;
  name: string;
  type: string;
  size: number;
  data: Blob;
  updatedAt: number;
};

export async function saveLocalFile(
  path: string,
  fileOrBlob: File | Blob,
  fileName?: string,
): Promise<void> {
  try {
    const db = await openDB();
    const name =
      fileName ||
      (fileOrBlob instanceof File ? fileOrBlob.name : path.split("/").pop() || "document");
    const record: StoredFileRecord = {
      path,
      name,
      type: fileOrBlob.type || "application/octet-stream",
      size: fileOrBlob.size,
      data: fileOrBlob,
      updatedAt: Date.now(),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("Could not cache file locally in IndexedDB:", err);
  }
}

export async function getLocalFile(path: string): Promise<Blob | null> {
  if (!path) return null;
  const cleanPath = path.trim();
  const filename = cleanPath.split("/").pop() || cleanPath;

  try {
    const db = await openDB();

    // 1. Direct primary key lookup
    const directResult = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(cleanPath);
      req.onsuccess = () => {
        if (req.result && req.result.data) {
          resolve(req.result.data as Blob);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });

    if (directResult) return directResult;

    // 2. Scan all records for path suffix, decoded path, or filename match
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      const decodedTarget = decodeURIComponent(cleanPath).toLowerCase();
      const targetFilename = filename.toLowerCase();

      req.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue>).result;
        if (!cursor) {
          resolve(null);
          return;
        }

        const rec = cursor.value as StoredFileRecord;
        const recPath = (rec.path || "").toLowerCase();
        const recName = (rec.name || "").toLowerCase();

        if (
          recPath === decodedTarget ||
          recPath.endsWith(targetFilename) ||
          recName === targetFilename ||
          (targetFilename.length > 5 &&
            (recPath.includes(targetFilename) || recName.includes(targetFilename)))
        ) {
          resolve(rec.data as Blob);
          return;
        }

        cursor.continue();
      };

      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function getAllLocalFiles(): Promise<StoredFileRecord[]> {
  try {
    const db = await openDB();
    return await new Promise<StoredFileRecord[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredFileRecord[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function removeLocalFile(path: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(path);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore cleanup error
  }
}
