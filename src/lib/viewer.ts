/** Helpers for linking materials to the in-app viewers. */

export const ATELIER_PDF_APPLET_URL =
  "https://ai.studio/apps/12ea0016-fc56-4fde-ab3b-602b0591ca6d?fullscreenApplet=true";

const STORAGE_PREFIX = "storage:";

export function storedFileUrl(path: string): string {
  return `${STORAGE_PREFIX}${path}`;
}

export function isDocumentId(str: string | undefined | null): boolean {
  if (!str) return false;
  const trimmed = str.trim();
  return (
    trimmed.startsWith("doc_") ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)
  );
}

export function storagePathFromUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (isDocumentId(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith(STORAGE_PREFIX)) {
    return trimmed.slice(STORAGE_PREFIX.length);
  }
  const legacyBucketMatch =
    /\/storage\/v1\/object\/(?:public|sign)\/documents\/(.+?)(?:\?.*)?$/.exec(trimmed);
  if (legacyBucketMatch && legacyBucketMatch[1]) {
    return decodeURIComponent(legacyBucketMatch[1]);
  }
  // Check if it is a storage relative path like "userId/12345-file.pdf"
  if (
    !trimmed.startsWith("http://") &&
    !trimmed.startsWith("https://") &&
    !trimmed.startsWith("blob:") &&
    !trimmed.startsWith("data:") &&
    trimmed.includes("/")
  ) {
    return trimmed;
  }
  return null;
}

export type DocKind =
  "pdf" | "docx" | "pptx" | "xlsx" | "csv" | "office" | "text" | "image" | "other";

