import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getActiveUserId } from "./userPrivateState";
import {
  getAllLocalFiles,
  getLocalFile,
  registerLocalFileAliases,
  removeLocalFile,
  saveLocalFile,
} from "./file-store";
import {
  downloadGoogleDriveFile,
  extractGoogleDriveFileId,
  getActiveDriveToken,
  getLocalActiveStorageProvider,
  uploadFileToGoogleDrive,
} from "./google-drive";
import {
  deleteFileFromConnectedPcFolder,
  readFileFromConnectedPcFolder,
  syncVaultSnapshotToPcFolder,
  writeFileToConnectedPcFolder,
} from "./pcStorage";
import { scheduleQuietDriveAutoSync } from "./driveSync";

export type DocumentRow = {
  id: string;
  user_id: string;
  subject_id?: string | null;
  name: string;
  file_type: string;
  size_bytes: number;
  storage_path: string;
  storage_provider?: "atheneum" | "google_drive";
  drive_file_id?: string | null;
  status?: "available" | "unavailable" | "processing";
  created_at: string;
  updated_at?: string;
};

export const MAX_DOCUMENT_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB local PC storage

export const ALLOWED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "doc",
  "rtf",
  "odt",
  "pptx",
  "ppt",
  "odp",
  "xlsx",
  "xls",
  "ods",
  "csv",
  "tsv",
  "txt",
  "md",
  "markdown",
  "json",
  "log",
  "xml",
  "yaml",
  "yml",
  "html",
  "css",
  "js",
  "ts",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "svg",
  "gif",
  "bmp",
]);

function isAllowedMimeType(mime: string): boolean {
  const clean = (mime || "").toLowerCase().trim();
  if (!clean) return false;
  if (clean === "application/pdf") return true;
  if (clean.startsWith("text/") || clean.startsWith("image/")) return true;
  if (
    clean.includes("wordprocessingml") ||
    clean.includes("msword") ||
    clean.includes("presentationml") ||
    clean.includes("powerpoint") ||
    clean.includes("spreadsheetml") ||
    clean.includes("ms-excel") ||
    clean.includes("opendocument") ||
    clean === "application/rtf" ||
    clean === "application/json"
  ) {
    return true;
  }
  return false;
}

export function validateDocumentFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: "No file selected." };
  }
  if (file.size === 0) {
    return { valid: false, error: `“${file.name}” appears to be empty (0 bytes).` };
  }
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    return {
      valid: false,
      error: `“${file.name}” exceeds the 50 MB limit (${formatBytes(file.size)}).`,
    };
  }
  const ext = file.name.includes(".") ? file.name.split(".").pop()?.toLowerCase() || "" : "";
  if (ALLOWED_EXTENSIONS.has(ext) || isAllowedMimeType(file.type)) {
    return { valid: true };
  }
  return {
    valid: false,
    error: `“${file.name}” has an unsupported type (.${ext || "unknown"}). Allowed: PDF, Word, PowerPoint, Excel, CSV, Text, Markdown, and Images.`,
  };
}

export const documentsKey = ["documents"] as const;

export type DocumentSortMode = "recent" | "name" | "size" | "type";

export function sortDocuments(
  docs: DocumentRow[],
  mode: DocumentSortMode = "recent",
): DocumentRow[] {
  return [...docs].sort((a, b) => {
    if (mode === "name") {
      return (a.name || "").localeCompare(b.name || "");
    }
    if (mode === "size") {
      const diff = (b.size_bytes || 0) - (a.size_bytes || 0);
      if (diff !== 0) return diff;
      return (a.name || "").localeCompare(b.name || "");
    }
    if (mode === "type") {
      const extA = (a.name.split(".").pop() || a.file_type || "").toLowerCase();
      const extB = (b.name.split(".").pop() || b.file_type || "").toLowerCase();
      const cmp = extA.localeCompare(extB);
      if (cmp !== 0) return cmp;
      return (a.name || "").localeCompare(b.name || "");
    }
    const tA = new Date(a.updated_at || a.created_at || 0).getTime();
    const tB = new Date(b.updated_at || b.created_at || 0).getTime();
    if (tB !== tA) return tB - tA;
    return (a.name || "").localeCompare(b.name || "");
  });
}

