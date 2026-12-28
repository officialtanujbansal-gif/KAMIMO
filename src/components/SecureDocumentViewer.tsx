import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  detectGoogleDocType,
  docKind,
  googlePreviewUrl,
  googleViewerTabUrl,
  gviewEmbedUrl,
  isGoogleDriveUrl,
  isPublicUrl,
  officeEmbedUrl,
  sanitizeViewerUrl,
  type DocKind,
  type GoogleDocType,
} from "@/lib/viewer";
import { pdfjsLib } from "@/lib/pdfWorker";
import { AcademicDocumentSkeleton } from "@/components/AcademicDocumentSkeleton";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { updateDocumentTelemetry } from "@/lib/sessionTelemetry";
import { getActiveUserId } from "@/lib/userPrivateState";
import { syncVaultSnapshotToPcFolder } from "@/lib/pcStorage";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  HardDrive,
  Key,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  PenTool,
  Presentation,
  Printer,
  Quote,
  RefreshCw,
  RotateCw,
  Rows,
  Search,
  Sparkles,
  Square,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";

/* ------------------------------------------------------------------ *
 * Types & Data Structures
 * ------------------------------------------------------------------ */

export type ReadingTheme = "parchment" | "daylight" | "nocturnal";
export type LayoutMode = "continuous" | "single";

export interface SecureDocumentViewerProps {
  src: string;
  title?: string;
  name?: string;
  docType?: DocKind;
  fallbackUrl?: string;
  author?: string;
  subjectName?: string;
  className?: string;
  initialViewMode?: "canvas" | "embed";
  allowDownload?: boolean;
  hideEmbeddedNotes?: boolean;
  onDownload?: () => void;
  onOpenLocalFile?: () => void;
  onSaveCopyToPc?: () => void;
  onSaveToLibrary?: () => void;
  onExtractedPageText?: (text: string, pageNumber: number) => void;
  onPageChange?: (page: number, totalPages: number) => void;
}

type PdfPageProxy = {
  pageNumber: number;
  getViewport: (options: { scale: number; rotation?: number }) => {
    width: number;
    height: number;
  };
  render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
    promise: Promise<void>;
    cancel?: () => void;
  };
  getTextContent: () => Promise<{
    items: Array<{ str?: string }>;
  }>;
};

type PdfDocumentProxy = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxy>;
  destroy?: () => Promise<void>;
};

// Global in-memory cache for ultra-fast document switching & re-renders
const globalPdfDocCache = new Map<string, PdfDocumentProxy>();

/* ------------------------------------------------------------------ *
 * Helper: URL Resolution & Embed Architecture
 * ------------------------------------------------------------------ */

function resolveSecureDocSource(
  rawSrc: string,
  docName?: string,
  docTypeProp?: string,
): {
  embedUrl: string;
  originalTarget: string;
  isGoogleDoc: boolean;
  googleType: GoogleDocType;
  isDirectPdf: boolean;
  isLocalOrBlob: boolean;
} {
  const sanitized = sanitizeViewerUrl(rawSrc) || rawSrc;
  const isGoogle = isGoogleDriveUrl(sanitized);
  const gType = detectGoogleDocType(sanitized);
  const kind = docKind(sanitized);
  const nameKind = docName ? docKind(docName) : "other";

  const isNonPdfKind =
    docTypeProp === "docx" ||
    docTypeProp === "xlsx" ||
    docTypeProp === "pptx" ||
    docTypeProp === "csv" ||
    docTypeProp === "office" ||
    docTypeProp === "image" ||
    docTypeProp === "text" ||
    nameKind === "docx" ||
    nameKind === "xlsx" ||
    nameKind === "pptx" ||
    nameKind === "csv" ||
    nameKind === "office" ||
    nameKind === "image" ||
    nameKind === "text" ||
    kind === "docx" ||
    kind === "xlsx" ||
    kind === "pptx" ||
    kind === "csv" ||
    kind === "office" ||
    kind === "image" ||
    kind === "text";

  const isPdf =
    docTypeProp === "pdf" ||
    kind === "pdf" ||
    nameKind === "pdf" ||
    sanitized.toLowerCase().includes(".pdf") ||
    (docName ? docName.toLowerCase().endsWith(".pdf") : false) ||
    (sanitized.startsWith("blob:") && !isNonPdfKind);

  const isLocal = !isPublicUrl(sanitized);

  // If it's a Google Docs / Sheets / Slides / Drive URL
  if (isGoogle) {
    const preview = googlePreviewUrl(sanitized);
    return {
      embedUrl: preview || sanitized,
      originalTarget: sanitized,
      isGoogleDoc: true,
      googleType: gType,
      isDirectPdf: false,
      isLocalOrBlob: false,
    };
  }

  // Unwrap pre-wrapped gateway URLs if local
  let effective = sanitized;
  if (sanitized.includes("docs.google.com/gview")) {
    try {
      const parsed = new URL(sanitized);
      const inner = parsed.searchParams.get("url");
      if (inner && !isPublicUrl(inner)) {
        effective = inner;
      }
    } catch {
      // ignore
    }
  }

  const isOfficeFile =
    kind === "docx" ||
    kind === "pptx" ||
    kind === "xlsx" ||
    nameKind === "docx" ||
    nameKind === "pptx" ||
    nameKind === "xlsx";

  // For public Office files, wrap with Microsoft Office Web Viewer
  if (isPublicUrl(effective) && isOfficeFile) {
    return {
      embedUrl: officeEmbedUrl(effective),
      originalTarget: effective,
      isGoogleDoc: false,
      googleType: null,
      isDirectPdf: false,
      isLocalOrBlob: false,
    };
  }

  // For other public web files that are not PDFs, wrap with Google Docs Viewer Gateway
  if (!isPdf && isPublicUrl(effective) && kind === "other") {
    return {
      embedUrl: gviewEmbedUrl(effective),
      originalTarget: effective,
      isGoogleDoc: false,
      googleType: null,
      isDirectPdf: false,
      isLocalOrBlob: false,
    };
  }

  return {
    embedUrl: effective,
    originalTarget: effective,
    isGoogleDoc: false,
    googleType: null,
    isDirectPdf: isPdf,
    isLocalOrBlob: isLocal,
  };
}

/* ------------------------------------------------------------------ *
 * Main SecureDocumentViewer (Reconstructed Pure HTML5 Canvas Reader)
 * ------------------------------------------------------------------ */

