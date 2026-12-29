/**
 * Robust IndexedDB & In-Memory storage for offline & local document caching.
 * Stores each file binary ONCE in IndexedDB (preventing quota stalls on large PDFs)
 * while indexing lightweight path/name aliases in memory for instant retrieval.
 */

const DB_NAME = "atheneum_files_db";
const STORE_NAME = "files";
const DB_VERSION = 1;

// Tier-1: High-speed In-Memory cache (immune to iframe sandbox or IndexedDB storage blocks)
const memoryBlobCache = new Map<
  string,
  { blob: Blob; name: string; type: string; timestamp: number }
>();

function normalizeStoreKey(raw: string): string {
  return (raw || "")
    .trim()
    .replace(/^storage:/, "")
    .replace(/^drive:/, "")
    .replace(/^vault\//, "")
    .replace(/^\/+/, "");
}

export function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not available in this environment."));
      return;
    }

    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error("IndexedDB open timed out"));
      }
    }, 4500);

    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "path" });
        }
      };

      request.onblocked = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error("IndexedDB is blocked by another connection"));
        }
      };

      request.onsuccess = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve(request.result);
        }
      };

      request.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(request.error || new Error("Failed to open IndexedDB"));
        }
      };
    } catch (err) {
      clearTimeout(timeout);
      reject(err);
    }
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

