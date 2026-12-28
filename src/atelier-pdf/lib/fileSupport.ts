export const SUPPORTED_FILE_ACCEPT = [
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".markdown",
  ".rtf",
  ".html",
  ".htm",
  ".csv",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "text/html",
  "text/csv",
  "application/json",
  "application/rtf",
  "image/png",
  "image/jpeg",
  "image/webp",
].join(",");

const SUPPORTED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "txt",
  "md",
  "markdown",
  "rtf",
  "html",
  "htm",
  "csv",
  "json",
  "png",
  "jpg",
  "jpeg",
  "webp",
]);

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  if (idx === -1) return "";
  return fileName.slice(idx + 1).toLowerCase();
}

export function isSupportedDocumentFile(file: { name: string; type?: string }): boolean {
  const ext = getExtension(file.name);
  if (SUPPORTED_EXTENSIONS.has(ext)) return true;
  const mime = (file.type || "").toLowerCase();
  return (
    mime === "application/pdf" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime.startsWith("text/") ||
    mime === "application/json" ||
    mime === "application/rtf" ||
    mime === "image/png" ||
    mime === "image/jpeg" ||
    mime === "image/webp"
  );
}