export function SecureDocumentViewer({
  src,
  title,
  name,
  docType,
  fallbackUrl,
  author,
  subjectName,
  className,
  initialViewMode,
  allowDownload = true,
  hideEmbeddedNotes = false,
  onDownload,
  onOpenLocalFile,
  onSaveCopyToPc,
  onSaveToLibrary,
  onExtractedPageText,
  onPageChange,
}: SecureDocumentViewerProps) {
  const onExtractedPageTextRef = useRef(onExtractedPageText);
  onExtractedPageTextRef.current = onExtractedPageText;
  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;
  const lastEmittedPageRef = useRef<{ page: number; total: number } | null>(null);
  const lastEmittedTextRef = useRef<{ page: number; text: string } | null>(null);

  const docTitle = title || name || "Scholarly Manuscript";
  const { embedUrl, originalTarget, isGoogleDoc, googleType, isDirectPdf } = useMemo(
    () => resolveSecureDocSource(src, docTitle, docType),
    [src, docTitle, docType],
  );

  // View engine: PDFs default to pure HTML5 Canvas.
  const [viewEngine, setViewEngine] = useState<"canvas" | "embed">(() => {
    if (isGoogleDoc) return "embed";
    if (initialViewMode) return initialViewMode;
    return isDirectPdf ? "canvas" : "embed";
  });

  // Keep viewEngine strictly aligned with document type
  useEffect(() => {
    if (isGoogleDoc) {
      setViewEngine("embed");
    } else if (isDirectPdf && !initialViewMode) {
      setViewEngine("canvas");
    }
  }, [isGoogleDoc, isDirectPdf, initialViewMode]);

  // UI state (default Kamimo reading surface synced with site theme)
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>(() => {
    if (typeof document !== "undefined" && document.documentElement.classList.contains("dark")) {
      return "nocturnal";
    }
    return "parchment";
  });
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("continuous");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // PDF Document State
  const [pdfDoc, setPdfDoc] = useState<PdfDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1.15);
  const [rotation, setRotation] = useState(0);
  const [fitMode, setFitMode] = useState<"width" | "page" | "custom">("width");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pdfErrorType, setPdfErrorType] = useState<
    "cors" | "empty" | "corrupt" | "missing" | "generic"
  >("generic");
  const [isPasswordProtected, setIsPasswordProtected] = useState(false);
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [isFrameLoading, setIsFrameLoading] = useState(true);
  const [frameLoadFailed, setFrameLoadFailed] = useState(false);
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findMatches, setFindMatches] = useState<number[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [isSearchingPdf, setIsSearchingPdf] = useState(false);
  const [currentPageText, setCurrentPageText] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const pageTextCacheRef = useRef<Map<number, string>>(new Map());

  // Stable PC key (prefer document name/title when src is ephemeral blob: URL)
  const stableDocKey = useMemo(() => {
    const base = originalTarget.startsWith("blob:") ? docTitle : originalTarget || docTitle;
    return encodeURIComponent(base);
  }, [originalTarget, docTitle]);

  const notesStorageKey = `atheneum_marginalia_${stableDocKey}`;
  const legacyNotesKey = `atheneum_notes_${encodeURIComponent(originalTarget || src)}`;
  const pagePosStorageKey = `atheneum_doc_pos_${stableDocKey}`;
  const [notes, setNotes] = useState("");

  useEffect(() => {
    try {
      const saved =
        localStorage.getItem(notesStorageKey) ?? localStorage.getItem(legacyNotesKey) ?? "";
      setNotes(saved);
    } catch {
      setNotes("");
    }
  }, [notesStorageKey, legacyNotesKey]);

  const handleSaveNotes = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(notesStorageKey, val);
      void syncVaultSnapshotToPcFolder(getActiveUserId());
    } catch {
      // ignore
    }
  };

  // Restore saved reading page when PDF finishes loading
  const restoredForDocRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pdfDoc || restoredForDocRef.current === stableDocKey) return;
    restoredForDocRef.current = stableDocKey;
    try {
      const savedPageRaw = localStorage.getItem(pagePosStorageKey);
      const savedPage = savedPageRaw ? Number.parseInt(savedPageRaw, 10) : 1;
      if (savedPage > 1 && savedPage <= pdfDoc.numPages) {
        setCurrentPage(savedPage);
        setPageInput(String(savedPage));
        if (layoutMode === "continuous") {
          window.setTimeout(() => {
            const pageEl = document.getElementById(`pdf-page-wrapper-${savedPage}`);
            pageEl?.scrollIntoView({ behavior: "auto", block: "start" });
          }, 150);
        }
      }
    } catch {
      // ignore
    }
  }, [pdfDoc, stableDocKey, pagePosStorageKey, layoutMode]);

  // Reset page text cache when document changes
  useEffect(() => {
    pageTextCacheRef.current = new Map();
    lastEmittedPageRef.current = null;
    lastEmittedTextRef.current = null;
    setFindMatches([]);
    setActiveMatchIdx(0);
    setCurrentPageText("");
  }, [pdfDoc]);

  // Extract active page text for Kamimo AI & search grounding
  useEffect(() => {
    if (!pdfDoc || viewEngine !== "canvas") return;
    let cancelled = false;

    const emitText = (text: string) => {
      setCurrentPageText((prev) => (prev === text ? prev : text));
      const last = lastEmittedTextRef.current;
      if (!last || last.page !== currentPage || last.text !== text) {
        lastEmittedTextRef.current = { page: currentPage, text };
        onExtractedPageTextRef.current?.(text, currentPage);
      }
    };

    const cached = pageTextCacheRef.current.get(currentPage);
    if (cached !== undefined) {
      emitText(cached);
      return;
    }

    (async () => {
      try {
        const p = await pdfDoc.getPage(currentPage);
        const content = await p.getTextContent();
        const extracted = content.items
          .map((item) => item.str || "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (!cancelled) {
          pageTextCacheRef.current.set(currentPage, extracted);
          emitText(extracted);
        }
      } catch {
        // ignore extraction errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, currentPage, viewEngine]);

  // Persist current page to PC storage + telemetry
  useEffect(() => {
    if (pdfDoc && currentPage >= 1) {
      try {
        localStorage.setItem(pagePosStorageKey, String(currentPage));
      } catch {
        // ignore
      }
      const total = numPages || pdfDoc.numPages || 1;
      const last = lastEmittedPageRef.current;
      if (!last || last.page !== currentPage || last.total !== total) {
        lastEmittedPageRef.current = { page: currentPage, total };
        onPageChangeRef.current?.(currentPage, total);
      }
    }
    if (docTitle) {
      updateDocumentTelemetry({
        subjectName,
        documentTitle: docTitle,
        currentPage,
        totalPages: numPages || 1,
      });
    }
  }, [pdfDoc, pagePosStorageKey, docTitle, subjectName, currentPage, numPages]);

  // Fullscreen listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen();
    }
  }, []);

  // Iframe watchdog timer: catch silent X-Frame-Options blocking or hanging previews
  useEffect(() => {
    if (viewEngine !== "embed") return;
    setIsFrameLoading(true);
    setFrameLoadFailed(false);

    const timer = setTimeout(() => {
      setIsFrameLoading(false);
    }, 7500);

    return () => clearTimeout(timer);
  }, [viewEngine, embedUrl, reloadKey]);

  /* ------------------------------------------------------------------ *
   * Core PDF Loader: In-Memory Cache + Fast Worker Parsing + Password
   * ------------------------------------------------------------------ */
  const loadPdf = useCallback(
    async (providedPassword?: string) => {
      if (!isDirectPdf && viewEngine !== "canvas") return;
      setPdfLoading(true);
      setPdfError(null);
      setPasswordError(null);
      setThumbnails([]);

      // Helper to test for PDF.js password exception
      const isPassException = (err: unknown) => {
        if (!err) return false;
        if (typeof err === "object") {
          const e = err as { name?: string; code?: number; message?: string };
          if (e.name === "PasswordException") return true;
          if (e.code === 1 || e.code === 2) return true;
          if (typeof e.message === "string" && e.message.toLowerCase().includes("password"))
            return true;
        }
        return false;
      };

      // Check fast in-memory cache first (only if no password provided)
      if (!providedPassword && globalPdfDocCache.has(originalTarget)) {
        const cached = globalPdfDocCache.get(originalTarget)!;
        setPdfDoc(cached);
        setNumPages(cached.numPages);
        setCurrentPage(1);
        setPageInput("1");
        setIsPasswordProtected(false);
        setPdfLoading(false);
        return;
      }

      try {
        let loaded: PdfDocumentProxy | null = null;

        // Step 1: For blob / data URLs, immediately read into an in-memory Uint8Array
        // (bypasses cross-origin / cross-thread iframe Web Worker blob URL restrictions)
        if (originalTarget.startsWith("blob:") || originalTarget.startsWith("data:")) {
          try {
            const resp = await fetch(originalTarget);
            if (resp.ok) {
              const buffer = await resp.arrayBuffer();
              if (buffer.byteLength > 0) {
                const loadingTask = pdfjsLib.getDocument({
                  data: new Uint8Array(buffer),
                  password: providedPassword,
                  cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/cmaps/`,
                  cMapPacked: true,
                  standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/standard_fonts/`,
                  verbosity: 0,
                });
                loaded = (await loadingTask.promise) as unknown as PdfDocumentProxy;
              }
            }
          } catch (blobBufferErr) {
            if (isPassException(blobBufferErr)) throw blobBufferErr;
            console.warn("ArrayBuffer direct load fallback:", blobBufferErr);
          }
        }

        // Step 2: Direct Worker loading
        if (!loaded) {
          try {
            const loadingTask = pdfjsLib.getDocument({
              url: originalTarget,
              password: providedPassword,
              withCredentials: false,
              cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/cmaps/`,
              cMapPacked: true,
              standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/standard_fonts/`,
              verbosity: 0,
            });
            loaded = (await loadingTask.promise) as unknown as PdfDocumentProxy;
          } catch (directErr) {
            if (isPassException(directErr)) throw directErr;
            console.warn("Direct worker URL load notice:", directErr);
          }
        }

        // Step 3: Remote ArrayBuffer fetch fallback for regular URLs
        if (!loaded && !originalTarget.startsWith("blob:") && !originalTarget.startsWith("data:")) {
          try {
            const resp = await fetch(originalTarget);
            if (resp.ok) {
              const buffer = await resp.arrayBuffer();
              if (buffer.byteLength > 0) {
                const loadingTask = pdfjsLib.getDocument({
                  data: new Uint8Array(buffer),
                  password: providedPassword,
                  cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/cmaps/`,
                  cMapPacked: true,
                  standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjsLib.version || "6.2.108"}/standard_fonts/`,
                  verbosity: 0,
                });
                loaded = (await loadingTask.promise) as unknown as PdfDocumentProxy;
              } else {
                throw new Error("EMPTY_FILE_BUFFER");
              }
            }
          } catch (fetchErr) {
            if (isPassException(fetchErr)) throw fetchErr;
            if (fetchErr instanceof Error && fetchErr.message === "EMPTY_FILE_BUFFER")
              throw fetchErr;
            console.warn("Remote ArrayBuffer fetch fallback:", fetchErr);
          }
        }

        if (loaded) {
          if (!providedPassword) {
            globalPdfDocCache.set(originalTarget, loaded);
          }
          setPdfDoc(loaded);
          setNumPages(loaded.numPages);
          setCurrentPage(1);
          setPageInput("1");
          setIsPasswordProtected(false);
          setPasswordError(null);
          setPdfLoading(false);
          setIsUnlocking(false);
        }
      } catch (err: unknown) {
        console.warn("PDF.js Canvas Engine parsing notice:", err);
        setPdfLoading(false);
        setIsUnlocking(false);

        if (isPassException(err)) {
          setIsPasswordProtected(true);
          setPdfError(null);
          if (providedPassword) {
            setPasswordError("Incorrect document password. Please try again.");
          }
          return;
        }

        setIsPasswordProtected(false);
        const errStr = String((err as Error)?.message || err || "").toLowerCase();
        const errName = (err as { name?: string })?.name || "";

        if (errStr.includes("empty_file_buffer") || errStr.includes("0 bytes")) {
          setPdfErrorType("empty");
          setPdfError("This PDF document is empty (0 bytes) or could not be read.");
        } else if (
          errName === "InvalidPDFException" ||
          errStr.includes("invalid pdf") ||
          errStr.includes("bad xref")
        ) {
          setPdfErrorType("corrupt");
          setPdfError("This file does not appear to be a valid or intact PDF document.");
        } else if (
          errName === "MissingPDFException" ||
          errStr.includes("missing pdf") ||
          errStr.includes("404")
        ) {
          setPdfErrorType("missing");
          setPdfError(
            "The requested PDF document could not be located or retrieved (404 Not Found).",
          );
        } else if (
          errStr.includes("cors") ||
          errStr.includes("failed to fetch") ||
          errStr.includes("network")
        ) {
          setPdfErrorType("cors");
          setPdfError(
            "This remote host enforces CORS restrictions or is not reachable directly in memory.",
          );
        } else {
          setPdfErrorType("generic");
          setPdfError((err as Error)?.message || "Unable to parse this PDF manuscript in memory.");
        }
      }
    },
    [originalTarget, isDirectPdf, viewEngine],
  );

  useEffect(() => {
    void loadPdf();
  }, [loadPdf, reloadKey]);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) {
      setPasswordError("Please enter the document password.");
      return;
    }
    setIsUnlocking(true);
    void loadPdf(passwordInput.trim());
  };

  /* ------------------------------------------------------------------ *
   * Background Page Thumbnail Generator
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!pdfDoc || !showThumbnails) return;
    let isCancelled = false;

    (async () => {
      const maxThumbs = Math.min(pdfDoc.numPages, 40);
      const generated: string[] = [];

      for (let i = 1; i <= maxThumbs; i += 1) {
        if (isCancelled) return;
        try {
          const p = await pdfDoc.getPage(i);
          const vp = p.getViewport({ scale: 0.16, rotation: 0 });
          const offscreen = document.createElement("canvas");
          offscreen.width = Math.ceil(vp.width);
          offscreen.height = Math.ceil(vp.height);
          const ctx = offscreen.getContext("2d");
          if (!ctx) continue;
          await p.render({ canvasContext: ctx, viewport: vp }).promise;
          generated.push(offscreen.toDataURL("image/jpeg", 0.65));
        } catch {
          // ignore single page failure
        }
      }
      if (!isCancelled) setThumbnails(generated);
    })();

    return () => {
      isCancelled = true;
    };
  }, [pdfDoc, showThumbnails]);

  /* ------------------------------------------------------------------ *
   * Page Navigation Handlers
   * ------------------------------------------------------------------ */
  const handlePageChange = useCallback(
    (targetPage: number) => {
      if (!pdfDoc) return;
      const clamped = Math.max(1, Math.min(pdfDoc.numPages, targetPage));
      setCurrentPage(clamped);
      setPageInput(String(clamped));

      if (layoutMode === "continuous") {
        const pageEl = document.getElementById(`pdf-page-wrapper-${clamped}`);
        if (pageEl) {
          pageEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    },
    [pdfDoc, layoutMode],
  );

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      handlePageChange(parsed);
    }
  };

  // In-PDF Find Text Search across all pages
  const runPdfTextSearch = useCallback(
    async (query: string) => {
      const q = query.trim().toLowerCase();
      if (!pdfDoc || !q) {
        setFindMatches([]);
        setActiveMatchIdx(0);
        return;
      }
      setIsSearchingPdf(true);
      try {
        const matchedPages: number[] = [];
        for (let i = 1; i <= pdfDoc.numPages; i += 1) {
          let txt = pageTextCacheRef.current.get(i);
          if (txt === undefined) {
            const p = await pdfDoc.getPage(i);
            const content = await p.getTextContent();
            txt = content.items
              .map((item) => item.str || "")
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
            pageTextCacheRef.current.set(i, txt);
          }
          if (txt.toLowerCase().includes(q)) {
            matchedPages.push(i);
          }
        }
        setFindMatches(matchedPages);
        setActiveMatchIdx(0);
        if (matchedPages.length > 0 && matchedPages[0]) {
          handlePageChange(matchedPages[0]);
        }
      } finally {
        setIsSearchingPdf(false);
      }
    },
    [pdfDoc, handlePageChange],
  );

  const cycleFindMatch = (delta: number) => {
    if (findMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + findMatches.length) % findMatches.length;
    setActiveMatchIdx(nextIdx);
    const target = findMatches[nextIdx];
    if (target) handlePageChange(target);
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (!pdfDoc || viewEngine !== "canvas") return;

      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        e.preventDefault();
        handlePageChange(currentPage + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        e.preventDefault();
        handlePageChange(currentPage - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        handlePageChange(1);
      } else if (e.key === "End") {
        e.preventDefault();
        handlePageChange(numPages);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        setFitMode("custom");
        setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))));
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        setFitMode("custom");
        setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))));
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key.toLowerCase() === "t") {
        e.preventDefault();
        setShowThumbnails((v) => !v);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pdfDoc, viewEngine, currentPage, numPages, handlePageChange, toggleFullscreen]);

  // Handle Print Action
  const handlePrint = () => {
    if (isDirectPdf && viewEngine === "canvas") {
      window.print();
    } else {
      window.print();
    }
  };

  // Google Doc / Workspace Label
  const badgeLabel = useMemo(() => {
    if (isGoogleDoc) {
      switch (googleType) {
        case "document":
          return {
            label: "Google Doc",
            icon: FileText,
            color: "text-primary",
          };
        case "spreadsheet":
          return {
            label: "Google Sheet",
            icon: FileSpreadsheet,
            color: "text-emerald-700 dark:text-emerald-400",
          };
        case "presentation":
          return {
            label: "Google Slides",
            icon: Presentation,
            color: "text-primary",
          };
        case "form":
          return {
            label: "Google Form",
            icon: FileText,
            color: "text-primary",
          };
        default:
          return {
            label: "Google Drive",
            icon: Globe,
            color: "text-primary",
          };
      }
    }
    if (isDirectPdf) {
      return {
        label: "PDF Manuscript",
        icon: BookOpen,
        color: "text-primary",
      };
    }
    const kind = docType || docKind(originalTarget);
    return {
      label: kind.toUpperCase(),
      icon: FileCode,
      color: "text-muted-foreground",
    };
  }, [isGoogleDoc, googleType, isDirectPdf, docType, originalTarget]);

  // Kamimo Reading Desk Surface Styling
  const themeClasses = {
    parchment: "bg-[#EFECE6] text-[#141416] dark:bg-[#0D0D0F] dark:text-[#F3F2EE]",
    daylight: "bg-[#F9F8F6] text-[#141416] dark:bg-[#121214] dark:text-[#F3F2EE]",
    nocturnal: "bg-[#0D0D0F] text-[#F3F2EE]",
  }[readingTheme];

  const effectiveFallbackUrl =
    fallbackUrl || (isPublicUrl(originalTarget) ? originalTarget : undefined);
  const effectiveGoogleTabUrl = googleViewerTabUrl(
    originalTarget || fallbackUrl || src || "",
    docTitle,
  );

  return (
    <TooltipProvider delayDuration={200}>
      <div
        ref={containerRef}
        className={cn(
          "relative flex flex-col w-full overflow-hidden rounded-xl border border-border bg-card transition-all",
          isFullscreen
            ? "fixed inset-0 z-50 h-screen rounded-none border-0 p-3 bg-background"
            : "h-[84vh]",
          className,
        )}
      >
        {/* ========================================================== */}
        {/* 1. Header Toolbar: Kamimo PDF Controls & PC Actions       */}
        {/* ========================================================== */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2 text-xs shrink-0">
          {/* Left Section: Document Title & Kind */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1">
              <badgeLabel.icon className={cn("h-3.5 w-3.5 shrink-0", badgeLabel.color)} />
              <span className="font-serif font-medium text-foreground truncate max-w-[140px] sm:max-w-[240px]">
                {docTitle}
              </span>
            </div>

            <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {badgeLabel.label}
            </span>

            {onOpenLocalFile && (
              <Button
                variant="outline"
                size="sm"
                onClick={onOpenLocalFile}
                className="h-7 px-2 text-[11px] gap-1.5 bg-background hover:border-primary/40"
              >
                <FolderOpen className="h-3 w-3 text-primary" />
                <span className="hidden md:inline">Open PDF from PC</span>
              </Button>
            )}
          </div>

          {/* Right Section: Tool Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* View Engine Selector (If PDF) */}
            {isDirectPdf && (
              <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
                <Button
                  variant={viewEngine === "canvas" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setViewEngine("canvas")}
                >
                  <Eye className="mr-1 h-3 w-3" /> Canvas
                </Button>
                {isPublicUrl(originalTarget) && (
                  <Button
                    variant={viewEngine === "embed" ? "secondary" : "ghost"}
                    size="sm"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setViewEngine("embed")}
                  >
                    <Globe className="mr-1 h-3 w-3" /> Google Preview
                  </Button>
                )}
              </div>
            )}

            {onSaveCopyToPc && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onSaveCopyToPc}
                    className="h-7 gap-1.5 px-2 text-[11px] bg-background hover:border-primary/40"
                  >
                    <HardDrive className="h-3 w-3 text-primary" />
                    <span className="hidden lg:inline">Save Copy to PC</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Save a copy directly to your PC</TooltipContent>
              </Tooltip>
            )}

            {onSaveToLibrary && (
              <Button
                variant="outline"
                size="sm"
                onClick={onSaveToLibrary}
                className="h-7 gap-1 px-2 text-[11px] border-primary/40 text-primary bg-primary/5 hover:bg-primary/10"
              >
                <BookOpen className="h-3 w-3" />
                <span className="hidden xl:inline">Save to Subject</span>
              </Button>
            )}

            {/* Ask AI Tutor in Floating Popup */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 px-2.5 text-xs border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
                  onClick={() =>
                    openAiAssistant({
                      documentName: docTitle,
                      subject: subjectName,
                      screenText: currentPageText
                        ? `[Page ${currentPage} of ${docTitle}]\n${currentPageText.slice(0, 3000)}`
                        : undefined,
                      initialQuestion: `Summarize page ${currentPage} of ${docTitle}`,
                    })
                  }
                >
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline font-medium">AI Apps</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Open AI Apps (Gemini, ChatGPT, Claude &amp; more) with current page text
              </TooltipContent>
            </Tooltip>

            {/* Reading Atmosphere Theme Picker */}
            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                      {readingTheme === "parchment" && (
                        <Sparkles className="h-3.5 w-3.5 text-primary" />
                      )}
                      {readingTheme === "daylight" && <Sun className="h-3.5 w-3.5 text-primary" />}
                      {readingTheme === "nocturnal" && (
                        <Moon className="h-3.5 w-3.5 text-primary" />
                      )}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Reading Atmosphere</TooltipContent>
              </Tooltip>
              <PopoverContent className="w-52 p-2 font-sans" align="end">
                <p className="px-2 py-1 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
                  Atmosphere
                </p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setReadingTheme("parchment")}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-left transition-colors",
                      readingTheme === "parchment"
                        ? "bg-accent font-medium text-accent-foreground"
                        : "hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#EFECE6] border border-[#2563EB]/60" />
                      Kamimo Paper
                    </span>
                    {readingTheme === "parchment" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingTheme("daylight")}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-left transition-colors",
                      readingTheme === "daylight"
                        ? "bg-accent font-medium text-accent-foreground"
                        : "hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#FFFFFF] border border-[#E2DFD7]" />
                      Crisp Daylight
                    </span>
                    {readingTheme === "daylight" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingTheme("nocturnal")}
                    className={cn(
                      "flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs text-left transition-colors",
                      readingTheme === "nocturnal"
                        ? "bg-accent font-medium text-accent-foreground"
                        : "hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-xs bg-[#121214] border border-[#2D2D32]" />
                      Kamimo Charcoal
                    </span>
                    {readingTheme === "nocturnal" && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                </div>
              </PopoverContent>
            </Popover>

            {/* Academic Citation Dialog */}
            <CitationDialog
              title={docTitle}
              author={author}
              subject={subjectName}
              url={originalTarget}
            />

            {/* Scholar Marginalia Toggle (hidden when Studio drawer owns marginalia) */}
            {!hideEmbeddedNotes && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant={showNotes ? "secondary" : "ghost"}
                    size="sm"
                    className={cn("h-7 px-2 text-xs", showNotes && "bg-primary/10 text-primary")}
                    onClick={() => setShowNotes((v) => !v)}
                  >
                    <PenTool className="mr-1 h-3 w-3" />
                    <span className="hidden sm:inline">Marginalia</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Study Notes & Marginalia</TooltipContent>
              </Tooltip>
            )}

            {/* Reload View */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => {
                    setIsFrameLoading(true);
                    setFrameLoadFailed(false);
                    setReloadKey((k) => k + 1);
                    toast.info("Refreshed manuscript view");
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Refresh view</TooltipContent>
            </Tooltip>

            {/* External Original Link (only if download/external access allowed) */}
            {allowDownload && effectiveFallbackUrl && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant="ghost" size="sm" className="h-7 w-7 p-0">
                    <a href={effectiveFallbackUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                    </a>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Open in new tab</TooltipContent>
              </Tooltip>
            )}

            {/* Download (only if allowed by owner share policy) */}
            {allowDownload && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0"
                    onClick={() => {
                      if (onDownload) {
                        onDownload();
                      } else if (originalTarget) {
                        const a = document.createElement("a");
                        a.href = originalTarget;
                        a.download = docTitle.replace(/[^a-zA-Z0-9.-]/g, "_");
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        toast.success("Download started");
                      }
                    }}
                  >
                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Download file</TooltipContent>
              </Tooltip>
            )}

            {/* Print */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={handlePrint}>
                  <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Print manuscript</TooltipContent>
            </Tooltip>

            {/* Fullscreen */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={toggleFullscreen}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* ========================================================== */}
        {/* 2. Secondary Toolbar: Navigation & Zoom in Canvas Mode     */}
        {/* ========================================================== */}
        {isDirectPdf && viewEngine === "canvas" && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 bg-muted/30 px-3 py-1.5 text-xs shrink-0">
            {/* Page Nav & Continuous Layout Switch */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Button
                variant={showThumbnails ? "secondary" : "ghost"}
                size="sm"
                className={cn("h-6 px-2 text-[11px]", showThumbnails && "bg-accent")}
                onClick={() => setShowThumbnails((v) => !v)}
                title="Toggle Page Thumbnails (T)"
              >
                <Layers className="mr-1 h-3 w-3" />
                <span className="hidden sm:inline">Thumbnails</span>
              </Button>

              <div className="flex items-center rounded-md border border-border/60 bg-background/80 p-0.5">
                <Button
                  variant={layoutMode === "continuous" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-5 px-1.5 text-[10px]"
                  onClick={() => setLayoutMode("continuous")}
                  title="Continuous Scroll Reading"
                >
                  <Rows className="mr-1 h-3 w-3" /> Scroll
                </Button>
                <Button
                  variant={layoutMode === "single" ? "secondary" : "ghost"}
                  size="sm"
                  className="h-5 px-1.5 text-[10px]"
                  onClick={() => setLayoutMode("single")}
                  title="Single Page Presentation"
                >
                  <Square className="mr-1 h-3 w-3" /> Page
                </Button>
              </div>

              <div className="h-3.5 w-px bg-border/60 mx-1 hidden sm:block" />

              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(1)}
                title="First Page (Home)"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                title="Previous Page (ArrowLeft / PageUp)"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>

              <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1">
                <Input
                  type="text"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={handlePageInputSubmit}
                  className="h-6 w-12 px-1 text-center font-mono text-xs"
                />
                <span className="text-muted-foreground font-serif">/ {numPages || 1}</span>
              </form>

              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                disabled={currentPage >= numPages}
                onClick={() => handlePageChange(currentPage + 1)}
                title="Next Page (ArrowRight / PageDown)"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                disabled={currentPage >= numPages}
                onClick={() => handlePageChange(numPages)}
                title="Last Page (End)"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            {/* Zoom, Fit & Rotate Controls */}
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-xs"
                onClick={() => {
                  setFitMode("custom");
                  setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))));
                }}
                title="Zoom Out (-)"
              >
                <ZoomOut className="h-3 w-3" />
              </Button>

              <span className="font-mono text-[11px] text-muted-foreground min-w-[36px] text-center">
                {Math.round(zoom * 100)}%
              </span>

              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-1.5 text-xs"
                onClick={() => {
                  setFitMode("custom");
                  setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))));
                }}
                title="Zoom In (+)"
              >
                <ZoomIn className="h-3 w-3" />
              </Button>

              <Button
                variant={fitMode === "width" ? "secondary" : "ghost"}
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => setFitMode("width")}
                title="Fit Width"
              >
                Fit Width
              </Button>
              <Button
                variant={fitMode === "page" ? "secondary" : "ghost"}
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() => setFitMode("page")}
                title="Fit Page"
              >
                Fit Page
              </Button>

              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate 90° (R)"
              >
                <RotateCw className="h-3 w-3" />
              </Button>

              <Button
                variant={showFindBar ? "secondary" : "ghost"}
                size="sm"
                className={cn("h-6 px-2 text-[11px]", showFindBar && "bg-primary/10 text-primary")}
                onClick={() => setShowFindBar((v) => !v)}
                title="Find text inside PDF"
              >
                <Search className="mr-1 h-3 w-3" />
                <span className="hidden md:inline">Find</span>
              </Button>
            </div>
          </div>
        )}

        {/* Optional In-PDF Search Bar */}
        {isDirectPdf && viewEngine === "canvas" && showFindBar && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3 py-1.5 text-xs shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runPdfTextSearch(findQuery);
              }}
              className="flex items-center gap-1.5 flex-1 max-w-md"
            >
              <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <Input
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Find keyword or quote in PDF…"
                className="h-7 text-xs bg-card"
                autoFocus
              />
              <Button type="submit" size="sm" variant="outline" className="h-7 px-2.5 text-xs">
                {isSearchingPdf ? <Loader2 className="h-3 w-3 animate-spin" /> : "Find"}
              </Button>
            </form>

            <div className="flex items-center gap-2 text-[11px] font-mono text-muted-foreground tabular-nums">
              {findMatches.length > 0 ? (
                <>
                  <span>
                    Match {activeMatchIdx + 1} of {findMatches.length} (p.
                    {findMatches[activeMatchIdx]})
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() => cycleFindMatch(-1)}
                    aria-label="Previous match"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() => cycleFindMatch(1)}
                    aria-label="Next match"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </>
              ) : findQuery.trim() && !isSearchingPdf ? (
                <span>No matching pages</span>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                onClick={() => setShowFindBar(false)}
                aria-label="Close find bar"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* ========================================================== */}
        {/* 3. Main Reading Area: Thumbnails + Canvas / Embed + Notes   */}
        {/* ========================================================== */}
        <div className="relative flex flex-1 w-full overflow-hidden">
          {/* Thumbnails Sidebar */}
          {isDirectPdf && viewEngine === "canvas" && showThumbnails && (
            <aside className="w-36 sm:w-44 shrink-0 border-r border-border/70 bg-muted/20 p-2 overflow-y-auto flex flex-col gap-2">
              <div className="text-[10px] uppercase font-sans tracking-wider text-muted-foreground font-semibold px-1">
                Pages ({numPages})
              </div>
              <div className="space-y-2">
                {Array.from({ length: numPages }, (_, idx) => {
                  const pNum = idx + 1;
                  const thumbSrc = thumbnails[idx];
                  const isCurrent = pNum === currentPage;
                  return (
                    <button
                      key={pNum}
                      type="button"
                      onClick={() => handlePageChange(pNum)}
                      className={cn(
                        "w-full text-left rounded-md p-1.5 border transition-all flex flex-col items-center gap-1",
                        isCurrent
                          ? "border-primary bg-primary/10 shadow-xs ring-1 ring-primary/40"
                          : "border-border/60 hover:bg-background/80",
                      )}
                    >
                      <div className="w-full aspect-[1/1.414] bg-white border border-border/40 rounded-xs flex items-center justify-center overflow-hidden shadow-xs">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={`Page ${pNum}`}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-muted-foreground font-serif">
                            {pNum}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">{pNum}</span>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Main Reading Canvas */}
          <div
            ref={scrollAreaRef}
            className={cn(
              "relative flex-1 h-full w-full overflow-auto transition-colors",
              themeClasses,
            )}
          >
            {/* VIEW A: PDF HTML5 Canvas Reader */}
            {isDirectPdf && viewEngine === "canvas" && (
              <div className="flex flex-col items-center p-0 min-h-full w-full">
                {pdfLoading ? (
                  <AcademicDocumentSkeleton
                    title={docTitle}
                    author={author}
                    subjectName={subjectName}
                    theme={readingTheme}
                    showThumbnails={showThumbnails}
                    pageCount={layoutMode === "continuous" ? 2 : 1}
                  />
                ) : isPasswordProtected ? (
                  <div className="flex flex-col items-center justify-center p-8 text-center max-w-md my-auto rounded-xl border border-border bg-card">
                    <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3">
                      <Lock className="h-6 w-6" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold mb-1 text-foreground">
                      Protected Document
                    </h3>
                    <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                      This manuscript is encrypted with a password. Enter the password below to
                      decrypt and read natively.
                    </p>
                    <form onSubmit={handlePasswordSubmit} className="w-full space-y-3">
                      <div className="space-y-1 text-left">
                        <Input
                          type="password"
                          placeholder="Enter document password…"
                          value={passwordInput}
                          onChange={(e) => {
                            setPasswordInput(e.target.value);
                            setPasswordError(null);
                          }}
                          autoFocus
                          className="h-9 text-xs"
                        />
                        {passwordError && (
                          <p className="text-[11px] text-destructive font-medium">
                            {passwordError}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={isUnlocking}
                          className="flex-1 bg-primary text-primary-foreground text-xs"
                        >
                          {isUnlocking ? (
                            <>
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Decrypting…
                            </>
                          ) : (
                            <>
                              <Key className="mr-1.5 h-3.5 w-3.5" /> Unlock Document
                            </>
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => {
                            if (effectiveFallbackUrl) {
                              window.open(effectiveFallbackUrl, "_blank");
                            } else {
                              window.open(effectiveGoogleTabUrl, "_blank");
                            }
                          }}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </form>
                  </div>
                ) : pdfError ? (
                  <div className="flex flex-col items-center justify-center p-8 text-center max-w-lg my-auto rounded-xl border border-border bg-card">
                    <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-3">
                      <BookOpen className="h-6 w-6" />
                    </div>
                    <h3 className="font-serif text-lg font-semibold mb-1 text-foreground">
                      {pdfErrorType === "corrupt"
                        ? "Corrupted Manuscript"
                        : pdfErrorType === "empty"
                          ? "Empty Document File"
                          : pdfErrorType === "missing"
                            ? "Document Not Found"
                            : "In-App Rendering Notice"}
                    </h3>
                    <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-sm">
                      {pdfError}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {effectiveFallbackUrl && (
                        <Button
                          asChild
                          size="sm"
                          className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs text-xs"
                        >
                          <a href={effectiveFallbackUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open Source in New Tab
                          </a>
                        </Button>
                      )}
                      <Button
                        asChild
                        size="sm"
                        variant={effectiveFallbackUrl ? "outline" : "default"}
                        className={
                          effectiveFallbackUrl
                            ? "text-xs"
                            : "bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs text-xs"
                        }
                      >
                        <a href={effectiveGoogleTabUrl} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in Google Tab
                        </a>
                      </Button>
                      {isPublicUrl(originalTarget) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-xs"
                          onClick={() => setViewEngine("embed")}
                        >
                          <Globe className="mr-1.5 h-3.5 w-3.5" /> Try Embed Gateway
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs"
                        onClick={() => void loadPdf()}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry Fetch
                      </Button>
                    </div>
                  </div>
                ) : pdfDoc ? (
                  <div className="flex flex-col items-center gap-6 w-full max-w-full">
                    {layoutMode === "continuous" ? (
                      // Continuous Multi-Page Scroll Layout
                      Array.from({ length: numPages }, (_, idx) => (
                        <PdfPageCanvas
                          key={idx + 1}
                          pdfDoc={pdfDoc}
                          pageNumber={idx + 1}
                          zoom={zoom}
                          rotation={rotation}
                          fitMode={fitMode}
                          containerRef={scrollAreaRef}
                          showThumbnails={showThumbnails}
                          onInView={() => {
                            const nextPage = idx + 1;
                            setCurrentPage((prev) => (prev === nextPage ? prev : nextPage));
                            setPageInput((prev) =>
                              prev === String(nextPage) ? prev : String(nextPage),
                            );
                          }}
                        />
                      ))
                    ) : (
                      // Single Page Presentation Layout
                      <PdfPageCanvas
                        key={currentPage}
                        pdfDoc={pdfDoc}
                        pageNumber={currentPage}
                        zoom={zoom}
                        rotation={rotation}
                        fitMode={fitMode}
                        containerRef={scrollAreaRef}
                        showThumbnails={showThumbnails}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            )}

            {/* VIEW B: Google Docs / Workspace / Office Embed */}
            {viewEngine === "embed" && (
              <div className="relative h-full w-full">
                {isFrameLoading && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-card/90 backdrop-blur-xs">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="mt-3 font-serif text-sm font-medium text-foreground">
                      Loading Google Workspace preview…
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Secure academic integration gateway
                    </p>
                  </div>
                )}

                <iframe
                  key={reloadKey}
                  src={embedUrl}
                  title={docTitle}
                  onLoad={() => setIsFrameLoading(false)}
                  onError={() => {
                    setIsFrameLoading(false);
                    setFrameLoadFailed(true);
                  }}
                  className="h-full w-full border-0"
                  allow="autoplay; fullscreen; clipboard-read; clipboard-write"
                  referrerPolicy="strict-origin-when-cross-origin"
                />

                {frameLoadFailed && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-8 bg-card/95 text-center">
                    <div className="max-w-md space-y-3">
                      <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
                        <Lock className="h-6 w-6" />
                      </div>
                      <h3 className="font-serif text-lg font-medium text-foreground">
                        Restricted External Framing
                      </h3>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        This remote document host restricts embedded framing. You can view this
                        document directly in a dedicated tab.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        {effectiveFallbackUrl && (
                          <Button
                            asChild
                            size="sm"
                            className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
                          >
                            <a
                              href={effectiveFallbackUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open Source in New Tab
                            </a>
                          </Button>
                        )}
                        <Button
                          asChild
                          size="sm"
                          variant={effectiveFallbackUrl ? "outline" : "default"}
                          className={
                            effectiveFallbackUrl
                              ? "text-xs"
                              : "bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
                          }
                        >
                          <a href={effectiveGoogleTabUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in Google Tab
                          </a>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => {
                            setFrameLoadFailed(false);
                            setIsFrameLoading(true);
                            setReloadKey((k) => k + 1);
                          }}
                        >
                          <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry Preview
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Scholar Marginalia Drawer */}
          {showNotes && !hideEmbeddedNotes && (
            <aside className="w-72 sm:w-80 shrink-0 border-l border-border bg-card p-3.5 flex flex-col gap-2.5 transition-all">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <div className="flex items-center gap-1.5 font-serif text-sm font-medium">
                  <PenTool className="h-3.5 w-3.5 text-primary" />
                  <span>Scholar Marginalia</span>
                </div>
                <span className="font-mono text-[10px] text-primary">· Auto-saved</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Jot notes, citations, and observations for this document:
              </p>
              <Textarea
                value={notes}
                onChange={(e) => handleSaveNotes(e.target.value)}
                placeholder="Write study notes or key quotes here…"
                className="flex-1 min-h-[160px] resize-none font-sans text-xs bg-background"
              />
              <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1">
                <span>Saved locally on your PC</span>
                {notes.trim() && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-5 px-1.5 text-[10px]"
                    onClick={() => {
                      navigator.clipboard.writeText(notes);
                      toast.success("Notes copied to clipboard");
                    }}
                  >
                    <Copy className="mr-1 h-2.5 w-2.5" /> Copy Notes
                  </Button>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* ========================================================== */}
        {/* 4. Kamimo PDF Status Bar                                  */}
        {/* ========================================================== */}
        <footer className="flex items-center justify-between border-t border-border bg-card px-3 py-1.5 text-[11px] text-muted-foreground shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-serif italic">Kamimo PDF Studio</span>
            <span>·</span>
            <span className="truncate max-w-[200px]">{docTitle}</span>
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            {isDirectPdf && viewEngine === "canvas" && (
              <span className="font-mono">
                Page {currentPage} of {numPages || 1}
              </span>
            )}
            <span className="hidden sm:flex items-center gap-1 text-primary">
              <HardDrive className="h-3 w-3" /> Saved on PC
            </span>
          </div>
        </footer>
      </div>
    </TooltipProvider>
  );
}

/* ------------------------------------------------------------------ *
 * Subcomponent: Individual HiDPI Rendered PDF Canvas Page
 * ------------------------------------------------------------------ */

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  zoom,
  rotation,
  fitMode,
  containerRef,
  showThumbnails,
  onInView,
}: {
  pdfDoc: PdfDocumentProxy;
  pageNumber: number;
  zoom: number;
  rotation: number;
  fitMode: "width" | "page" | "custom";
  containerRef: React.RefObject<HTMLDivElement | null>;
  showThumbnails: boolean;
  onInView?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<{ cancel?: () => void; promise?: Promise<unknown> } | null>(null);
  const [rendered, setRendered] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 3); // Pre-render initial 3 pages immediately
  const onInViewRef = useRef(onInView);
  onInViewRef.current = onInView;
  const wasIntersectingRef = useRef(false);

  // IntersectionObserver for windowed virtualized rendering
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setIsNearViewport((prev) => (prev ? prev : true));
          if (!wasIntersectingRef.current) {
            wasIntersectingRef.current = true;
            onInViewRef.current?.();
          }
        } else {
          wasIntersectingRef.current = false;
        }
      },
      { rootMargin: "600px 0px", threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!isNearViewport) return;

    (async () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel?.();
          await renderTaskRef.current.promise?.catch(() => {});
        } catch {
          // ignore previous render task cancel
        }
      }

      if (cancelled) return;

      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const base = page.getViewport({ scale: 1, rotation });
        const availWidth = Math.max(280, container.clientWidth - (showThumbnails ? 220 : 64));
        const availHeight = Math.max(280, container.clientHeight - 80);

        let activeScale = zoom;
        if (fitMode === "width") {
          activeScale = Math.max(0.4, Math.min(3.5, (availWidth - 24) / base.width));
        } else if (fitMode === "page") {
          activeScale = Math.max(
            0.4,
            Math.min(
              3.5,
              Math.min((availWidth - 24) / base.width, (availHeight - 24) / base.height),
            ),
          );
        }

        const viewport = page.getViewport({ scale: activeScale, rotation });
        const dpr = Math.min(window.devicePixelRatio || 1, 2); // Cap at 2x to maximize rendering speed

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx || cancelled) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const renderTask = page.render({
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = renderTask;
        await renderTask.promise;

        if (!cancelled) {
          setRendered(true);
          setPageError(null);
        }
      } catch (err: unknown) {
        if (
          err &&
          typeof err === "object" &&
          (("name" in err && err.name === "RenderingCancelledException") ||
            ("message" in err &&
              typeof (err as { message: unknown }).message === "string" &&
              ((err as { message: string }).message.includes("Rendering cancelled") ||
                (err as { message: string }).message.includes(
                  "Cannot use the same canvas during multiple render",
                ))))
        ) {
          return;
        }
        console.error(`Page ${pageNumber} rendering error:`, err);
        if (!cancelled) {
          setPageError(`Page ${pageNumber} could not be rendered.`);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (renderTaskRef.current?.cancel) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [
    pdfDoc,
    pageNumber,
    zoom,
    rotation,
    fitMode,
    containerRef,
    showThumbnails,
    isNearViewport,
    retryKey,
  ]);

  return (
    <div
      id={`pdf-page-wrapper-${pageNumber}`}
      ref={wrapperRef}
      className="relative flex flex-col items-center bg-white dark:bg-card shadow-md rounded-xs border border-border/40 p-0 my-1 max-w-full overflow-hidden"
    >
      {pageError ? (
        <div className="flex flex-col items-center justify-center p-6 text-center bg-muted/30 min-h-[260px] w-full">
          <BookOpen className="h-8 w-8 text-muted-foreground/60 mb-2" />
          <p className="text-xs font-serif font-medium text-foreground mb-1">Folio {pageNumber}</p>
          <p className="text-[11px] text-muted-foreground mb-3">{pageError}</p>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              setPageError(null);
              setRendered(false);
              setRetryKey((k) => k + 1);
            }}
          >
            <RefreshCw className="mr-1 h-3 w-3" /> Retry Page
          </Button>
        </div>
      ) : (
        <>
          {!rendered && (
            <div className="absolute inset-0 flex flex-col justify-between p-6 bg-[#F9F8F6] dark:bg-[#1A1A1D] pointer-events-none min-h-[300px]">
              <div className="flex justify-between items-center opacity-50">
                <div className="h-2 w-16 bg-border rounded-xs" />
                <div className="h-2 w-8 bg-border rounded-xs" />
              </div>
              <div className="space-y-2.5 opacity-40 my-auto">
                <div className="h-2.5 w-3/4 bg-border rounded-xs" />
                <div className="h-2 w-full bg-border rounded-xs" />
                <div className="h-2 w-5/6 bg-border rounded-xs" />
                <div className="h-2 w-4/5 bg-border rounded-xs" />
              </div>
              <div className="flex justify-between items-center opacity-50 text-[9px] font-mono text-muted-foreground">
                <span>Kamimo Manuscript</span>
                <span>Folio {pageNumber}</span>
              </div>
            </div>
          )}
          <canvas
            ref={canvasRef}
            className={cn(
              "block rounded-xs max-w-full transition-opacity duration-200",
              rendered ? "opacity-100" : "opacity-0",
            )}
          />
          <div className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-mono text-white pointer-events-none opacity-0 hover:opacity-100 transition-opacity">
            Page {pageNumber}
          </div>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Subcomponent: Academic Citation Dialog
 * ------------------------------------------------------------------ */

function CitationDialog({
  title,
  author,
  subject,
}: {
  title: string;
  author?: string;
  subject?: string;
  url?: string;
}) {
  const [copiedFormat, setCopiedFormat] = useState<string | null>(null);
  const year = new Date().getFullYear();
  const docAuthor = author || "Kamimo Scholar";

  const apa = `${docAuthor}. (${year}). ${title}. ${subject ? `Kamimo Study Archive: ${subject}` : "Kamimo Academic Library"}.`;
  const mla = `${docAuthor}. "${title}." ${subject ? `Kamimo Studies in ${subject}` : "Kamimo Archive"}, ${year}.`;
  const bibtex = `@misc{atheneum_${title.toLowerCase().replace(/[^a-z0-9]/g, "_")},
  title={${title}},
  author={${docAuthor}},
  year={${year}},
  note={${subject || "Kamimo Study Collection"}}
}`;

  const copyCitation = (text: string, format: string) => {
    navigator.clipboard.writeText(text);
    setCopiedFormat(format);
    toast.success(`Copied ${format} citation`);
    setTimeout(() => setCopiedFormat(null), 2000);
  };

  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
              <Quote className="mr-1 h-3 w-3" />
              <span className="hidden sm:inline">Cite</span>
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Academic Citations (APA, MLA, BibTeX)</TooltipContent>
      </Tooltip>
      <DialogContent className="max-w-lg font-sans">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl flex items-center gap-2">
            <Quote className="h-5 w-5 text-primary" />
            <span>Academic Citation Generator</span>
          </DialogTitle>
          <DialogDescription>
            Copy formatted scholarly citations for{" "}
            <span className="font-semibold text-foreground">“{title}”</span>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>APA (7th Edition)</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => copyCitation(apa, "APA")}
              >
                {copiedFormat === "APA" ? (
                  <Check className="mr-1 h-3 w-3" />
                ) : (
                  <Copy className="mr-1 h-3 w-3" />
                )}
                Copy APA
              </Button>
            </div>
            <div className="rounded-md border bg-muted/40 p-2.5 font-serif text-xs leading-relaxed text-foreground select-all">
              {apa}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>MLA (9th Edition)</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => copyCitation(mla, "MLA")}
              >
                {copiedFormat === "MLA" ? (
                  <Check className="mr-1 h-3 w-3" />
                ) : (
                  <Copy className="mr-1 h-3 w-3" />
                )}
                Copy MLA
              </Button>
            </div>
            <div className="rounded-md border bg-muted/40 p-2.5 font-serif text-xs leading-relaxed text-foreground select-all">
              {mla}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>BibTeX</span>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => copyCitation(bibtex, "BibTeX")}
              >
                {copiedFormat === "BibTeX" ? (
                  <Check className="mr-1 h-3 w-3" />
                ) : (
                  <Copy className="mr-1 h-3 w-3" />
                )}
                Copy BibTeX
              </Button>
            </div>
            <pre className="rounded-md border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed text-foreground select-all overflow-x-auto">
              {bibtex}
            </pre>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { AcademicDocumentSkeleton } from "@/components/AcademicDocumentSkeleton";
