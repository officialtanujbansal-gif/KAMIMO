import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";
import type { Annotation, LibraryDocument, PageBookmark, StudioNote } from "../types";

const MAX_ITEMS_JSON_BYTES = 195000;
const MAX_BODY_CHARS = 59000;
const MAX_CHECKLIST_JSON_BYTES = 39000;
const MAX_STROKES_JSON_BYTES = 145000;

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

export function canSyncPdfToFirestore(): boolean {
  const user = auth.currentUser;
  return Boolean(user && !user.isAnonymous && user.emailVerified);
}

const timers = new Map<string, number>();

function scheduleDebounced(key: string, fn: () => Promise<void>, delayMs = 1200): void {
  const existing = timers.get(key);
  if (existing) {
    window.clearTimeout(existing);
  }
  const timerId = window.setTimeout(() => {
    timers.delete(key);
    void fn();
  }, delayMs);
  timers.set(key, timerId);
}

/**
 * Ensure parent pdfDocuments/{docId} exists before syncing child subcollections.
 * Never uploads binary PDF bytes to Firestore.
 */
export async function syncPdfDocumentMeta(document: LibraryDocument): Promise<void> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return;
  const docId = sanitizeId(document.id);
  const path = `pdfDocuments/${docId}`;
  try {
    const ref = doc(db, "pdfDocuments", docId);
    const snap = await getDoc(ref);
    const cleanName = (document.name || "Untitled Document").trim().slice(0, 300);
    const cleanCollection = (document.collection || "General").trim().slice(0, 120) || "General";
    const cleanPageCount = Math.min(20000, Math.max(1, Math.round(document.pageCount || 1)));
    const cleanLastPage = Math.min(cleanPageCount, Math.max(1, Math.round(document.lastPage || 1)));
    const cleanSize = Math.min(500000000, Math.max(0, Math.round(document.size || 0)));
    const cleanSha = document.sha256 ? document.sha256.slice(0, 64) : null;

    if (!snap.exists()) {
      await setDoc(ref, {
        id: docId,
        userId: user.uid,
        name: cleanName,
        collection: cleanCollection,
        favorite: Boolean(document.favorite),
        source: document.source === "google" ? "google" : "local",
        cloudFileId: document.cloudFileId ? document.cloudFileId.slice(0, 256) : null,
        pageCount: cleanPageCount,
        lastPage: cleanLastPage,
        size: cleanSize,
        sha256: cleanSha,
        addedAt: Math.max(0, Math.round(document.addedAt || Date.now())),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: cleanName,
        collection: cleanCollection,
        favorite: Boolean(document.favorite),
        pageCount: cleanPageCount,
        lastPage: cleanLastPage,
        size: cleanSize,
        sha256: cleanSha,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Keep local-first viewer functional if offline or quota exceeded
    }
  }
}

export function scheduleSyncPdfDocumentMeta(document: LibraryDocument): void {
  if (!canSyncPdfToFirestore()) return;
  scheduleDebounced(`doc:${document.id}`, () => syncPdfDocumentMeta(document), 1200);
}

export async function syncPdfPageAnnotations(
  document: LibraryDocument,
  page: number,
  items: Annotation[],
): Promise<void> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return;
  const docId = sanitizeId(document.id);
  const cleanPage = Math.min(20000, Math.max(1, Math.round(page)));
  const pageKey = `p_${cleanPage}`;
  const path = `pdfDocuments/${docId}/annotations/${pageKey}`;
  try {
    const parentRef = doc(db, "pdfDocuments", docId);
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) {
      await syncPdfDocumentMeta(document);
    }

    const annRef = doc(db, "pdfDocuments", docId, "annotations", pageKey);
    if (items.length === 0) {
      const existingSnap = await getDoc(annRef);
      if (existingSnap.exists()) {
        await deleteDoc(annRef);
      }
      return;
    }

    const itemsJson = JSON.stringify(items);
    if (itemsJson.length > MAX_ITEMS_JSON_BYTES) {
      console.warn(`Annotations for ${path} exceed Firestore size cap; saved locally only.`);
      return;
    }

    const annSnap = await getDoc(annRef);
    if (!annSnap.exists()) {
      await setDoc(annRef, {
        userId: user.uid,
        docId,
        page: cleanPage,
        itemsJson,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(annRef, {
        itemsJson,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Keep local-first viewer functional
    }
  }
}

export function scheduleSyncPdfPageAnnotations(
  document: LibraryDocument,
  page: number,
  items: Annotation[],
): void {
  if (!canSyncPdfToFirestore()) return;
  scheduleDebounced(
    `ann:${document.id}:${page}`,
    () => syncPdfPageAnnotations(document, page, items),
    1200,
  );
}

export async function syncPdfBookmark(
  document: LibraryDocument,
  bookmark: PageBookmark,
): Promise<void> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return;
  const docId = sanitizeId(document.id);
  const bmId = sanitizeId(bookmark.id);
  const path = `pdfDocuments/${docId}/bookmarks/${bmId}`;
  try {
    const parentRef = doc(db, "pdfDocuments", docId);
    const parentSnap = await getDoc(parentRef);
    if (!parentSnap.exists()) {
      await syncPdfDocumentMeta(document);
    }

    const ref = doc(db, "pdfDocuments", docId, "bookmarks", bmId);
    const snap = await getDoc(ref);
    const cleanPage = Math.min(20000, Math.max(1, Math.round(bookmark.page)));
    const cleanLabel = (bookmark.label || `Page ${cleanPage}`).trim().slice(0, 200);

    if (!snap.exists()) {
      await setDoc(ref, {
        id: bmId,
        userId: user.uid,
        docId,
        page: cleanPage,
        label: cleanLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        page: cleanPage,
        label: cleanLabel,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Keep local-first viewer functional
    }
  }
}

export async function deletePdfBookmarkInFirestore(
  docIdRaw: string,
  bookmarkIdRaw: string,
): Promise<void> {
  if (!canSyncPdfToFirestore()) return;
  const docId = sanitizeId(docIdRaw);
  const bmId = sanitizeId(bookmarkIdRaw);
  const path = `pdfDocuments/${docId}/bookmarks/${bmId}`;
  try {
    await deleteDoc(doc(db, "pdfDocuments", docId, "bookmarks", bmId));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, path);
    } catch {
      // Ignore offline deletes
    }
  }
}

export async function syncStudioNote(note: StudioNote): Promise<void> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return;
  const noteId = sanitizeId(note.id);
  const path = `studioNotes/${noteId}`;
  try {
    const ref = doc(db, "studioNotes", noteId);
    const snap = await getDoc(ref);
    const checklistJson = JSON.stringify(note.checklist || []).slice(0, MAX_CHECKLIST_JSON_BYTES);
    let strokesJson = JSON.stringify(note.strokes || []);
    if (strokesJson.length > MAX_STROKES_JSON_BYTES) {
      strokesJson = "[]";
    }
    const payload = {
      docId: note.docId ? sanitizeId(note.docId) : null,
      docName: note.docName ? note.docName.slice(0, 300) : null,
      title: (note.title || "").slice(0, 240),
      body: (note.body || "").slice(0, MAX_BODY_CHARS),
      checklistJson,
      paperStyle: note.paperStyle || "ruled",
      strokesJson,
      pinned: Boolean(note.pinned),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      await setDoc(ref, {
        id: noteId,
        userId: user.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Keep local-first viewer functional
    }
  }
}

export function scheduleSyncStudioNote(note: StudioNote): void {
  if (!canSyncPdfToFirestore()) return;
  scheduleDebounced(`note:${note.id}`, () => syncStudioNote(note), 1200);
}

export async function deleteStudioNoteInFirestore(noteIdRaw: string): Promise<void> {
  if (!canSyncPdfToFirestore()) return;
  const noteId = sanitizeId(noteIdRaw);
  const path = `studioNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, "studioNotes", noteId));
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.DELETE, path);
    } catch {
      // Ignore
    }
  }
}

export async function fetchSyncedPdfStateForDoc(docIdRaw: string): Promise<{
  lastPage?: number;
  annotations: Record<number, Annotation[]>;
  bookmarks: PageBookmark[];
} | null> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return null;
  const docId = sanitizeId(docIdRaw);
  try {
    const parentSnap = await getDoc(doc(db, "pdfDocuments", docId));
    if (!parentSnap.exists()) return null;
    const parentData = parentSnap.data();
    const [annSnap, bmSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, "pdfDocuments", docId, "annotations"),
          where("userId", "==", user.uid),
        ),
      ),
      getDocs(
        query(collection(db, "pdfDocuments", docId, "bookmarks"), where("userId", "==", user.uid)),
      ),
    ]);

    const annotations: Record<number, Annotation[]> = {};
    for (const d of annSnap.docs) {
      const raw = d.data();
      const p = Number(raw.page);
      if (Number.isFinite(p) && typeof raw.itemsJson === "string") {
        try {
          const parsed = JSON.parse(raw.itemsJson);
          if (Array.isArray(parsed)) annotations[p] = parsed;
        } catch {
          // Skip malformed JSON
        }
      }
    }

    const bookmarks: PageBookmark[] = bmSnap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: String(raw.id || d.id),
          page: Number(raw.page) || 1,
          label: String(raw.label || `Page ${raw.page || 1}`),
          createdAt: Date.now(),
        };
      })
      .sort((a, b) => a.page - b.page);

    return {
      lastPage: typeof parentData.lastPage === "number" ? parentData.lastPage : undefined,
      annotations,
      bookmarks,
    };
  } catch {
    return null;
  }
}

export async function fetchSyncedStudioNotes(): Promise<StudioNote[]> {
  const user = auth.currentUser;
  if (!canSyncPdfToFirestore() || !user) return [];
  try {
    const q = query(collection(db, "studioNotes"), where("userId", "==", user.uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data();
        let checklist = [];
        let strokes = [];
        try {
          checklist = JSON.parse(String(raw.checklistJson || "[]"));
        } catch {
          checklist = [];
        }
        try {
          strokes = JSON.parse(String(raw.strokesJson || "[]"));
        } catch {
          strokes = [];
        }
        return {
          id: String(raw.id || d.id),
          docId: raw.docId ? String(raw.docId) : null,
          docName: raw.docName ? String(raw.docName) : undefined,
          title: String(raw.title || ""),
          body: String(raw.body || ""),
          checklist: Array.isArray(checklist) ? checklist : [],
          paperStyle: (raw.paperStyle as StudioNote["paperStyle"]) || "ruled",
          strokes: Array.isArray(strokes) ? strokes : [],
          pinned: Boolean(raw.pinned),
          updatedAt: Date.now(),
        };
      })
      .sort((a, b) => (a.pinned === b.pinned ? 0 : a.pinned ? -1 : 1));
  } catch {
    return [];
  }
}
