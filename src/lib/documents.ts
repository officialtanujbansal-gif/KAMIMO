import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getActiveUserId } from "./userPrivateState";
import { getAllLocalFiles, getLocalFile, removeLocalFile, saveLocalFile } from "./file-store";
import { uploadFileToGoogleDrive } from "./google-drive";

export type DocumentRow = {
  id: string;
  user_id: string;
  name: string;
  file_type: string;
  size_bytes: number;
  storage_path: string;
  created_at: string;
  updated_at?: string;
};

export const documentsKey = ["documents"] as const;

// Local storage metadata caching for offline and instant load
function getLocalDocMetadata(userId: string): DocumentRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_docs_${userId}`);
    return raw ? (JSON.parse(raw) as DocumentRow[]) : [];
  } catch {
    return [];
  }
}

function saveLocalDocMetadata(userId: string, docs: DocumentRow[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_docs_${userId}`, JSON.stringify(docs));
  } catch {
    // ignore
  }
}

export function useDocuments() {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["documents", currentUid],
    queryFn: async (): Promise<DocumentRow[]> => {
      const userId = getActiveUserId();
      if (!userId) return [];

      const localCached = getLocalDocMetadata(userId);

      try {
        const { data, error } = await supabase
          .from("documents")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (error) {
          console.warn("[Documents] supabase fetch warning:", error);
          return localCached;
        }

        if (data) {
          const list: DocumentRow[] = data.map((d) => ({
            id: d.id,
            user_id: d.user_id || userId,
            name: d.name || "Untitled Document",
            file_type: d.file_type || "application/pdf",
            size_bytes: Number(d.size_bytes || 0),
            storage_path: d.storage_path || "",
            created_at: d.created_at || new Date().toISOString(),
            updated_at: d.updated_at || undefined,
          }));

          saveLocalDocMetadata(userId, list);
          return list;
        }
      } catch (err) {
        console.warn("[Documents] supabase fetch notice:", err);
      }

      return localCached;
    },
  });
}

export function cleanStoragePath(pathOrUrl: string): string {
  let cleaned = (pathOrUrl || "").trim();
  if (cleaned.startsWith("storage:")) {
    cleaned = cleaned.slice("storage:".length);
  }
  const supabaseMatch = /\/storage\/v1\/object\/(?:public|sign)\/documents\/(.+?)(?:\?.*)?$/.exec(
    cleaned,
  );
  if (supabaseMatch && supabaseMatch[1]) {
    cleaned = decodeURIComponent(supabaseMatch[1]);
  }
  return cleaned;
}

/**
 * Direct-to-Cloud Upload:
 * Uploads physical file to personal Google Drive or saves directly in local IndexedDB vault.
 * Stores the generated metadata record in Supabase documents table and local cache.
 */
