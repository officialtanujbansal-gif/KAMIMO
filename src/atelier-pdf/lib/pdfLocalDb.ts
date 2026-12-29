import type { Annotation, LibraryDocument, PageBookmark, StudioNote } from "../types";

const DB_NAME = "atelier_pdf_local_vault_v1";
const DB_VERSION = 1;

const STORE_DOCS = "documents";
const STORE_BLOBS = "blobs";
const STORE_ANNOTATIONS = "annotations";
const STORE_BOOKMARKS = "bookmarks";
const STORE_NOTES = "notes";

interface StoredAnnotationRow {
  key: string; // `${docId}:${pageNum}`
  docId: string;
  page: number;
  items: Annotation[];
  updatedAt: number;
}

interface StoredBookmarkRow extends PageBookmark {
  docId: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openVaultDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser environment."));
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_DOCS)) {
          db.createObjectStore(STORE_DOCS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS);
        }
        if (!db.objectStoreNames.contains(STORE_ANNOTATIONS)) {
          const annStore = db.createObjectStore(STORE_ANNOTATIONS, { keyPath: "key" });
          annStore.createIndex("by_docId", "docId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_BOOKMARKS)) {
          const bmStore = db.createObjectStore(STORE_BOOKMARKS, { keyPath: "id" });
          bmStore.createIndex("by_docId", "docId", { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_NOTES)) {
          const noteStore = db.createObjectStore(STORE_NOTES, { keyPath: "id" });
          noteStore.createIndex("by_docId", "docId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error("Failed to open local PDF vault."));
      };
    });
  }
  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}

function reqResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
  });
}

export async function computeBytesSha256(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle?.digest) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
    const hashArray = new Uint8Array(digest);
    return Array.from(hashArray)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic FNV-1a-style 64-bit hex fingerprint if WebCrypto is unavailable
  let h1 = 0xdeadbeef ^ bytes.byteLength;
  let h2 = 0x41c6ce57 ^ bytes.byteLength;
  const step = Math.max(1, Math.floor(bytes.byteLength / 8192));
  for (let i = 0; i < bytes.byteLength; i += step) {
    const ch = bytes[i]!;
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0") +
    bytes.byteLength.toString(16).padStart(8, "0")
  );
}

export async function findDuplicateLocalDocument(
  name: string,
  size: number,
  sha256: string,
): Promise<LibraryDocument | null> {
  try {
    const docs = await loadAllLocalDocuments();
    const normName = name.trim().toLowerCase();
    return (
      docs.find(
        (d) =>
          d.name.trim().toLowerCase() === normName &&
          d.size === size &&
          Boolean(d.sha256) &&
          d.sha256 === sha256,
      ) ??
      docs.find((d) => Boolean(d.sha256) && d.sha256 === sha256 && d.size === size) ??
      null
    );
  } catch {
    return null;
  }
}

export async function loadAllLocalDocuments(): Promise<LibraryDocument[]> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction([STORE_DOCS, STORE_ANNOTATIONS, STORE_BOOKMARKS], "readonly");
    const [rawDocs, rawAnns, rawBookmarks] = await Promise.all([
      reqResult(tx.objectStore(STORE_DOCS).getAll()),
      reqResult(tx.objectStore(STORE_ANNOTATIONS).getAll()),
      reqResult(tx.objectStore(STORE_BOOKMARKS).getAll()),
    ]);

    const annsByDoc = new Map<string, Record<number, Annotation[]>>();
    for (const row of rawAnns as StoredAnnotationRow[]) {
      if (!annsByDoc.has(row.docId)) {
        annsByDoc.set(row.docId, {});
      }
      annsByDoc.get(row.docId)![row.page] = Array.isArray(row.items) ? row.items : [];
    }

    const bmsByDoc = new Map<string, PageBookmark[]>();
    for (const row of rawBookmarks as StoredBookmarkRow[]) {
      if (!bmsByDoc.has(row.docId)) {
        bmsByDoc.set(row.docId, []);
      }
      bmsByDoc.get(row.docId)!.push({
        id: row.id,
        page: row.page,
        label: row.label,
        createdAt: row.createdAt,
      });
    }

    return (rawDocs as LibraryDocument[])
      .map((doc) => {
        const bms = (bmsByDoc.get(doc.id) ?? doc.bookmarks ?? []).sort((a, b) => a.page - b.page);
        const bookmarkedPages = Array.from(
          new Set(bms.map((b) => b.page).concat(doc.bookmarkedPages ?? [])),
        ).sort((a, b) => a - b);
        return {
          ...doc,
          annotations: annsByDoc.get(doc.id) ?? doc.annotations ?? {},
          bookmarks: bms,
          bookmarkedPages,
        };
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export async function saveLocalDocumentMeta(doc: LibraryDocument): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction([STORE_DOCS, STORE_BOOKMARKS], "readwrite");
    const { annotations: _unusedAnns, bookmarks = [], ...meta } = doc;
    tx.objectStore(STORE_DOCS).put({
      ...meta,
      annotations: {},
      bookmarks: [],
      bookmarkedPages: Array.from(new Set(bookmarks.map((b) => b.page))).sort((a, b) => a - b),
    });

    const bmStore = tx.objectStore(STORE_BOOKMARKS);
    const existingKeys = await reqResult(bmStore.index("by_docId").getAllKeys(doc.id));
    for (const key of existingKeys) {
      bmStore.delete(key);
    }
    for (const bm of bookmarks) {
      bmStore.put({ ...bm, docId: doc.id } satisfies StoredBookmarkRow);
    }

    await txDone(tx);
  } catch {
    // Graceful no-op if storage quota is temporarily unavailable
  }
}