// Local storage metadata caching strictly on user's PC per userId
export function getLocalDocMetadata(userId: string): DocumentRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_docs_${userId}`);
    const parsed = raw ? (JSON.parse(raw) as DocumentRow[]) : [];
    return Array.isArray(parsed) ? sortDocuments(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalDocMetadata(userId: string, docs: DocumentRow[]) {
  if (typeof window === "undefined") return;
  try {
    const sorted = sortDocuments(docs);
    localStorage.setItem(`atheneum_docs_${userId}`, JSON.stringify(sorted));
    void syncVaultSnapshotToPcFolder(userId);
    scheduleQuietDriveAutoSync(userId);
  } catch {
    // ignore storage quota errors
  }
}

export function useDocuments(subjectId?: string | null, sortMode: DocumentSortMode = "recent") {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["documents", currentUid, subjectId || "all", sortMode],
    queryFn: async (): Promise<DocumentRow[]> => {
      const userId = getActiveUserId();
      if (!userId) return [];

      const localCached = getLocalDocMetadata(userId);
      const filtered = subjectId
        ? localCached.filter((d) => d.subject_id === subjectId)
        : localCached;
      return sortDocuments(filtered, sortMode);
    },
  });
}

export function cleanStoragePath(pathOrUrl: string): string {
  let cleaned = (pathOrUrl || "").trim();
  if (cleaned.startsWith("storage:")) {
    cleaned = cleaned.slice("storage:".length);
  }
  return cleaned;
}

export type UploadDocumentOptions = {
  subjectId?: string | null;
  onProgress?: (progress: { loaded: number; total: number; percent: number }) => void;
  onFileSuccess?: (doc: DocumentRow, index: number) => void;
  onFileError?: (error: Error, file: File, index: number) => void;
};

/**
 * Saves uploaded files directly into the user's PC storage:
 *   - IndexedDB binary vault (`saveLocalFile`, stored once under docId)
 *   - Instant in-memory aliases (`registerLocalFileAliases`)
 *   - Connected PC folder (if linked via File System Access API)
 *   - Optionally Google Drive if the user has connected Drive
 *   - Sorted local metadata registry (`atheneum_docs_${userId}`)
 */
export async function uploadDocument(
  fileOrFiles: File | File[],
  options?: UploadDocumentOptions,
): Promise<DocumentRow[]> {
  const files = Array.isArray(fileOrFiles) ? fileOrFiles : [fileOrFiles];
  if (files.length === 0) return [];

  const userId = getActiveUserId();
  const results: DocumentRow[] = [];
  const errors: Array<{ file: string; message: string }> = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i]!;

    const validation = validateDocumentFile(file);
    if (!validation.valid) {
      const err = new Error(validation.error || `Invalid file ${file.name}`);
      errors.push({ file: file.name, message: err.message });
      options?.onFileError?.(err, file, i);
      if (files.length === 1) throw err;
      continue;
    }

    let activeProvider: "atheneum" | "google_drive" = getLocalActiveStorageProvider(userId);
    let driveFileId: string | null = null;
    let documentName = file.name;
    const safeName = file.name.replace(/[^\w.-]+/g, "_");
    const docId = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    let finalStorageUrl = `vault/${userId}/${Date.now()}-${safeName}`;

    if (activeProvider === "google_drive") {
      try {
        const driveResult = await uploadFileToGoogleDrive(file);
        driveFileId = driveResult.id;
        finalStorageUrl =
          driveResult.webViewLink || `https://drive.google.com/file/d/${driveResult.id}/view`;
        documentName = driveResult.name || file.name;
      } catch (driveErr) {
        console.warn("Google Drive upload notice, saving on PC storage:", driveErr);
        activeProvider = "atheneum";
      }
    }

    // Persist physical file ONCE on the user's PC (IndexedDB) + register instant memory aliases
    try {
      await saveLocalFile(docId, file, documentName);
      registerLocalFileAliases(
        [docId, finalStorageUrl, driveFileId || "", file.name, documentName],
        file,
        documentName,
      );
    } catch (saveErr) {
      console.warn("IndexedDB save notice (using in-memory vault):", saveErr);
      registerLocalFileAliases(
        [docId, finalStorageUrl, driveFileId || "", file.name, documentName],
        file,
        documentName,
      );
    }

    try {
      await writeFileToConnectedPcFolder(docId, documentName, file);
    } catch {
      // optional PC folder mirror failed safely
    }

    const now = new Date().toISOString();
    const newDocRecord: DocumentRow = {
      id: docId,
      user_id: userId,
      subject_id: options?.subjectId || null,
      name: documentName,
      file_type: file.type || "application/pdf",
      size_bytes: file.size,
      storage_path: finalStorageUrl,
      storage_provider: activeProvider,
      drive_file_id: driveFileId,
      status: "available",
      created_at: now,
      updated_at: now,
    };

    const cached = getLocalDocMetadata(userId);
    saveLocalDocMetadata(userId, [newDocRecord, ...cached]);

    results.push(newDocRecord);
    options?.onFileSuccess?.(newDocRecord, i);
    options?.onProgress?.({
      loaded: i + 1,
      total: files.length,
      percent: Math.round(((i + 1) / files.length) * 100),
    });
  }

  if (results.length === 0 && errors.length > 0) {
    throw new Error(errors.map((e) => `${e.file}: ${e.message}`).join("\n"));
  }

  return results;
}

