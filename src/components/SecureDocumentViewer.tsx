import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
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
  Globe,
  GraduationCap,
  Info,
  Key,
  Layers,
  ListFilter,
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
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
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
  onDownload?: () => void;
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
  onDownload,
}: SecureDocumentViewerProps) {
  const docTitle = title || name || "Scholarly Manuscript";
  const { embedUrl, originalTarget, isGoogleDoc, googleType, isDirectPdf, isLocalOrBlob } = useMemo(
    () => resolveSecureDocSource(src, docTitle, docType),
    [src, docTitle, docType],
  );

  // View engine: PDFs default to pure HTML5 Canvas (immune to Chrome plugin blocks).
  // Google Docs/Drive defaults to Google Preview Embed.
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

  // UI state
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>("parchment");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("continuous");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notes, setNotes] = useState("");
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  // Load persisted marginalia notes
  const notesStorageKey = `atheneum_notes_${encodeURIComponent(originalTarget || src)}`;
  useEffect(() => {
    try {
      const saved = localStorage.getItem(notesStorageKey);
      if (saved) setNotes(saved);
    } catch {
      // ignore
    }
  }, [notesStorageKey]);

  const handleSaveNotes = (val: string) => {
    setNotes(val);
    try {
      localStorage.setItem(notesStorageKey, val);
    } catch {
      // ignore
    }
  };

  // Sync document page mark telemetry
  useEffect(() => {
    if (docTitle) {
      updateDocumentTelemetry({
        subjectName,
        documentTitle: docTitle,
        currentPage,
        totalPages: numPages || 1,
      });
    }
  }, [docTitle, subjectName, currentPage, numPages]);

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
                  isEvalSupported: false,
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
              isEvalSupported: false,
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
                  isEvalSupported: false,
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
      } else if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((v) => !v);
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
            color: "text-blue-600 dark:text-blue-400",
          };
        case "spreadsheet":
          return {
            label: "Google Sheet",
            icon: FileSpreadsheet,
            color: "text-emerald-600 dark:text-emerald-400",
          };
        case "presentation":
          return {
            label: "Google Slides",
            icon: Presentation,
            color: "text-amber-600 dark:text-amber-400",
          };
        case "form":
          return {
            label: "Google Form",
            icon: FileText,
            color: "text-purple-600 dark:text-purple-400",
          };
        default:
          return {
            label: "Google Drive",
            icon: Globe,
            color: "text-sky-600 dark:text-sky-400",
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

  // Reading Theme Styling
  const themeClasses = {
    parchment: "bg-parchment/30 text-ink dark:bg-card/70",
    daylight: "bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100",
    nocturnal: "bg-stone-900 text-stone-100 dark:bg-stone-950 dark:text-stone-200",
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
          "relative flex flex-col w-full overflow-hidden rounded-xl border border-border/80 bg-card shadow-scholar transition-all",
          isFullscreen
            ? "fixed inset-0 z-50 h-screen rounded-none border-0 p-3 bg-background"
            : "h-[84vh]",
          className,
        )}
      >
        {/* ========================================================== */}
        {/* 1. Header Toolbar: Academic Identity & Reader Settings     */}
        {/* ========================================================== */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-parchment/70 px-3 py-2 text-xs backdrop-blur dark:bg-card/80 shrink-0">
          {/* Left Section: Document Metadata & Security Badge */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/90 px-2.5 py-1 shadow-xs">
              <badgeLabel.icon className={cn("h-3.5 w-3.5 shrink-0", badgeLabel.color)} />
              <span className="font-serif font-medium text-foreground truncate max-w-[140px] sm:max-w-[240px]">
                {docTitle}
              </span>
            </div>

            <Badge
              variant="outline"
              className="hidden sm:inline-flex border-gilt/40 bg-gilt/10 text-gilt font-sans text-[10px] uppercase tracking-wider px-1.5 py-0"
            >
              {badgeLabel.label}
            </Badge>

            {/* In-Memory Security Protocol & API Inspector */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 cursor-pointer transition-colors"
                  title="Zero-API Native Isolation Architecture"
                >
                  <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden md:inline">Zero-API In-Memory</span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-84 p-4 font-sans text-xs" align="start">
                <div className="flex items-center gap-2 font-serif text-sm font-semibold text-foreground mb-1">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Atheneum Pure In-Memory Pipeline</span>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Documents are rendered natively inside the browser using HTML5 Canvas &
                  WebAssembly without Chrome plugin dependencies or required external paid APIs.
                </p>

                <div className="mt-3 space-y-1.5 rounded-lg bg-muted/40 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Rendering Engine:</span>
                    <span className="font-mono text-emerald-600 font-medium">
                      {isDirectPdf ? "HTML5 Canvas (PDF.js)" : "Google Preview Gateway"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Chrome Plugin Status:</span>
                    <span className="font-mono text-emerald-600">Bypassed (Zero Block)</span>
                  </div>
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>Required External API:</span>
                    <span className="font-mono text-foreground">None (100% Free & Local)</span>
                  </div>
                </div>

                <div className="mt-3 border-t pt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Optional Adobe / Google APIs</span>
                  <ApiInfoDialog />
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Right Section: Tool Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* View Engine Selector (If PDF) */}
            {isDirectPdf && (
              <div className="flex items-center rounded-lg border border-border/60 bg-muted/30 p-0.5">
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

            {/* Ask AI Tutor in Floating Popup */}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1.5 px-2.5 text-xs border-primary/40 bg-primary/10 text-primary hover:bg-primary/20 shadow-xs"
                  onClick={() =>
                    openAiAssistant({
                      documentName: docTitle,
                      subject: subjectName,
                      initialQuestion: `Summarize the main concepts in ${docTitle}`,
                    })
                  }
                >
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline font-medium">Ask AI Tutor</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Open AI Tutor with on-screen document access</TooltipContent>
            </Tooltip>

            {/* Reading Atmosphere Theme Picker */}
            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                      {readingTheme === "parchment" && (
                        <Sparkles className="h-3.5 w-3.5 text-gilt" />
                      )}
                      {readingTheme === "daylight" && (
                        <Sun className="h-3.5 w-3.5 text-amber-500" />
                      )}
                      {readingTheme === "nocturnal" && (
                        <Moon className="h-3.5 w-3.5 text-indigo-400" />
                      )}
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Reading Atmosphere</TooltipContent>
              </Tooltip>
              <PopoverContent className="w-48 p-2 font-sans" align="end">
                <p className="px-2 py-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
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
                      <span className="h-2.5 w-2.5 rounded-full bg-[#f4ece1] border border-amber-300" />
                      Parchment Study
                    </span>
                    {readingTheme === "parchment" && <Check className="h-3.5 w-3.5" />}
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
                      <span className="h-2.5 w-2.5 rounded-full bg-white border border-slate-300" />
                      Daylight White
                    </span>
                    {readingTheme === "daylight" && <Check className="h-3.5 w-3.5" />}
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
                      <span className="h-2.5 w-2.5 rounded-full bg-slate-900 border border-slate-700" />
                      Nocturnal Vault
                    </span>
                    {readingTheme === "nocturnal" && <Check className="h-3.5 w-3.5" />}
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

            {/* Scholar Marginalia Toggle */}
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

            {/* External Original Link */}
            {effectiveFallbackUrl && (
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

            {/* Download */}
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
                  <div className="flex flex-col items-center justify-center p-8 text-center max-w-md my-auto rounded-xl border bg-card/90 shadow-scholar">
                    <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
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
                          className="flex-1 bg-primary text-primary-foreground shadow-xs text-xs"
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
                  <div className="flex flex-col items-center justify-center p-8 text-center max-w-lg my-auto rounded-xl border bg-card/90 shadow-scholar">
                    <div className="h-12 w-12 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center mb-3">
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
                            setCurrentPage(idx + 1);
                            setPageInput(String(idx + 1));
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
          {showNotes && (
            <aside className="w-72 sm:w-80 shrink-0 border-l border-border/70 bg-card p-3.5 flex flex-col gap-2.5 transition-all">
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <div className="flex items-center gap-1.5 font-serif text-sm font-medium">
                  <PenTool className="h-3.5 w-3.5 text-primary" />
                  <span>Scholar Marginalia</span>
                </div>
                <Badge variant="outline" className="text-[10px] uppercase font-sans">
                  Auto-Saved
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Jot notes, citations, and observations for this document:
              </p>
              <Textarea
                value={notes}
                onChange={(e) => handleSaveNotes(e.target.value)}
                placeholder="Write study notes or key quotes here…"
                className="flex-1 min-h-[160px] resize-none font-sans text-xs bg-muted/20 focus:bg-background"
              />
              <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1">
                <span>Stored securely in local session</span>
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
        {/* 4. Academic Footer Metadata Status Bar                     */}
        {/* ========================================================== */}
        <footer className="flex items-center justify-between border-t border-border/60 bg-parchment/50 px-3 py-1.5 text-[11px] text-muted-foreground dark:bg-card/60 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-serif italic">Atheneum Scholarly Reader</span>
            <span>•</span>
            <span className="truncate max-w-[200px]">{docTitle}</span>
          </div>
          <div className="flex items-center gap-3">
            {isDirectPdf && viewEngine === "canvas" && (
              <span>
                Page {currentPage} of {numPages || 1}
              </span>
            )}
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <Lock className="h-2.5 w-2.5" /> Zero-API Canvas Render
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

  // IntersectionObserver for windowed virtualized rendering
  useEffect(() => {
    if (!wrapperRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          if (entry.isIntersecting) {
            setIsNearViewport(true);
            onInView?.();
          }
        }
      },
      { rootMargin: "600px 0px", threshold: 0.1 },
    );
    observer.observe(wrapperRef.current);
    return () => observer.disconnect();
  }, [onInView]);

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
            <div className="absolute inset-0 flex flex-col justify-between p-6 bg-parchment/40 dark:bg-card/40 animate-pulse pointer-events-none min-h-[300px]">
              <div className="flex justify-between items-center opacity-40">
                <div className="h-2 w-16 bg-muted-foreground/30 rounded-full" />
                <div className="h-2 w-8 bg-muted-foreground/30 rounded-full" />
              </div>
              <div className="space-y-2 opacity-30 my-auto">
                <div className="h-2.5 w-3/4 bg-muted-foreground/30 rounded-full" />
                <div className="h-2 w-full bg-muted-foreground/30 rounded-full" />
                <div className="h-2 w-5/6 bg-muted-foreground/30 rounded-full" />
                <div className="h-2 w-4/5 bg-muted-foreground/30 rounded-full" />
              </div>
              <div className="flex justify-between items-center opacity-30 text-[9px] font-serif text-muted-foreground">
                <span>Atheneum Manuscript</span>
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
  const docAuthor = author || "Atheneum Scholar";

  const apa = `${docAuthor}. (${year}). ${title}. ${subject ? `Atheneum Study Archive: ${subject}` : "Atheneum Academic Library"}.`;
  const mla = `${docAuthor}. "${title}." ${subject ? `Atheneum Studies in ${subject}` : "Atheneum Archive"}, ${year}.`;
  const bibtex = `@misc{atheneum_${title.toLowerCase().replace(/[^a-z0-9]/g, "_")},
  title={${title}},
  author={${docAuthor}},
  year={${year}},
  note={${subject || "Atheneum Study Collection"}}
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

/* ------------------------------------------------------------------ *
 * Subcomponent: API Architecture & Optional External Keys Info
 * ------------------------------------------------------------------ */

function ApiInfoDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className="text-primary hover:underline font-medium cursor-pointer">
          View details
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md font-sans">
        <DialogHeader>
          <DialogTitle className="font-serif text-lg flex items-center gap-2">
            <Key className="h-4 w-4 text-primary" />
            <span>PDF Engine & API Architecture</span>
          </DialogTitle>
          <DialogDescription>
            Overview of the in-app document viewing architecture and optional integrations.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs leading-relaxed text-muted-foreground pt-2">
          <div className="rounded-lg border bg-emerald-500/10 border-emerald-500/20 p-3 text-emerald-950 dark:text-emerald-200">
            <div className="font-semibold text-emerald-800 dark:text-emerald-300 mb-1 flex items-center gap-1.5">
              <Check className="h-4 w-4" />
              <span>Current Status: Zero API Required</span>
            </div>
            <p>
              Your PDF documents are parsed in-memory using PDF.js and WebAssembly. No external API
              keys or subscriptions (Adobe, Google Cloud, AWS) are required for standard academic
              reading, zooming, or printing.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <h4 className="font-semibold text-foreground">Optional Integrations (Not Required):</h4>
            <ul className="list-disc pl-4 space-y-1.5">
              <li>
                <strong className="text-foreground">Adobe PDF Embed API</strong>: For enterprise
                Liquid Mode, comments, and form filling. Uses a free Adobe Client ID.
              </li>
              <li>
                <strong className="text-foreground">Google Workspace OAuth</strong>: For real-time
                co-authoring of private Google Docs/Sheets without public link sharing.
              </li>
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { AcademicDocumentSkeleton } from "@/components/AcademicDocumentSkeleton";