export async function saveLocalDocumentBlob(docId: string, bytes: Uint8Array): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_BLOBS, "readwrite");
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    tx.objectStore(STORE_BLOBS).put(copy.buffer, docId);
    await txDone(tx);
  } catch {
    // Ignore storage quota failures
  }
}

export async function loadLocalDocumentBlob(docId: string): Promise<Uint8Array | null> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_BLOBS, "readonly");
    const buffer = await reqResult<ArrayBuffer | undefined>(tx.objectStore(STORE_BLOBS).get(docId));
    if (!buffer) return null;
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

export async function saveLocalPageAnnotations(
  docId: string,
  page: number,
  items: Annotation[],
): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_ANNOTATIONS, "readwrite");
    const key = `${docId}:${page}`;
    if (items.length === 0) {
      tx.objectStore(STORE_ANNOTATIONS).delete(key);
    } else {
      tx.objectStore(STORE_ANNOTATIONS).put({
        key,
        docId,
        page,
        items,
        updatedAt: Date.now(),
      } satisfies StoredAnnotationRow);
    }
    await txDone(tx);
  } catch {
    // Ignore storage failures
  }
}

export async function saveLocalBookmarks(docId: string, bookmarks: PageBookmark[]): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_BOOKMARKS, "readwrite");
    const bmStore = tx.objectStore(STORE_BOOKMARKS);
    const existingKeys = await reqResult(bmStore.index("by_docId").getAllKeys(docId));
    for (const key of existingKeys) {
      bmStore.delete(key);
    }
    for (const bm of bookmarks) {
      bmStore.put({ ...bm, docId } satisfies StoredBookmarkRow);
    }
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function deleteLocalDocument(docId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(
      [STORE_DOCS, STORE_BLOBS, STORE_ANNOTATIONS, STORE_BOOKMARKS],
      "readwrite",
    );
    tx.objectStore(STORE_DOCS).delete(docId);
    tx.objectStore(STORE_BLOBS).delete(docId);

    const annStore = tx.objectStore(STORE_ANNOTATIONS);
    const annKeys = await reqResult(annStore.index("by_docId").getAllKeys(docId));
    for (const key of annKeys) annStore.delete(key);

    const bmStore = tx.objectStore(STORE_BOOKMARKS);
    const bmKeys = await reqResult(bmStore.index("by_docId").getAllKeys(docId));
    for (const key of bmKeys) bmStore.delete(key);

    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function loadAllLocalNotes(): Promise<StudioNote[]> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_NOTES, "readonly");
    const notes = await reqResult<StudioNote[]>(tx.objectStore(STORE_NOTES).getAll());
    return notes.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  } catch {
    return [];
  }
}

export async function saveLocalNote(note: StudioNote): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_NOTES, "readwrite");
    tx.objectStore(STORE_NOTES).put(note);
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function deleteLocalNote(noteId: string): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(STORE_NOTES, "readwrite");
    tx.objectStore(STORE_NOTES).delete(noteId);
    await txDone(tx);
  } catch {
    // Ignore
  }
}

export async function clearAllLocalPdfData(): Promise<void> {
  try {
    const db = await openVaultDb();
    const tx = db.transaction(
      [STORE_DOCS, STORE_BLOBS, STORE_ANNOTATIONS, STORE_BOOKMARKS, STORE_NOTES],
      "readwrite",
    );
    tx.objectStore(STORE_DOCS).clear();
    tx.objectStore(STORE_BLOBS).clear();
    tx.objectStore(STORE_ANNOTATIONS).clear();
    tx.objectStore(STORE_BOOKMARKS).clear();
    tx.objectStore(STORE_NOTES).clear();
    await txDone(tx);
  } catch {
    // Ignore
  }
}

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

export async function saveBlobWithPicker(
  blob: Blob,
  suggestedName: string,
): Promise<"picker" | "download" | "cancelled"> {
  const safeName = suggestedName.toLowerCase().endsWith(".pdf")
    ? suggestedName
    : `${suggestedName}.pdf`;
  const win = window as SaveFilePickerWindow;
  if (typeof win.showSaveFilePicker === "function") {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: safeName,
        types: [
          {
            description: "PDF Document",
            accept: { "application/pdf": [".pdf"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return "picker";
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to standard download link fallback
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "download";
}