export function useUploadDocuments(defaultOptions?: UploadDocumentOptions) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input:
        | File[]
        | {
            files: File[];
            subjectId?: string | null;
            onProgress?: (progress: { loaded: number; total: number; percent: number }) => void;
          },
    ) => {
      const files = Array.isArray(input) ? input : input.files;
      const opts: UploadDocumentOptions = {
        ...defaultOptions,
        ...(Array.isArray(input)
          ? {}
          : { subjectId: input.subjectId, onProgress: input.onProgress }),
      };
      return await uploadDocument(files, opts);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: documentsKey });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export async function uploadDocumentFile(
  file: File,
  options?: UploadDocumentOptions,
): Promise<string> {
  const [doc] = await uploadDocument(file, options);
  if (!doc) throw new Error("Upload did not produce a document record");
  return doc.id;
}

export async function registerPickedGoogleDriveFile(
  pickedFile: {
    id: string;
    name: string;
    mimeType?: string;
    sizeBytes?: number;
    url?: string;
  },
  subjectId?: string | null,
): Promise<DocumentRow> {
  const userId = getActiveUserId();
  const sizeBytes = Math.max(0, Number(pickedFile.sizeBytes || 0));
  const docId = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const storageUrl = pickedFile.url || `https://drive.google.com/file/d/${pickedFile.id}/view`;
  const now = new Date().toISOString();

  const newDocRecord: DocumentRow = {
    id: docId,
    user_id: userId,
    subject_id: subjectId || null,
    name: pickedFile.name || "Google Drive File",
    file_type: pickedFile.mimeType || "application/pdf",
    size_bytes: sizeBytes,
    storage_path: storageUrl,
    storage_provider: "google_drive",
    drive_file_id: pickedFile.id,
    status: "available",
    created_at: now,
    updated_at: now,
  };

  const cached = getLocalDocMetadata(userId);
  saveLocalDocMetadata(userId, [newDocRecord, ...cached]);
  return newDocRecord;
}

export async function deleteDocument(docItem: DocumentRow): Promise<void> {
  const userId = getActiveUserId();

  const cached = getLocalDocMetadata(userId);
  saveLocalDocMetadata(
    userId,
    cached.filter((d) => d.id !== docItem.id),
  );

  try {
    const cleanPath = cleanStoragePath(docItem.storage_path);
    await removeLocalFile(cleanPath);
    await removeLocalFile(docItem.storage_path);
    await removeLocalFile(docItem.id);
    await deleteFileFromConnectedPcFolder(docItem.id, docItem.name);
  } catch (fileErr) {
    console.warn(`[deleteDocument] Physical file cleanup notice:`, fileErr);
  }
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (docItem: DocumentRow) => deleteDocument(docItem),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: documentsKey });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export type ResolvedDocumentResource = {
  viewUrl: string;
  downloadUrl?: string;
  blob?: Blob;
  isBlob: boolean;
  filename?: string;
  isMissingFile?: boolean;
  missingReason?: string;
};