const EXT = /\.([a-z0-9]+)(?:$|[?#])/i;

export function fileExtension(nameOrUrl: string): string {
  const match = EXT.exec(nameOrUrl.trim());
  return match ? match[1]!.toLowerCase() : "";
}

export function isGoogleDriveUrl(raw: string): boolean {
  try {
    const url = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    const host = url.hostname.replace(/^www\./, "");
    return host === "drive.google.com" || host === "docs.google.com";
  } catch {
    return false;
  }
}

/** Classifies a file name (or URL) into the renderer that should handle it. */
export function docKind(nameOrUrl: string): DocKind {
  // If it's a Google Drive/Docs URL, check if it's a specific doc type
  if (isGoogleDriveUrl(nameOrUrl)) {
    const ext = fileExtension(nameOrUrl);
    if (ext === "pdf") return "pdf";
    return "other";
  }

  const ext = fileExtension(nameOrUrl);
  switch (ext) {
    case "pdf":
      return "pdf";
    case "docx":
    case "doc":
    case "rtf":
    case "odt":
      return "docx";
    case "pptx":
    case "ppt":
    case "odp":
      return "pptx";
    case "xlsx":
    case "xls":
    case "ods":
      return "xlsx";
    case "csv":
    case "tsv":
      return "csv";
    case "txt":
    case "md":
    case "markdown":
    case "json":
    case "log":
    case "xml":
    case "yaml":
    case "yml":
    case "html":
    case "css":
    case "js":
    case "ts":
      return "text";
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
    case "svg":
    case "gif":
    case "bmp":
      return "image";
    default:
      return "other";
  }
}

/** Sanitize and validate URLs for secure iframe/embed rendering. */
export function sanitizeViewerUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("vbscript:") ||
    trimmed.startsWith("data:text/html")
  ) {
    return null;
  }
  if (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:image/") ||
    trimmed.startsWith("data:application/pdf")
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export type GoogleDocType =
  "document" | "spreadsheet" | "presentation" | "drive_file" | "form" | null;

/** Detects specific Google Workspace document types. */
export function detectGoogleDocType(raw: string): GoogleDocType {
  if (!isGoogleDriveUrl(raw)) return null;
  try {
    const url = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    if (url.pathname.includes("/document/")) return "document";
    if (url.pathname.includes("/spreadsheets/")) return "spreadsheet";
    if (url.pathname.includes("/presentation/")) return "presentation";
    if (url.pathname.includes("/forms/")) return "form";
    if (url.pathname.includes("/file/d/") || url.searchParams.has("id")) return "drive_file";
    return "drive_file";
  } catch {
    return null;
  }
}

/** File types accepted by the in-app reader. */
export function isViewableDocumentName(name: string): boolean {
  return docKind(name) !== "other";
}

export function isPdfName(name: string): boolean {
  return docKind(name) === "pdf";
}

export function isDocxName(name: string): boolean {
  return docKind(name) === "docx";
}

/** Check if a URL is publicly accessible by external services (Google Docs / Office Viewer) */
export function isPublicUrl(raw: string | undefined | null): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (
    trimmed.startsWith("blob:") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("storage:") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("./")
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();

    // If it's already a Google Docs Viewer embed URL, inspect the wrapped target parameter
    if (host === "docs.google.com" && parsed.pathname.includes("/gview")) {
      const innerTarget = parsed.searchParams.get("url");
      if (!innerTarget || !isPublicUrl(innerTarget)) {
        return false;
      }
    }

    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.endsWith(".run.app") ||
      host.startsWith("192.168.") ||
      host.startsWith("10.") ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Microsoft Office Web Viewer embed — needs a publicly reachable URL. */
export function officeEmbedUrl(url: string): string {
  if (!isPublicUrl(url)) return url;
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
}

/** Google Docs Viewer embed — a broad fallback for PDFs and Office files on public URLs. */
export function gviewEmbedUrl(url: string): string {
  if (!isPublicUrl(url)) return url;
  return `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true`;
}

/** Google Drive / Docs links can be embedded through their preview endpoint. */
export function googlePreviewUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`);
    const host = url.hostname.replace(/^www\./, "");
    if (host !== "drive.google.com" && host !== "docs.google.com") return null;

    // Check for drive file id in path /file/d/{id} or query ?id={id}
    const fileMatch = /\/file\/d\/([^/]+)/.exec(url.pathname);
    if (fileMatch && fileMatch[1]) {
      return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
    }

    const docMatch = /\/document\/d\/([^/]+)/.exec(url.pathname);
    if (docMatch && docMatch[1]) {
      return `https://docs.google.com/document/d/${docMatch[1]}/preview`;
    }

    const sheetMatch = /\/spreadsheets\/d\/([^/]+)/.exec(url.pathname);
    if (sheetMatch && sheetMatch[1]) {
      return `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/preview`;
    }

    const presMatch = /\/presentation\/d\/([^/]+)/.exec(url.pathname);
    if (presMatch && presMatch[1]) {
      return `https://docs.google.com/presentation/d/${presMatch[1]}/preview`;
    }

    const id = url.searchParams.get("id");
    if (id) {
      return `https://drive.google.com/file/d/${id}/preview`;
    }

    if (url.pathname.endsWith("/preview")) return url.toString();
    if (url.pathname.endsWith("/view")) {
      return `${url.origin}${url.pathname.replace(/\/view$/, "/preview")}`;
    }
    if (url.pathname.endsWith("/edit")) {
      return `${url.origin}${url.pathname.replace(/\/edit$/, "/preview")}`;
    }

    return `${url.origin}${url.pathname}/preview`;
  } catch {
    return null;
  }
}

/** Generate a direct Google Docs Viewer or Google Drive / Web tab URL to open un-fetched or restricted documents */
export function googleViewerTabUrl(urlOrName: string, docName?: string): string {
  if (!urlOrName) {
    const q = docName || "document";
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  const trimmed = urlOrName.trim();
  if (isGoogleDriveUrl(trimmed)) {
    return trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return `https://docs.google.com/viewer?url=${encodeURIComponent(trimmed)}`;
  }

  // If it's a file name or path without http, search in Google / Google Drive
  const query = docName || trimmed.split("/").pop() || trimmed;
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

/**
 * Best embeddable preview for an external link: Google previews for Drive/Docs,
 * the Office Web Viewer for Office formats, and Google's document gateway for
 * everything else (many hosts block direct framing).
 */
export function embeddablePreviewUrl(raw: string): string | null {
  const google = googlePreviewUrl(raw);
  if (google) return google;
  if (!isPublicUrl(raw)) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const kind = docKind(url.pathname);
    if (kind === "office" || kind === "docx" || kind === "pptx" || kind === "xlsx") {
      return officeEmbedUrl(url.toString());
    }
    return gviewEmbedUrl(url.toString());
  } catch {
    return null;
  }
}