/** Convert whatever data came out of IndexedDB into a reliable native Blob */
function ensureBlob(raw: unknown, mimeType = "application/octet-stream"): Blob | null {
  if (!raw) return null;
  if (raw instanceof Blob) return raw;
  if (raw instanceof ArrayBuffer) return new Blob([raw], { type: mimeType });
  if (ArrayBuffer.isView(raw)) {
    const view = raw as ArrayBufferView;
    const copy = new Uint8Array(view.byteLength);
    copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    return new Blob([copy.buffer], { type: mimeType });
  }
  if (typeof raw === "object" && raw !== null && "buffer" in (raw as Record<string, unknown>)) {
    try {
      const buf = (raw as { buffer: ArrayBuffer }).buffer;
      return new Blob([buf], { type: mimeType });
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Registers instant in-memory alias keys without duplicating bytes in IndexedDB.
 */
export function registerLocalFileAliases(
  aliases: string[],
  fileOrBlob: File | Blob,
  fileName?: string,
): void {
  if (!fileOrBlob) return;
  const name = fileName || (fileOrBlob instanceof File ? fileOrBlob.name : "document");
  const entry = {
    blob: fileOrBlob,
    name,
    type: fileOrBlob.type || "application/octet-stream",
    timestamp: Date.now(),
  };
  for (const rawAlias of aliases) {
    const clean = (rawAlias || "").trim();
    if (!clean) continue;
    const norm = normalizeStoreKey(clean);
    memoryBlobCache.set(clean, entry);
    memoryBlobCache.set(clean.toLowerCase(), entry);
    if (norm) {
      memoryBlobCache.set(norm, entry);
      memoryBlobCache.set(norm.toLowerCase(), entry);
      const leaf = norm.split("/").pop();
      if (leaf) {
        memoryBlobCache.set(leaf, entry);
        memoryBlobCache.set(leaf.toLowerCase(), entry);
      }
    }
  }
}

export async function saveLocalFile(
  path: string,
  fileOrBlob: File | Blob,
  fileName?: string,
): Promise<void> {
  if (!path || !fileOrBlob) return;

  const rawPath = path.trim();
  const normalized = normalizeStoreKey(rawPath);
  const name =
    fileName ||
    (fileOrBlob instanceof File ? fileOrBlob.name : rawPath.split("/").pop() || "document");
  const mimeType = fileOrBlob.type || "application/octet-stream";

  // 1. Immediately register lightweight memory aliases for instant retrieval
  registerLocalFileAliases([rawPath, normalized, name], fileOrBlob, name);

  // 2. Persist ONCE to IndexedDB (convert File -> clean Blob slice for Safari/iFrame reliability)
  try {
    const db = await openDB();
    const record: StoredFileRecord = {
      path: rawPath,
      name,
      type: mimeType,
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
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn("Could not cache file in IndexedDB (relying on in-memory storage):", err);
  }
}

export async function getLocalFile(path: string): Promise<Blob | null> {
  if (!path) return null;
  const cleanPath = path.trim();
  const normalized = normalizeStoreKey(cleanPath);
  const filename = cleanPath.split("/").pop() || cleanPath;
  const normFilename = normalized.split("/").pop() || normalized;

  // 1. Check in-memory store first (ultra-fast, works across all iframe/sandboxes)
  const memCandidates = [
    cleanPath,
    normalized,
    cleanPath.toLowerCase(),
    normalized.toLowerCase(),
    filename,
    filename.toLowerCase(),
    normFilename,
    normFilename.toLowerCase(),
  ];

  for (const k of memCandidates) {
    const hit = memoryBlobCache.get(k);
    if (hit && hit.blob && hit.blob.size > 0) {
      return hit.blob;
    }
  }

  // Fuzzy scan memory cache for matching filename
  const targetLower = filename.toLowerCase();
  for (const [k, v] of memoryBlobCache.entries()) {
    if (
      k.toLowerCase().endsWith(targetLower) ||
      (targetLower.length > 5 && k.toLowerCase().includes(targetLower)) ||
      (v.name && v.name.toLowerCase() === targetLower)
    ) {
      if (v.blob && v.blob.size > 0) {
        return v.blob;
      }
    }
  }

  // 2. Query IndexedDB
  try {
    const db = await openDB();

    // Direct key lookup
    const idbCandidates = [cleanPath, normalized, `name:${filename}`, filename];
    for (const key of idbCandidates) {
      const directResult = await new Promise<Blob | null>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, "readonly");
          const store = tx.objectStore(STORE_NAME);
          const req = store.get(key);
          req.onsuccess = () => {
            if (req.result && req.result.data) {
              const b = ensureBlob(req.result.data, req.result.type);
              resolve(b);
            } else {
              resolve(null);
            }
          };
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });

      if (directResult && directResult.size > 0) {
        registerLocalFileAliases([cleanPath, normalized, filename], directResult, filename);
        return directResult;
      }
    }

    // 3. Scan all records for path suffix, decoded path, or filename match
    return await new Promise<Blob | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        let decodedTarget = cleanPath.toLowerCase();
        let decodedNorm = normalized.toLowerCase();
        try {
          decodedTarget = decodeURIComponent(cleanPath).toLowerCase();
          decodedNorm = decodeURIComponent(normalized).toLowerCase();
        } catch {
          // ignore malformed URI sequence
        }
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
            recPath === decodedNorm ||
            recPath.endsWith(targetFilename) ||
            recName === targetFilename ||
            (targetFilename.length > 5 &&
              (recPath.includes(targetFilename) || recName.includes(targetFilename)))
          ) {
            const b = ensureBlob(rec.data, rec.type);
            if (b && b.size > 0) {
              registerLocalFileAliases(
                [cleanPath, normalized, rec.name || filename],
                b,
                rec.name || filename,
              );
              resolve(b);
              return;
            }
          }

          cursor.continue();
        };

        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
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
    const records: StoredFileRecord[] = [];
    for (const [path, item] of memoryBlobCache.entries()) {
      records.push({
        path,
        name: item.name,
        type: item.type,
        size: item.blob.size,
        data: item.blob,
        updatedAt: item.timestamp,
      });
    }
    return records;
  }
}

export async function removeLocalFile(path: string): Promise<void> {
  const normalized = normalizeStoreKey(path);
  memoryBlobCache.delete(path);
  memoryBlobCache.delete(normalized);

  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(path);
      store.delete(normalized);
      store.delete(`name:${path.split("/").pop()}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore cleanup error
  }
}

export async function clearAllLocalFiles(): Promise<number> {
  const count = memoryBlobCache.size;
  memoryBlobCache.clear();
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // safe ignore
  }
  return count;
}