export async function uploadDocumentFile(file: File): Promise<string> {
  const userId = getActiveUserId();

  let finalStorageUrl = "";
  let documentName = file.name;

  try {
    // 1. Upload to personal Google Drive (Atheneum Vault)
    const driveResult = await uploadFileToGoogleDrive(file);
    finalStorageUrl = driveResult.webViewLink;
    documentName = driveResult.name || file.name;
  } catch (driveErr) {
    console.warn(
      "Google Drive direct upload not completed, falling back to local vault:",
      driveErr,
    );
    // Fallback: local store path
    const safeName = file.name.replace(/[^\w.-]+/g, "_");
    finalStorageUrl = `drive:vault/${userId}/${Date.now()}-${safeName}`;
    await saveLocalFile(finalStorageUrl, file, file.name);
  }

  // 2. Cache locally in IndexedDB for instant reader rendering
  await saveLocalFile(finalStorageUrl, file, documentName);
  await saveLocalFile(file.name, file, documentName);

  const docId = `doc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newDocRecord: DocumentRow = {
    id: docId,
    user_id: userId,
    name: documentName,
    file_type: file.type || "application/pdf",
    size_bytes: file.size,
    storage_path: finalStorageUrl,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // Update local storage cache immediately
  const cached = getLocalDocMetadata(userId);
  saveLocalDocMetadata(userId, [newDocRecord, ...cached]);

  // 3. Record metadata node in Supabase
  try {
    await supabase.from("documents").insert({
      id: docId,
      user_id: userId,
      name: documentName,
      file_type: newDocRecord.file_type,
      size_bytes: newDocRecord.size_bytes,
      storage_path: finalStorageUrl,
      created_at: newDocRecord.created_at,
      updated_at: newDocRecord.updated_at,
    });
  } catch (err) {
    console.warn("[Documents] supabase insert notice:", err);
  }

  return finalStorageUrl;
}

export function useUploadDocuments() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        await uploadDocumentFile(file);
      }
      return files.length;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentsKey }),
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (docItem: DocumentRow) => {
      const userId = getActiveUserId();
      const cleanPath = cleanStoragePath(docItem.storage_path);
      await removeLocalFile(cleanPath);

      // Remove from local cache
      const cached = getLocalDocMetadata(userId);
      saveLocalDocMetadata(
        userId,
        cached.filter((d) => d.id !== docItem.id),
      );

      try {
        await supabase.from("documents").delete().eq("id", docItem.id);
      } catch (err) {
        console.warn("[Documents] delete error note:", err);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: documentsKey }),
  });
}

/**
 * Resolves a storage path or external URL to a viewable resource URL.
 * Automatically checks local IndexedDB cache and external Google Drive / HTTPS links.
 */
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
 * 1. Fast In-Memory & IndexedDB storage (with extensive alias & fuzzy matching)
 * 2. Supabase Storage bucket download
 * 3. External HTTP/HTTPS URLs (including Google Drive & Docs links)
 * 4. Supabase documents & materials metadata lookup
 */
export async function resolveDocumentResource(
  pathOrUrl: string,
  docName?: string,
): Promise<ResolvedDocumentResource> {
  const raw = (pathOrUrl || "").trim();
  let clean = cleanStoragePath(raw);

  // If prefixed with drive:http(s), unwrap it
  if (clean.startsWith("drive:http://") || clean.startsWith("drive:https://")) {
    clean = clean.slice("drive:".length);
  }

  // If already a blob or data URL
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
    } catch (err) {
      console.warn(`Local cache check failed for key [${candidate}]:`, err);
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

  // 3. If full external URL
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

  // 4. If it looks like a Google Drive or Supabase public URL without protocol
  if (
    clean.includes("drive.google.com") ||
    clean.includes("docs.google.com") ||
    clean.includes(".supabase.co")
  ) {
    const url = `https://${clean.replace(/^https?:\/\//, "")}`;
    return {
      viewUrl: url,
      downloadUrl: url,
      isBlob: false,
      filename: docName || filename,
    };
  }

  // 5. Try downloading from Supabase Storage "documents" bucket
  try {
    const cleanStorageKey = clean
      .replace(/^storage:/, "")
      .replace(/^vault\//, "")
      .replace(/^documents\//, "");

    const { data: downloadedBlob, error: dlErr } = await supabase.storage
      .from("documents")
      .download(cleanStorageKey);

    if (!dlErr && downloadedBlob && downloadedBlob.size > 0) {
      await saveLocalFile(clean, downloadedBlob, docName || filename);
      const blobUrl = URL.createObjectURL(downloadedBlob);
      return {
        viewUrl: blobUrl,
        downloadUrl: blobUrl,
        blob: downloadedBlob,
        isBlob: true,
        filename: docName || filename,
      };
    }
  } catch (supabaseErr) {
    console.warn("Supabase storage bucket download notice:", supabaseErr);
  }

  // 6. Check if metadata exists in Supabase documents table with another storage_path or URL
  try {
    const { data: matchedDoc } = await supabase
      .from("documents")
      .select("*")
      .or(`storage_path.eq.${clean},storage_path.eq.${raw},name.eq.${docName || filename}`)
      .limit(1)
      .maybeSingle();

    if (matchedDoc && matchedDoc.storage_path) {
      const subPath = matchedDoc.storage_path;
      if (subPath !== clean && subPath !== raw) {
        // Recursive check once with the alternative path
        if (subPath.startsWith("http://") || subPath.startsWith("https://")) {
          return {
            viewUrl: subPath,
            downloadUrl: subPath,
            isBlob: false,
            filename: matchedDoc.name || docName || filename,
          };
        }
      }
    }
  } catch {
    // continue
  }

  throw new Error(
    "Unable to locate or load this document in local vault. The file may need to be uploaded again, or you can open it in a Google tab.",
  );
}

/** Legacy helper: returns a viewable URL */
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