/**
 * Resolves a storage path or external URL to a viewable resource URL.
 * Checks:
 * 1. Local PC metadata registry & blob/data URLs
 * 2. Fast In-Memory & IndexedDB storage
 * 3. Connected PC Vault Folder (File System Access API)
 * 4. External HTTP/HTTPS URLs (including Google Drive & Docs links)
 */
export async function resolveDocumentResource(
  pathOrUrl: string,
  docName?: string,
  _shareToken?: string,
): Promise<ResolvedDocumentResource> {
  const raw = (pathOrUrl || "").trim();
  let clean = cleanStoragePath(raw);

  if (clean.startsWith("drive:http://") || clean.startsWith("drive:https://")) {
    clean = clean.slice("drive:".length);
  }

  const currentUserId = getActiveUserId();
  const cachedDocs = getLocalDocMetadata(currentUserId);
  const matchedDocById = cachedDocs.find((d) => d.id === clean || d.id === raw);
  if (matchedDocById) {
    // Check IndexedDB by docId first
    const byIdBlob = await getLocalFile(matchedDocById.id);
    if (byIdBlob && byIdBlob.size > 0) {
      const blobUrl = URL.createObjectURL(byIdBlob);
      return {
        viewUrl: blobUrl,
        downloadUrl: blobUrl,
        blob: byIdBlob,
        isBlob: true,
        filename: docName || matchedDocById.name,
      };
    }

    // Check linked PC folder
    const pcFolderBlob = await readFileFromConnectedPcFolder(
      matchedDocById.id,
      matchedDocById.name,
    );
    if (pcFolderBlob && pcFolderBlob.size > 0) {
      await saveLocalFile(
        matchedDocById.storage_path || matchedDocById.id,
        pcFolderBlob,
        matchedDocById.name,
      );
      const blobUrl = URL.createObjectURL(pcFolderBlob);
      return {
        viewUrl: blobUrl,
        downloadUrl: blobUrl,
        blob: pcFolderBlob,
        isBlob: true,
        filename: docName || matchedDocById.name,
      };
    }

    if (
      matchedDocById.storage_path &&
      matchedDocById.storage_path !== clean &&
      matchedDocById.storage_path !== raw
    ) {
      return resolveDocumentResource(matchedDocById.storage_path, docName || matchedDocById.name);
    }
  }

  if (clean.startsWith("blob:") || clean.startsWith("data:")) {
    return { viewUrl: clean, downloadUrl: clean, isBlob: true, filename: docName || "document" };
  }

  const rawFilename = clean.split("/").pop() || raw.split("/").pop() || docName || "document";
  const filename = decodeURIComponent(rawFilename);
  const strippedFilename = filename.replace(/^\d+[-_]/, "");

  // 1. Check local in-memory & IndexedDB cache first with candidate keys
  const candidateKeys = Array.from(
    new Set(
      [
        clean,
        raw,
        docName,
        docName?.trim(),
        clean.replace(/^drive:/, ""),
        clean.replace(/^vault\//, ""),
        clean.replace(/^documents\//, ""),
        clean.replace(/^storage:/, ""),
        raw.replace(/^drive:/, ""),
        raw.replace(/^vault\//, ""),
        filename,
        rawFilename,
        strippedFilename,
        docName ? decodeURIComponent(docName) : null,
      ].filter((k): k is string => Boolean(k && k.trim())),
    ),
  );

  for (const candidate of candidateKeys) {
    try {
      const cachedBlob = await getLocalFile(candidate);
      if (cachedBlob && cachedBlob.size > 0) {
        const blobUrl = URL.createObjectURL(cachedBlob);
        return {
          viewUrl: blobUrl,
          downloadUrl: clean.startsWith("http") ? clean : blobUrl,
          blob: cachedBlob,
          isBlob: true,
          filename: docName || filename,
        };
      }
    } catch {
      // continue
    }
  }

  // 2. Scan all stored files for matching filename or title
  try {
    const allFiles = await getAllLocalFiles();
    const targetA = (docName || filename).toLowerCase();
    const targetB = strippedFilename.toLowerCase();

    for (const record of allFiles) {
      const rPath = (record.path || "").toLowerCase();
      const rName = (record.name || "").toLowerCase();
      if (
        rName === targetA ||
        rName === targetB ||
        rPath.endsWith(targetA) ||
        rPath.endsWith(targetB) ||
        (targetA.length > 5 && (rName.includes(targetA) || rPath.includes(targetA))) ||
        (targetB.length > 5 && (rName.includes(targetB) || rPath.includes(targetB)))
      ) {
        if (record.data && record.data.size > 0) {
          const blobUrl = URL.createObjectURL(record.data);
          return {
            viewUrl: blobUrl,
            downloadUrl: blobUrl,
            blob: record.data,
            isBlob: true,
            filename: record.name || docName || filename,
          };
        }
      }
    }
  } catch {
    // continue
  }

  // 3. Check connected PC folder directly by filename
  const pcBlob = await readFileFromConnectedPcFolder(clean, docName || filename);
  if (pcBlob && pcBlob.size > 0) {
    await saveLocalFile(clean, pcBlob, docName || filename);
    const blobUrl = URL.createObjectURL(pcBlob);
    return {
      viewUrl: blobUrl,
      downloadUrl: blobUrl,
      blob: pcBlob,
      isBlob: true,
      filename: docName || filename,
    };
  }

  // 4. Same-user Google Drive retrieval (download natively into local cache when Drive token is active)
  const inferredDriveFileId =
    matchedDocById?.drive_file_id ||
    extractGoogleDriveFileId(clean) ||
    extractGoogleDriveFileId(raw);
  if (inferredDriveFileId) {
    try {
      const driveToken = await getActiveDriveToken(currentUserId);
      if (driveToken) {
        const driveBlob = await downloadGoogleDriveFile(
          inferredDriveFileId,
          matchedDocById?.file_type,
          driveToken,
        );
        if (driveBlob && driveBlob.size > 0) {
          const resolvedName = docName || matchedDocById?.name || filename;
          const cacheKey = matchedDocById?.id || clean || inferredDriveFileId;
          await saveLocalFile(cacheKey, driveBlob, resolvedName);
          registerLocalFileAliases(
            [matchedDocById?.id || "", clean, raw, inferredDriveFileId, resolvedName],
            driveBlob,
            resolvedName,
          );
          const blobUrl = URL.createObjectURL(driveBlob);
          return {
            viewUrl: blobUrl,
            downloadUrl: blobUrl,
            blob: driveBlob,
            isBlob: true,
            filename: resolvedName,
          };
        }
      }
    } catch {
      // Fall through cleanly to external Drive URL
    }
  }

  // 5. External HTTP / HTTPS URL
  if (
    clean.startsWith("http://") ||
    clean.startsWith("https://") ||
    raw.startsWith("http://") ||
    raw.startsWith("https://")
  ) {
    const url = clean.startsWith("http") ? clean : raw;
    return {
      viewUrl: url,
      downloadUrl: url,
      isBlob: false,
      filename: docName || filename,
    };
  }

  // 5. Google Drive URL without protocol
  if (clean.includes("drive.google.com") || clean.includes("docs.google.com")) {
    const url = `https://${clean.replace(/^https?:\/\//, "")}`;
    return {
      viewUrl: url,
      downloadUrl: url,
      isBlob: false,
      filename: docName || filename,
    };
  }

  throw new Error(
    "This file is not in your PC vault yet. Use 'Open PDF from PC' to load it directly from your computer.",
  );
}

export async function documentUrl(storagePath: string): Promise<string> {
  const res = await resolveDocumentResource(storagePath);
  return res.viewUrl;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}
