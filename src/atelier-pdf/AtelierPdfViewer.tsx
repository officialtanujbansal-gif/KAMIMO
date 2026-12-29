import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  Hand,
  Highlighter,
  Library,
  ListTree,
  Maximize2,
  Minimize2,
  MousePointer2,
  NotebookPen,
  Pencil,
  PenTool,
  Plus,
  Redo2,
  RefreshCw,
  Ruler,
  ScrollText,
  Search,
  Sparkles,
  Square,
  Star,
  SunMoon,
  Trash2,
  Type,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useDialogFocusTrap } from "@/hooks/useUnsavedChangesWarning";
import { PDFCanvas } from "./components/PDFCanvas";
import { StudioNotepad } from "./components/StudioNotepad";
import { PencilLoader } from "./components/PencilLoader";
import { AskGeminiPanel } from "./components/AskGeminiPanel";
import { AnimatedThemeToggle, AtelierLogoMark } from "./components/AtelierBrandMarks";
import {
  SUPPORTED_FILE_ACCEPT,
  convertBufferToPdfBytes,
  convertFileToPdfBytes,
  isSupportedDocumentFile,
} from "./lib/documentConverter";
import { createStudioSheetPdf, exportAnnotatedPdf } from "./lib/pdfExport";
import { flattenSections } from "./lib/pdfSections";
import {
  clearAllLocalPdfData,
  computeBytesSha256,
  deleteLocalDocument,
  deleteLocalNote,
  findDuplicateLocalDocument,
  loadAllLocalDocuments,
  loadAllLocalNotes,
  loadLocalDocumentBlob,
  saveBlobWithPicker,
  saveLocalBookmarks,
  saveLocalDocumentBlob,
  saveLocalDocumentMeta,
  saveLocalNote,
  saveLocalPageAnnotations,
} from "./lib/pdfLocalDb";
import type {
  Annotation,
  FitMode,
  HighlightStyle,
  LibraryDocument,
  PageBookmark,
  PdfSectionItem,
  PenStyle,
  ReadingFilter,
  ScaleUnit,
  ScrollMode,
  StudioNote,
  ToolMode,
  UnderlineStyle,
} from "./types";

export interface AtelierPdfViewerProps {
  src?: string | null;
  file?: File | null;
  docId?: string;
  name?: string;
  className?: string;
  compact?: boolean;
  onOpenLocalFile?: (file?: File) => void;
  onImportFromDrive?: () => void;
  onSaveCopyToPc?: () => void;
  onExtractedPageText?: (text: string, pageNumber: number) => void;
  onPageChange?: (page: number, totalPages: number) => void;
}

const TOOL_COLORS = ["#1D1D1F", "#E63946", "#2B59C3", "#FFC93C"];

const READING_FILTERS: Array<{ id: ReadingFilter; label: string }> = [
  { id: "original", label: "Original" },
  { id: "warm", label: "Warm Tint" },
  { id: "invert", label: "Night Invert" },
  { id: "contrast", label: "High Contrast" },
];

const SCROLL_MODES: Array<{ id: ScrollMode; label: string; icon: React.ReactNode }> = [
  { id: "book", label: "Book", icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: "scroll", label: "Scroll", icon: <ScrollText className="h-3.5 w-3.5" /> },
  { id: "single", label: "Single", icon: <Square className="h-3.5 w-3.5" /> },
];

const THEME_STORAGE_KEY = "atelier_pdf_theme_v1";

function loadInitialViewerDark(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
    // Ignore storage read errors
  }
  return Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

function makeSafeDocId(prefix: string): string {
  const clean = prefix.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${clean || "doc"}-${Date.now().toString(36)}-${rand}`.slice(0, 128);
}

export const AtelierPdfViewer: React.FC<AtelierPdfViewerProps> = ({
  src,
  file,
  docId: docIdProp,
  name: nameProp,
  className = "",
  compact = false,
  onOpenLocalFile,
  onImportFromDrive,
  onSaveCopyToPc,
  onExtractedPageText,
  onPageChange,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const confirmClearDialogRef = useRef<HTMLDivElement | null>(null);

  const [isDark, setIsDark] = useState<boolean>(loadInitialViewerDark);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [displayName, setDisplayName] = useState<string>(nameProp || file?.name || "Document");
  const [activeDocId, setActiveDocId] = useState<string>(docIdProp || "");
  const [activeDocMeta, setActiveDocMeta] = useState<LibraryDocument | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState<number>(0);
  const [isLandingDragOver, setIsLandingDragOver] = useState<boolean>(false);
  const [showLibraryHome, setShowLibraryHome] = useState<boolean>(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState<boolean>(false);

  const [libraryDocs, setLibraryDocs] = useState<LibraryDocument[]>([]);
  const [librarySearch, setLibrarySearch] = useState<string>("");

  const [pageNumber, setPageNumber] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");
  const [pageDirection, setPageDirection] = useState<"next" | "prev">("next");
  const [totalPages, setTotalPages] = useState<number>(1);
  const [readingProgress, setReadingProgress] = useState<number>(0);
  const [scrollRequest, setScrollRequest] = useState<{ page: number; seq: number } | null>(null);

  const [scrollMode, setScrollMode] = useState<ScrollMode>(compact ? "scroll" : "book");
  const [fitMode, setFitMode] = useState<FitMode>(compact ? "fit-width" : "fit-page");
  const [zoom, setZoom] = useState<number>(1);
  const [readingFilter, setReadingFilter] = useState<ReadingFilter>("original");

  const [tool, setTool] = useState<ToolMode>("select");
  const [penStyle, setPenStyle] = useState<PenStyle>("ink");
  const [highlightStyle, setHighlightStyle] = useState<HighlightStyle>("box");
  const [highlightWidth, setHighlightWidth] = useState<number>(18);
  const [underlineStyle, setUnderlineStyle] = useState<UnderlineStyle>("straight");
  const [underlineThickness, setUnderlineThickness] = useState<number>(2);
  const [eraserSize, setEraserSize] = useState<number>(18);
  const [activeColor, setActiveColor] = useState<string>("#FFC93C");
  const [strokeWidth, setStrokeWidth] = useState<number>(2.5);
  const [fontSize, setFontSize] = useState<number>(14);
  const [scaleUnit, setScaleUnit] = useState<ScaleUnit>("cm");
  const [scaleRatio] = useState<number>(1);
  const [laserColor] = useState<string>("#E63946");

  const [annotationsByPage, setAnnotationsByPage] = useState<Record<number, Annotation[]>>({});
  const [historyPast, setHistoryPast] = useState<Array<Record<number, Annotation[]>>>([]);
  const [historyFuture, setHistoryFuture] = useState<Array<Record<number, Annotation[]>>>([]);
  const [bookmarks, setBookmarks] = useState<PageBookmark[]>([]);
  const [newBookmarkLabel, setNewBookmarkLabel] = useState<string>("");
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [editingBookmarkText, setEditingBookmarkText] = useState<string>("");

  const [sections, setSections] = useState<PdfSectionItem[]>([]);
  const [sectionsLoading, setSectionsLoading] = useState<boolean>(false);
  const [sectionSearch, setSectionSearch] = useState<string>("");
  const [pageTexts, setPageTexts] = useState<Record<number, string>>({});

  const [leftDrawerOpen, setLeftDrawerOpen] = useState<boolean>(false);
  const [leftTab, setLeftTab] = useState<"sections" | "bookmarks" | "library">("sections");
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<"notepad" | "gemini">("notepad");
  const [pendingGeminiPrompt, setPendingGeminiPrompt] = useState<{
    text: string;
    sectionTitle?: string;
    seq: number;
  } | null>(null);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const [notes, setNotes] = useState<StudioNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  // Stabilized external callbacks to prevent render loops
  const onExtractedPageTextRef = useRef(onExtractedPageText);
  const onPageChangeRef = useRef(onPageChange);
  const lastReportedPageRef = useRef<{ page: number; total: number }>({ page: -1, total: -1 });
  const lastReportedTextRef = useRef<{ page: number; text: string }>({ page: -1, text: "" });
  const activeDocMetaRef = useRef<LibraryDocument | null>(null);
  activeDocMetaRef.current = activeDocMeta;

  // Guard against overwriting saved lastPage back to 1 during initial doc mount
  const hydratedDocRef = useRef<string | null>(null);

  useEffect(() => {
    onExtractedPageTextRef.current = onExtractedPageText;
  }, [onExtractedPageText]);

  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  // Persist viewer theme independently
  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  // Load IndexedDB library & notes on mount (stored strictly on this device)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [localDocs, localNotes] = await Promise.all([
        loadAllLocalDocuments(),
        loadAllLocalNotes(),
      ]);
      if (cancelled) return;
      setLibraryDocs(localDocs);
      const sortedNotes = [...localNotes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      setNotes(sortedNotes);
      setActiveNoteId((prev) => prev ?? sortedNotes[0]?.id ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useDialogFocusTrap(confirmClearOpen, confirmClearDialogRef, {
    onEscape: () => setConfirmClearOpen(false),
  });

  // Track fullscreen changes
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === rootRef.current);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Sync page input field with pageNumber
  useEffect(() => {
    setPageInput(String(pageNumber));
  }, [pageNumber]);

  const refreshLibraryList = useCallback(async () => {
    const docs = await loadAllLocalDocuments();
    setLibraryDocs(docs);
  }, []);

  const persistActiveMeta = useCallback((patch: Partial<LibraryDocument>, _syncRemote = false) => {
    setActiveDocMeta((prev) => {
      if (!prev) return prev;
      const updated: LibraryDocument = {
        ...prev,
        ...patch,
        updatedAt: patch.updatedAt ?? Date.now(),
      };
      void saveLocalDocumentMeta(updated);
      setLibraryDocs((list) => {
        const nextList = [updated, ...list.filter((d) => d.id !== updated.id)];
        return nextList.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      });
      return updated;
    });
  }, []);

  // Persist lastPage when reader navigates after hydration settles
  useEffect(() => {
    if (!pdfBytes || !activeDocId || hydratedDocRef.current !== activeDocId) return;
    const timer = window.setTimeout(() => {
      persistActiveMeta({ lastPage: pageNumber, pageCount: Math.max(1, totalPages) }, true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeDocId, pageNumber, pdfBytes, totalPages, persistActiveMeta]);

  const openDocumentFromBytes = useCallback(
    async (opts: {
      bytes: ArrayBuffer;
      name: string;
      size: number;
      preferredDocId?: string;
      source: "local" | "google";
    }) => {
      setIsLoading(true);
      setLoadError(null);
      setSections([]);
      setPageTexts({});
      setHistoryPast([]);
      setHistoryFuture([]);
      setShowLibraryHome(false);
      hydratedDocRef.current = null;

      try {
        const uint8 = new Uint8Array(opts.bytes);
        const sha256 = await computeBytesSha256(uint8);

        // Deduplicate reopened identical local files (same name, size, and SHA-256 content)
        const dup = await findDuplicateLocalDocument(opts.name, opts.size, sha256);
        const existingLocal =
          dup ??
          (opts.preferredDocId
            ? ((await loadAllLocalDocuments()).find((d) => d.id === opts.preferredDocId) ?? null)
            : null);

        const resolvedId =
          existingLocal?.id ??
          (opts.preferredDocId
            ? opts.preferredDocId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128)
            : makeSafeDocId(opts.name.replace(/\.[^.]+$/, "")));

        const nextAnns: Record<number, Annotation[]> = existingLocal?.annotations ?? {};
        const nextBookmarks: PageBookmark[] = existingLocal?.bookmarks ?? [];
        const nextLastPage =
          existingLocal?.lastPage && existingLocal.lastPage >= 1 ? existingLocal.lastPage : 1;

        const meta: LibraryDocument = {
          id: resolvedId,
          name: opts.name,
          collection: existingLocal?.collection ?? "General",
          favorite: existingLocal?.favorite ?? false,
          source: opts.source,
          cloudFileId: existingLocal?.cloudFileId,
          pageCount: existingLocal?.pageCount ?? 1,
          lastPage: nextLastPage,
          size: opts.size,
          sha256,
          addedAt: existingLocal?.addedAt ?? Date.now(),
          updatedAt: Date.now(),
          annotations: nextAnns,
          bookmarks: nextBookmarks,
          bookmarkedPages: Array.from(new Set(nextBookmarks.map((b) => b.page))).sort(
            (a, b) => a - b,
          ),
        };

        await Promise.all([saveLocalDocumentBlob(resolvedId, uint8), saveLocalDocumentMeta(meta)]);

        setActiveDocId(resolvedId);
        setActiveDocMeta(meta);
        setDisplayName(opts.name);
        setAnnotationsByPage(nextAnns);
        setBookmarks(nextBookmarks);
        setPageNumber(nextLastPage);
        setScrollRequest({ page: nextLastPage, seq: Date.now() });
        setPdfBytes(opts.bytes);
        setLibraryDocs((list) =>
          [meta, ...list.filter((d) => d.id !== meta.id)].sort(
            (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
          ),
        );

        // Allow scroll restore and fit-zoom to settle before enabling auto-save of lastPage
        window.setTimeout(() => {
          hydratedDocRef.current = resolvedId;
        }, 700);

        if (dup) {
          toast.success(`Reopened "${opts.name}" with saved notes & page ${nextLastPage}`);
        }
      } catch (err) {
        setPdfBytes(null);
        setLoadError(
          err instanceof Error
            ? err.message
            : "This file could not be opened directly in the PDF viewer.",
        );
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  // Load document bytes from external `file` or `src` props
  useEffect(() => {
    let cancelled = false;
    if (!file && !src) {
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);

    void (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        if (file) {
          const converted = await convertFileToPdfBytes(file);
          if (cancelled) return;
          await openDocumentFromBytes({
            bytes: converted.bytes,
            name: nameProp || converted.displayName,
            size: file.size || converted.bytes.byteLength,
            preferredDocId: docIdProp,
            source: "local",
          });
        } else if (src) {
          const resp = await fetch(src, { signal: controller.signal });
          if (!resp.ok) {
            throw new Error(`Could not load document (HTTP ${resp.status})`);
          }
          const mimeType = resp.headers.get("content-type") || "";
          const buf = await resp.arrayBuffer();
          const converted = await convertBufferToPdfBytes(
            nameProp || "document.pdf",
            buf,
            mimeType,
          );
          if (cancelled) return;
          await openDocumentFromBytes({
            bytes: converted.bytes,
            name: nameProp || converted.displayName,
            size: buf.byteLength,
            preferredDocId: docIdProp,
            source: "local",
          });
        }
      } catch (err) {
        if (cancelled) return;
        setPdfBytes(null);
        setLoadError(
          timedOut
            ? "Document request timed out after 15 seconds. Please try again."
            : err instanceof Error
              ? err.message
              : "This file could not be opened directly in the PDF viewer.",
        );
        setIsLoading(false);
      } finally {
        window.clearTimeout(timeoutId);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [file, src, docIdProp, nameProp, openDocumentFromBytes, reloadSeq]);

  // Notify external page change listener safely
  useEffect(() => {
    const prev = lastReportedPageRef.current;
    if (prev.page === pageNumber && prev.total === totalPages) return;
    lastReportedPageRef.current = { page: pageNumber, total: totalPages };
    onPageChangeRef.current?.(pageNumber, totalPages);
  }, [pageNumber, totalPages]);

  // Notify external extracted text listener safely
  useEffect(() => {
    const currentText = pageTexts[pageNumber] || "";
    const prev = lastReportedTextRef.current;
    if (prev.page === pageNumber && prev.text === currentText) return;
    lastReportedTextRef.current = { page: pageNumber, text: currentText };
    if (currentText) {
      onExtractedPageTextRef.current?.(currentText, pageNumber);
    }
  }, [pageNumber, pageTexts]);

  const flatSections = useMemo(() => flattenSections(sections), [sections]);
  const filteredSections = useMemo(() => {
    const q = sectionSearch.trim().toLowerCase();
    if (!q) return flatSections;
    return flatSections.filter(
      (s) => s.title.toLowerCase().includes(q) || String(s.page).includes(q),
    );
  }, [flatSections, sectionSearch]);

  const filteredLibraryDocs = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return libraryDocs;
    return libraryDocs.filter(
      (d) => d.name.toLowerCase().includes(q) || d.collection.toLowerCase().includes(q),
    );
  }, [libraryDocs, librarySearch]);

  const bookmarkedPages = useMemo(() => bookmarks.map((b) => b.page), [bookmarks]);
  const bookmarksByPage = useMemo(() => {
    const map: Record<number, PageBookmark> = {};
    for (const b of bookmarks) map[b.page] = b;
    return map;
  }, [bookmarks]);

  const isCurrentPageBookmarked = bookmarkedPages.includes(pageNumber);

  const jumpToPage = useCallback(
    (target: number) => {
      const clamped = Math.max(1, Math.min(totalPages || 1, Math.round(target)));
      setPageDirection(clamped >= pageNumber ? "next" : "prev");
      setPageNumber(clamped);
      setScrollRequest((prev) => ({ page: clamped, seq: (prev?.seq ?? 0) + 1 }));
    },
    [pageNumber, totalPages],
  );

  const handleStepPage = useCallback(
    (delta: number) => {
      const step = scrollMode === "book" ? delta * 2 : delta;
      jumpToPage(pageNumber + step);
    },
    [jumpToPage, pageNumber, scrollMode],
  );

  const commitPageAnnotations = useCallback(
    (pageNum: number, nextList: Annotation[]) => {
      if (activeDocId) {
        void saveLocalPageAnnotations(activeDocId, pageNum, nextList);
      }
    },
    [activeDocId],
  );

  const handleAddAnnotation = useCallback(
    (pageNum: number, annot: Annotation) => {
      setAnnotationsByPage((prev) => {
        setHistoryPast((past) => [...past.slice(-29), prev]);
        setHistoryFuture([]);
        const nextList = [...(prev[pageNum] ?? []), annot];
        commitPageAnnotations(pageNum, nextList);
        return { ...prev, [pageNum]: nextList };
      });
    },
    [commitPageAnnotations],
  );

  const handleDeleteAnnotation = useCallback(
    (pageNum: number, id: string) => {
      setAnnotationsByPage((prev) => {
        const list = prev[pageNum] ?? [];
        if (!list.some((a) => a.id === id)) return prev;
        setHistoryPast((past) => [...past.slice(-29), prev]);
        setHistoryFuture([]);
        const nextList = list.filter((a) => a.id !== id);
        commitPageAnnotations(pageNum, nextList);
        return { ...prev, [pageNum]: nextList };
      });
    },
    [commitPageAnnotations],
  );

  const handleReplacePageAnnotations = useCallback(
    (pageNum: number, nextAnnotations: Annotation[]) => {
      setAnnotationsByPage((prev) => {
        setHistoryPast((past) => [...past.slice(-29), prev]);
        setHistoryFuture([]);
        commitPageAnnotations(pageNum, nextAnnotations);
        return { ...prev, [pageNum]: nextAnnotations };
      });
    },
    [commitPageAnnotations],
  );

  const handleClearCurrentPage = useCallback(() => {
    const existing = annotationsByPage[pageNumber] ?? [];
    if (existing.length === 0) return;
    handleReplacePageAnnotations(pageNumber, []);
    toast.info(`Cleared annotations on page ${pageNumber}`);
  }, [annotationsByPage, handleReplacePageAnnotations, pageNumber]);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1]!;
      setAnnotationsByPage((curr) => {
        setHistoryFuture((f) => [curr, ...f.slice(0, 29)]);
        for (const pStr of new Set([...Object.keys(curr), ...Object.keys(previous)])) {
          const pNum = Number(pStr);
          commitPageAnnotations(pNum, previous[pNum] ?? []);
        }
        return previous;
      });
      return past.slice(0, -1);
    });
  }, [commitPageAnnotations]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0]!;
      setAnnotationsByPage((curr) => {
        setHistoryPast((p) => [...p.slice(-29), curr]);
        for (const pStr of new Set([...Object.keys(curr), ...Object.keys(next)])) {
          const pNum = Number(pStr);
          commitPageAnnotations(pNum, next[pNum] ?? []);
        }
        return next;
      });
      return future.slice(1);
    });
  }, [commitPageAnnotations]);

  const persistBookmarksList = useCallback(
    (nextList: PageBookmark[], savedPage?: number) => {
      if (!activeDocId) return;
      void saveLocalBookmarks(activeDocId, nextList);
      persistActiveMeta(
        {
          bookmarks: nextList,
          bookmarkedPages: Array.from(new Set(nextList.map((b) => b.page))).sort((a, b) => a - b),
          ...(savedPage ? { lastPage: savedPage } : {}),
          updatedAt: Date.now(),
        },
        true,
      );
    },
    [activeDocId, persistActiveMeta],
  );

  const handleToggleBookmarkPage = useCallback(
    (targetPage: number, customLabel?: string) => {
      setBookmarks((prev) => {
        const existing = prev.find((b) => b.page === targetPage);
        if (existing && !customLabel) {
          const next = prev.filter((b) => b.page !== targetPage);
          persistBookmarksList(next);
          toast.info(`Removed bookmark on page ${targetPage}`);
          return next;
        }
        const label = (customLabel || `Page ${targetPage}`).trim().slice(0, 200);
        const entry: PageBookmark = existing
          ? { ...existing, label }
          : {
              id: `bm_${targetPage}_${Date.now().toString(36)}`,
              page: targetPage,
              label,
              createdAt: Date.now(),
            };
        const next = [...prev.filter((b) => b.page !== targetPage), entry].sort(
          (a, b) => a.page - b.page,
        );
        persistBookmarksList(next, targetPage);
        toast.success(`Bookmarked page ${targetPage} as saved page`);
        return next;
      });
    },
    [persistBookmarksList],
  );

  const handleRenameBookmark = useCallback(
    (bmId: string, nextLabel: string) => {
      const clean = nextLabel.trim().slice(0, 200);
      if (!clean) {
        setEditingBookmarkId(null);
        return;
      }
      setBookmarks((prev) => {
        const next = prev.map((b) => (b.id === bmId ? { ...b, label: clean } : b));
        persistBookmarksList(next);
        return next;
      });
      setEditingBookmarkId(null);
    },
    [persistBookmarksList],
  );

  const handleDeleteBookmarkById = useCallback(
    (bm: PageBookmark) => {
      setBookmarks((prev) => {
        const next = prev.filter((b) => b.id !== bm.id);
        persistBookmarksList(next);
        return next;
      });
    },
    [persistBookmarksList],
  );

  const handlePageCountResolved = useCallback(
    (count: number) => {
      const safe = Math.max(1, count);
      setTotalPages((prev) => (prev === safe ? prev : safe));
      setPageNumber((prev) => (prev > safe ? safe : prev));
      persistActiveMeta({ pageCount: safe }, false);
    },
    [persistActiveMeta],
  );

  const handleSectionsExtracted = useCallback(
    (payload: { sections: PdfSectionItem[]; pageTexts: Record<number, string> }) => {
      setSections(payload.sections);
      setPageTexts(payload.pageTexts);
    },
    [],
  );

  const handleSectionsLoadingChange = useCallback((loading: boolean) => {
    setSectionsLoading(loading);
  }, []);

  const handleVisiblePageChange = useCallback((visible: number) => {
    setPageNumber((prev) => (prev === visible ? prev : visible));
  }, []);

  const handleComputedZoom = useCallback((nextZoom: number) => {
    setZoom((prev) => (Math.abs(prev - nextZoom) < 0.005 ? prev : nextZoom));
  }, []);

  const handleManualZoomChange = useCallback((nextZoom: number) => {
    setFitMode("custom");
    setZoom(Math.max(0.25, Math.min(4.0, Number(nextZoom.toFixed(2)))));
  }, []);

  const handleScrollModeChange = useCallback((mode: ScrollMode) => {
    setScrollMode(mode);
    if (mode === "book") {
      setFitMode("fit-page");
    } else if (mode === "scroll") {
      setFitMode("fit-width");
    } else {
      setFitMode("fit-page");
    }
  }, []);

  const handleLoadLocalFile = useCallback(
    async (dropped: File) => {
      if (onOpenLocalFile) {
        onOpenLocalFile(dropped);
        return;
      }
      setIsLoading(true);
      setLoadError(null);
      try {
        const converted = await convertFileToPdfBytes(dropped);
        await openDocumentFromBytes({
          bytes: converted.bytes,
          name: converted.displayName,
          size: dropped.size || converted.bytes.byteLength,
          source: "local",
        });
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Could not open file.");
        setIsLoading(false);
      }
    },
    [onOpenLocalFile, openDocumentFromBytes],
  );

  const handleReopenLibraryDoc = useCallback(async (docEntry: LibraryDocument) => {
    const bytes = await loadLocalDocumentBlob(docEntry.id);
    if (!bytes) {
      toast.error("File bytes were not found on this PC. Re-open the original file to restore it.");
      return;
    }
    setShowLibraryHome(false);
    setLeftDrawerOpen(false);
    hydratedDocRef.current = null;
    const copyBuf = bytes.slice().buffer as ArrayBuffer;
    setActiveDocId(docEntry.id);
    setActiveDocMeta(docEntry);
    setDisplayName(docEntry.name);
    setAnnotationsByPage(docEntry.annotations ?? {});
    setBookmarks(docEntry.bookmarks ?? []);
    const restoredPage = docEntry.lastPage && docEntry.lastPage >= 1 ? docEntry.lastPage : 1;
    setPageNumber(restoredPage);
    setTotalPages(Math.max(1, docEntry.pageCount || 1));
    setScrollRequest({ page: restoredPage, seq: Date.now() });
    setPdfBytes(copyBuf);
    window.setTimeout(() => {
      hydratedDocRef.current = docEntry.id;
    }, 700);
  }, []);

  const handleDeleteLibraryDoc = useCallback(
    async (docIdToDelete: string) => {
      await deleteLocalDocument(docIdToDelete);
      setLibraryDocs((list) => list.filter((d) => d.id !== docIdToDelete));
      if (activeDocId === docIdToDelete) {
        setPdfBytes(null);
        setActiveDocId("");
        setActiveDocMeta(null);
      }
      toast.info("Removed document from local PC library");
    },
    [activeDocId],
  );

  const handleToggleFavoriteDoc = useCallback(
    async (docEntry: LibraryDocument) => {
      const updated: LibraryDocument = {
        ...docEntry,
        favorite: !docEntry.favorite,
        updatedAt: Date.now(),
      };
      await saveLocalDocumentMeta(updated);
      setLibraryDocs((list) => list.map((d) => (d.id === updated.id ? updated : d)));
      if (activeDocId === updated.id) {
        setActiveDocMeta(updated);
      }
    },
    [activeDocId],
  );

  const handleCreateBlankPdf = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const sheetBytes = await createStudioSheetPdf("Kamimo Studio Sheet");
      const copyBuffer = sheetBytes.slice().buffer as ArrayBuffer;
      await openDocumentFromBytes({
        bytes: copyBuffer,
        name: "Kamimo Studio Sheet.pdf",
        size: copyBuffer.byteLength,
        preferredDocId: makeSafeDocId("sheet"),
        source: "local",
      });
      toast.success("Created blank A4 studio sheet");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create blank sheet");
      setIsLoading(false);
    }
  }, [openDocumentFromBytes]);

  const handleExportPdf = useCallback(async () => {
    if (!pdfBytes) return;
    setIsExporting(true);
    try {
      const outBytes = await exportAnnotatedPdf(pdfBytes, annotationsByPage);
      const blob = new Blob([outBytes as BlobPart], { type: "application/pdf" });
      const base = displayName.replace(/\.[^.]+$/, "");
      const outcome = await saveBlobWithPicker(blob, `${base}-annotated.pdf`);
      if (outcome !== "cancelled") {
        toast.success(
          outcome === "picker" ? "Saved annotated PDF to PC" : "Downloaded annotated PDF",
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setIsExporting(false);
    }
  }, [pdfBytes, annotationsByPage, displayName]);

  const handleClearAllPcData = useCallback(async () => {
    await clearAllLocalPdfData();
    setLibraryDocs([]);
    setNotes([]);
    setActiveNoteId(null);
    setPdfBytes(null);
    setActiveDocId("");
    setActiveDocMeta(null);
    setAnnotationsByPage({});
    setBookmarks([]);
    setConfirmClearOpen(false);
    setShowLibraryHome(false);
    toast.success("Cleared all local PDF data from this PC");
  }, []);

  const handleCreateNote = useCallback(
    (attachToCurrentDoc: boolean) => {
      const newNote: StudioNote = {
        id: `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        docId: attachToCurrentDoc && activeDocId ? activeDocId : null,
        docName: attachToCurrentDoc && activeDocId ? displayName : undefined,
        title: attachToCurrentDoc && activeDocId ? `Notes — ${displayName}` : "Untitled Study Note",
        body: "",
        checklist: [],
        paperStyle: "ruled",
        strokes: [],
        pinned: false,
        updatedAt: Date.now(),
      };
      setNotes((prev) => [newNote, ...prev]);
      setActiveNoteId(newNote.id);
      void saveLocalNote(newNote);
    },
    [activeDocId, displayName],
  );

  const handleUpdateNote = useCallback((updated: StudioNote) => {
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    void saveLocalNote(updated);
  }, []);

  const handleDeleteNote = useCallback(
    (noteId: string) => {
      setNotes((prev) => {
        const remaining = prev.filter((n) => n.id !== noteId);
        if (activeNoteId === noteId) {
          setActiveNoteId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      void deleteLocalNote(noteId);
    },
    [activeNoteId],
  );

  const handleSendAnswerToNotepad = useCallback(
    (text: string, title?: string) => {
      const noteId = `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const newNote: StudioNote = {
        id: noteId,
        docId: activeDocId || null,
        docName: activeDocId ? displayName : undefined,
        title: title || `Gemini — Page ${pageNumber}`,
        body: text.trim() + "\n",
        checklist: [],
        paperStyle: "ruled",
        strokes: [],
        pinned: false,
        updatedAt: Date.now(),
      };
      setNotes((prev) => [newNote, ...prev]);
      setActiveNoteId(noteId);
      void saveLocalNote(newNote);
      setRightTab("notepad");
      setRightPanelOpen(true);
      toast.success("Sent answer to Studio Notepad");
    },
    [activeDocId, displayName, pageNumber],
  );

  const handleAskGeminiAboutSection = useCallback((section: PdfSectionItem) => {
    setRightTab("gemini");
    setRightPanelOpen(true);
    setPendingGeminiPrompt({
      text: `Explain the section "${section.title}" starting at [Page ${section.page}]. Include key definitions and cite [Page N] references.`,
      sectionTitle: section.title,
      seq: Date.now(),
    });
  }, []);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null,
    [notes, activeNoteId],
  );

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el || typeof document === "undefined") return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen?.();
    } else {
      void el.requestFullscreen?.();
    }
  }, []);

  const cycleReadingFilter = useCallback(() => {
    setReadingFilter((prev) => {
      const idx = READING_FILTERS.findIndex((f) => f.id === prev);
      return READING_FILTERS[(idx + 1) % READING_FILTERS.length]!.id;
    });
  }, []);

  const triggerOpenFilePicker = useCallback(() => {
    if (onOpenLocalFile) {
      onOpenLocalFile();
      return;
    }
    fileInputRef.current?.click();
  }, [onOpenLocalFile]);

  // Global keyboard shortcuts inside viewer (tool keys, Undo/Redo, Bookmark, Page Turn)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (!pdfBytes) return;

      if (e.key === "ArrowLeft" && scrollMode !== "scroll") {
        e.preventDefault();
        handleStepPage(-1);
        return;
      }
      if (e.key === "ArrowRight" && scrollMode !== "scroll") {
        e.preventDefault();
        handleStepPage(1);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case "v":
          setTool("select");
          break;
        case "g":
          setTool("hand");
          break;
        case "h":
          setTool("highlight");
          break;
        case "u":
          setTool("underline");
          break;
        case "p":
          setTool("pen");
          break;
        case "e":
          setTool("eraser");
          break;
        case "t":
          setTool("text");
          break;
        case "m":
          setTool("scale");
          break;
        case "l":
          setTool("laser");
          break;
        case "b":
          handleToggleBookmarkPage(pageNumber);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleRedo,
    handleStepPage,
    handleToggleBookmarkPage,
    handleUndo,
    pageNumber,
    pdfBytes,
    scrollMode,
  ]);

  const railTools: Array<{ id: ToolMode; label: string; keyHint: string; icon: React.ReactNode }> =
    [
      { id: "select", label: "Select", keyHint: "V", icon: <MousePointer2 className="h-4 w-4" /> },
      { id: "hand", label: "Hand Pan", keyHint: "G", icon: <Hand className="h-4 w-4" /> },
      {
        id: "highlight",
        label: "Highlighter",
        keyHint: "H",
        icon: <Highlighter className="h-4 w-4" />,
      },
      {
        id: "underline",
        label: "Underline",
        keyHint: "U",
        icon: <Underline className="h-4 w-4" />,
      },
      { id: "pen", label: "Pen / Marker", keyHint: "P", icon: <PenTool className="h-4 w-4" /> },
      { id: "eraser", label: "Spatial Eraser", keyHint: "E", icon: <Eraser className="h-4 w-4" /> },
      { id: "text", label: "Text Note", keyHint: "T", icon: <Type className="h-4 w-4" /> },
      { id: "scale", label: "Scale Ruler", keyHint: "M", icon: <Ruler className="h-4 w-4" /> },
      { id: "laser", label: "Laser Pointer", keyHint: "L", icon: <Sparkles className="h-4 w-4" /> },
    ];

  const activeFilterLabel =
    READING_FILTERS.find((f) => f.id === readingFilter)?.label ?? "Original";
  const showLanding = !pdfBytes && !isLoading && !loadError && !showLibraryHome;

  return (
    <div
      ref={rootRef}
      className={`atelier-pdf-root ${isDark ? "atelier-dark" : "atelier-light"} flex flex-col w-full h-full min-h-[420px] overflow-hidden ${className}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_FILE_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void handleLoadLocalFile(picked);
          e.target.value = "";
        }}
      />

      {/* Top Kamimo PDF Toolbar */}
      <div className="sketch-panel border-x-0 border-t-0 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shrink-0 z-20">
        {/* Left: Brand Mark + Sidebar + View Modes */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setPdfBytes(null);
              setShowLibraryHome(false);
            }}
            title="Kamimo PDF home"
            className="flex items-center gap-2 pr-1 cursor-pointer"
          >
            <AtelierLogoMark className="h-5 w-4" />
            {!compact && (
              <span className="hidden md:inline font-display text-xs font-bold tracking-tight text-[var(--ink)]">
                Kamimo PDF
              </span>
            )}
          </button>

          <div className="h-4 w-px bg-[var(--border-ink)]" />

          <button
            type="button"
            onClick={() => setLeftDrawerOpen((v) => !v)}
            title="Sections, Bookmarks & Library"
            className={`sketch-btn-sm p-1.5 flex items-center gap-1 text-[11px] font-semibold transition-colors ${
              leftDrawerOpen ? "btn-blue" : "btn-paper"
            }`}
          >
            <ListTree className="h-3.5 w-3.5" />
            {!compact && <span className="hidden lg:inline">Outline</span>}
          </button>

          {/* View Mode: Book Spread / Scroll / Single */}
          <div className="flex items-center rounded-lg bg-[var(--bg-surface-alt)] p-0.5 gap-0.5">
            {SCROLL_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleScrollModeChange(m.id)}
                title={`${m.label} view`}
                className={`sketch-btn-sm px-1.5 py-1 flex items-center gap-1 text-[11px] font-semibold transition-colors ${
                  scrollMode === m.id ? "btn-blue" : "btn-paper opacity-80 hover:opacity-100"
                }`}
              >
                {m.icon}
                {!compact && <span className="hidden xl:inline">{m.label}</span>}
              </button>
            ))}
          </div>

          {/* Color Swatches & Contextual Tool Options */}
          {pdfBytes && !compact && (
            <>
              <div className="h-4 w-px bg-[var(--border-ink)] hidden sm:block" />
              <div className="hidden sm:flex items-center gap-1">
                {TOOL_COLORS.map((hex) => (
                  <ActionTooltip key={hex} label={`Ink color ${hex}`}>
                    <button
                      type="button"
                      onClick={() => setActiveColor(hex)}
                      aria-label={`Ink color ${hex}`}
                      className={`h-4 w-4 rounded-full border transition-transform cursor-pointer ${
                        activeColor === hex
                          ? "scale-110 ring-2 ring-[var(--primary-yellow)] ring-offset-1 ring-offset-[var(--bg-surface)] border-white"
                          : "border-black/20 hover:scale-105"
                      }`}
                      style={{ backgroundColor: isDark && hex === "#1D1D1F" ? "#E8F0E4" : hex }}
                    />
                  </ActionTooltip>
                ))}
              </div>
            </>
          )}

          {tool === "pen" && (
            <div className="hidden md:flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg p-0.5 text-[10px] font-semibold">
              {(["ink", "marker"] as PenStyle[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setPenStyle(s);
                    setStrokeWidth(s === "marker" ? 5 : 2.5);
                  }}
                  className={`px-1.5 py-0.5 rounded-md cursor-pointer capitalize ${
                    penStyle === s ? "bg-[var(--bg-surface)] text-[var(--ink)]" : "opacity-70"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {tool === "highlight" && (
            <div className="hidden md:flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg p-0.5 text-[10px] font-semibold">
              {(["box", "pen"] as HighlightStyle[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setHighlightStyle(s);
                    setHighlightWidth(s === "pen" ? 16 : 18);
                  }}
                  className={`px-1.5 py-0.5 rounded-md cursor-pointer capitalize ${
                    highlightStyle === s ? "bg-[var(--bg-surface)] text-[var(--ink)]" : "opacity-70"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {tool === "underline" && (
            <div className="hidden md:flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg p-0.5 text-[10px] font-semibold">
              {(["straight", "wavy"] as UnderlineStyle[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setUnderlineStyle(s);
                    setUnderlineThickness(2);
                  }}
                  className={`px-1.5 py-0.5 rounded-md cursor-pointer capitalize ${
                    underlineStyle === s ? "bg-[var(--bg-surface)] text-[var(--ink)]" : "opacity-70"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {tool === "eraser" && (
            <input
              type="range"
              min={8}
              max={42}
              value={eraserSize}
              onChange={(e) => setEraserSize(Number(e.target.value))}
              title={`Eraser size ${eraserSize}px`}
              className="hidden md:block w-16 accent-[var(--primary-red)]"
            />
          )}

          {tool === "text" && (
            <select
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              title="Text size"
              className="hidden md:block sketch-input px-1 py-0.5 text-[10px] font-semibold"
            >
              {[11, 13, 14, 16, 20, 24].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}px
                </option>
              ))}
            </select>
          )}

          {tool === "scale" && (
            <select
              value={scaleUnit}
              onChange={(e) => setScaleUnit(e.target.value as ScaleUnit)}
              title="Scale unit"
              className="hidden md:block sketch-input px-1 py-0.5 text-[10px] font-semibold"
            >
              {(["mm", "cm", "in", "pt"] as ScaleUnit[]).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right: Undo/Redo, Page Nav, Zoom, Filter, Export, Studio Panel, Theme, Fullscreen */}
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {pdfBytes && (
            <>
              <ActionTooltip label={historyPast.length === 0 ? "Nothing to undo" : "Undo (Ctrl+Z)"}>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyPast.length === 0}
                  aria-label="Undo (Ctrl+Z)"
                  className="sketch-btn-sm btn-paper p-1.5 disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
              <ActionTooltip
                label={historyFuture.length === 0 ? "Nothing to redo" : "Redo (Ctrl+Shift+Z)"}
              >
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={historyFuture.length === 0}
                  aria-label="Redo (Ctrl+Shift+Z)"
                  className="sketch-btn-sm btn-paper p-1.5 disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
              <ActionTooltip
                label={
                  (annotationsByPage[pageNumber]?.length ?? 0) === 0
                    ? "No annotations on this page"
                    : "Clear page annotations"
                }
              >
                <button
                  type="button"
                  onClick={handleClearCurrentPage}
                  disabled={(annotationsByPage[pageNumber]?.length ?? 0) === 0}
                  aria-label="Clear page annotations"
                  className="sketch-btn-sm btn-paper p-1.5 text-[var(--primary-red)] disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>

              <div className="h-4 w-px bg-[var(--border-ink)] mx-0.5" />

              {/* Page Navigation */}
              <div className="flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg px-1 py-0.5">
                <ActionTooltip label={pageNumber <= 1 ? "Already on first page" : "Previous page"}>
                  <button
                    type="button"
                    onClick={() => handleStepPage(-1)}
                    disabled={pageNumber <= 1}
                    aria-label="Previous page"
                    className="sketch-btn-sm btn-paper p-0.5 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = Number(pageInput);
                    if (Number.isFinite(parsed)) jumpToPage(parsed);
                  }}
                  className="flex items-center gap-1 text-[11px] font-mono tabular-nums"
                >
                  <input
                    type="text"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onBlur={() => {
                      const parsed = Number(pageInput);
                      if (Number.isFinite(parsed) && parsed >= 1) jumpToPage(parsed);
                      else setPageInput(String(pageNumber));
                    }}
                    aria-label="Current page"
                    className="w-8 bg-transparent text-center font-semibold text-[var(--primary-blue)] focus:outline-none"
                  />
                  <span className="opacity-70">/ {totalPages}</span>
                </form>
                <ActionTooltip
                  label={pageNumber >= totalPages ? "Already on last page" : "Next page"}
                >
                  <button
                    type="button"
                    onClick={() => handleStepPage(1)}
                    disabled={pageNumber >= totalPages}
                    aria-label="Next page"
                    className="sketch-btn-sm btn-paper p-0.5 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              </div>

              {/* Zoom Controls (25%-400%, Fit Width, Fit Page, Actual 100%) */}
              <div className="hidden sm:flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg px-1 py-0.5">
                <ActionTooltip label="Zoom out">
                  <button
                    type="button"
                    onClick={() => handleManualZoomChange(zoom - 0.15)}
                    aria-label="Zoom out"
                    className="sketch-btn-sm btn-paper p-0.5"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
                <button
                  type="button"
                  onClick={() =>
                    setFitMode((prev) =>
                      prev === "fit-page"
                        ? "fit-width"
                        : prev === "fit-width"
                          ? "actual"
                          : "fit-page",
                    )
                  }
                  title="Cycle Fit Page / Fit Width / Actual Size (100%)"
                  className="px-1 text-[10px] font-mono font-semibold tabular-nums cursor-pointer min-w-[40px] text-center"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <ActionTooltip label="Zoom in">
                  <button
                    type="button"
                    onClick={() => handleManualZoomChange(zoom + 0.15)}
                    aria-label="Zoom in"
                    className="sketch-btn-sm btn-paper p-0.5"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </ActionTooltip>
              </div>

              {/* Reading Filter */}
              <button
                type="button"
                onClick={cycleReadingFilter}
                title={`Reading filter: ${activeFilterLabel}`}
                className="sketch-btn-sm btn-paper px-1.5 py-1 flex items-center gap-1 text-[10px] font-semibold"
              >
                <SunMoon className="h-3.5 w-3.5" />
                {!compact && <span className="hidden xl:inline">{activeFilterLabel}</span>}
              </button>

              {/* Save to PC (showSaveFilePicker with download fallback) */}
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExportPdf()}
                title={isExporting ? "Exporting annotated PDF…" : "Save annotated PDF to PC"}
                className="sketch-btn-sm btn-paper p-1.5 flex items-center gap-1 text-[11px] font-semibold disabled:opacity-45 disabled:cursor-wait"
              >
                <Download className="h-3.5 w-3.5" />
                {!compact && <span className="hidden xl:inline">Save to PC</span>}
              </button>
            </>
          )}

          {onSaveCopyToPc && pdfBytes && !compact && (
            <ActionTooltip label="Save original copy to PC">
              <button
                type="button"
                onClick={onSaveCopyToPc}
                aria-label="Save original copy to PC"
                className="sketch-btn-sm btn-paper p-1.5 hidden 2xl:flex"
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </button>
            </ActionTooltip>
          )}

          {/* Right Studio Panel: Notepad */}
          <button
            type="button"
            onClick={() => {
              if (rightPanelOpen && rightTab === "notepad") setRightPanelOpen(false);
              else {
                setRightTab("notepad");
                setRightPanelOpen(true);
              }
            }}
            title="Studio Notepad"
            className={`sketch-btn-sm p-1.5 flex items-center gap-1 text-[11px] font-semibold ${
              rightPanelOpen && rightTab === "notepad" ? "btn-blue" : "btn-paper"
            }`}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            {!compact && <span className="hidden lg:inline">Notes</span>}
          </button>

          {/* Right Studio Panel: Ask Gemini */}
          <button
            type="button"
            onClick={() => {
              if (rightPanelOpen && rightTab === "gemini") setRightPanelOpen(false);
              else {
                setRightTab("gemini");
                setRightPanelOpen(true);
              }
            }}
            title="Ask Gemini"
            className={`sketch-btn-sm p-1.5 flex items-center gap-1 text-[11px] font-semibold ${
              rightPanelOpen && rightTab === "gemini" ? "btn-yellow" : "btn-paper"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            {!compact && <span className="hidden lg:inline">Ask Gemini</span>}
          </button>

          {/* Independent Animated Sun/Moon Theme Toggle */}
          <AnimatedThemeToggle isDark={isDark} onToggle={toggleTheme} />

          {/* Fullscreen */}
          <ActionTooltip label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="sketch-btn-sm btn-paper p-1.5"
            >
              {isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </ActionTooltip>
        </div>
      </div>

      {/* Reading Progress Strip */}
      {pdfBytes && (
        <div className="h-[3px] w-full bg-[var(--bg-surface-alt)] shrink-0">
          <div
            className="h-full bg-[var(--primary-blue)] transition-[width] duration-200"
            style={{ width: `${Math.round(Math.max(0, Math.min(1, readingProgress)) * 100)}%` }}
          />
        </div>
      )}

      {/* Main Studio Body */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        {/* Vertical Left Annotation Tool Rail (shown when a PDF is open) */}
        {pdfBytes && (
          <div className="sketch-panel border-y-0 border-l-0 w-11 shrink-0 flex flex-col items-center py-2 gap-1 z-10 overflow-y-auto">
            {railTools.map((t) => (
              <ActionTooltip key={t.id} label={`${t.label} (${t.keyHint})`} side="right">
                <button
                  type="button"
                  onClick={() => setTool(t.id)}
                  aria-label={`${t.label} (${t.keyHint})`}
                  className={`sketch-btn-sm h-8 w-8 flex items-center justify-center transition-colors ${
                    tool === t.id ? "btn-yellow" : "btn-paper opacity-85 hover:opacity-100"
                  }`}
                >
                  {t.icon}
                </button>
              </ActionTooltip>
            ))}

            <div className="w-5 h-px bg-[var(--border-ink)] my-1" />

            <ActionTooltip
              label={
                isCurrentPageBookmarked ? "Remove page bookmark (B)" : "Bookmark this page (B)"
              }
              side="right"
            >
              <button
                type="button"
                onClick={() => handleToggleBookmarkPage(pageNumber)}
                aria-label="Toggle page bookmark"
                className={`sketch-btn-sm h-8 w-8 flex items-center justify-center transition-colors ${
                  isCurrentPageBookmarked ? "btn-red" : "btn-paper opacity-85 hover:opacity-100"
                }`}
              >
                <Bookmark className="h-4 w-4" />
              </button>
            </ActionTooltip>
          </div>
        )}

        {/* Left Collapsible Sidebar: Sections / Bookmarks / Library */}
        {leftDrawerOpen && (
          <aside className="sketch-panel border-y-0 border-l-0 w-72 max-w-[82vw] shrink-0 flex flex-col overflow-hidden z-10">
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-[var(--border-ink)] gap-1">
              <div className="flex items-center gap-0.5 bg-[var(--bg-surface-alt)] rounded-lg p-0.5 flex-1">
                {(
                  [
                    { id: "sections", label: `Sections` },
                    { id: "bookmarks", label: `Marks (${bookmarks.length})` },
                    { id: "library", label: `Library (${libraryDocs.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setLeftTab(tab.id)}
                    className={`flex-1 py-1 px-1 text-[10px] font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                      leftTab === tab.id
                        ? "bg-[var(--bg-surface)] text-[var(--primary-blue)]"
                        : "opacity-75"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <ActionTooltip label="Close sidebar">
                <button
                  type="button"
                  onClick={() => setLeftDrawerOpen(false)}
                  className="sketch-btn-sm btn-paper p-1"
                  aria-label="Close sidebar"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
            </div>

            {leftTab === "sections" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="p-2 border-b border-[var(--border-ink)]">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={sectionSearch}
                      onChange={(e) => setSectionSearch(e.target.value)}
                      placeholder="Search sections…"
                      className="sketch-input w-full py-1.5 pl-8 pr-2 text-xs outline-none"
                    />
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {sectionsLoading ? (
                    <p className="text-xs opacity-60 px-2 py-6 text-center">Reading sections…</p>
                  ) : filteredSections.length === 0 ? (
                    <p className="text-xs opacity-60 px-2 py-6 text-center">
                      {flatSections.length === 0
                        ? "No sections detected yet."
                        : "No matching sections."}
                    </p>
                  ) : (
                    filteredSections.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => jumpToPage(sec.page)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          pageNumber === sec.page
                            ? "bg-[var(--primary-blue-soft)] text-[var(--primary-blue)] font-semibold"
                            : "hover:bg-[var(--bg-surface-alt)]"
                        }`}
                        style={{ paddingLeft: `${10 + Math.max(0, sec.level - 1) * 10}px` }}
                      >
                        <span className="truncate">{sec.title}</span>
                        <span className="font-mono text-[10px] opacity-60 shrink-0 tabular-nums">
                          {sec.page}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {leftTab === "bookmarks" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                {pdfBytes && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleToggleBookmarkPage(
                        pageNumber,
                        newBookmarkLabel.trim() || `Page ${pageNumber}`,
                      );
                      setNewBookmarkLabel("");
                    }}
                    className="p-2 border-b border-[var(--border-ink)] flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={newBookmarkLabel}
                      onChange={(e) => setNewBookmarkLabel(e.target.value)}
                      placeholder={`Label for p.${pageNumber}…`}
                      className="sketch-input flex-1 px-2.5 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="submit"
                      className="sketch-btn-sm btn-red px-2 py-1 text-xs font-semibold flex items-center gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      Add
                    </button>
                  </form>
                )}
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {bookmarks.length === 0 ? (
                    <p className="text-xs opacity-60 px-2 py-6 text-center">
                      No bookmarks yet. Press B or click a page corner to pin a page.
                    </p>
                  ) : (
                    bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg hover:bg-[var(--bg-surface-alt)]"
                      >
                        {editingBookmarkId === bm.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleRenameBookmark(bm.id, editingBookmarkText);
                            }}
                            className="flex flex-1 items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingBookmarkText}
                              onChange={(e) => setEditingBookmarkText(e.target.value)}
                              onBlur={() => handleRenameBookmark(bm.id, editingBookmarkText)}
                              className="sketch-input flex-1 px-2 py-0.5 text-xs outline-none"
                            />
                            <button type="submit" className="sketch-btn-sm btn-blue p-1">
                              <Check className="h-3 w-3" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => jumpToPage(bm.page)}
                              className="flex-1 text-left text-xs font-medium cursor-pointer truncate flex items-center gap-1.5"
                            >
                              <Bookmark className="h-3 w-3 shrink-0 text-[var(--primary-red)] fill-current" />
                              <span className="truncate">{bm.label}</span>
                              <span className="font-mono text-[10px] opacity-60 tabular-nums shrink-0">
                                p.{bm.page}
                              </span>
                            </button>
                            <ActionTooltip label="Rename bookmark">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBookmarkId(bm.id);
                                  setEditingBookmarkText(bm.label);
                                }}
                                aria-label="Rename bookmark"
                                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label="Delete bookmark">
                              <button
                                type="button"
                                onClick={() => handleDeleteBookmarkById(bm)}
                                aria-label="Delete bookmark"
                                className="p-1 opacity-70 hover:text-[var(--primary-red)] hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </ActionTooltip>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {leftTab === "library" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="p-2 border-b border-[var(--border-ink)] space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Filter local library…"
                      className="sketch-input w-full py-1.5 pl-8 pr-2 text-xs outline-none"
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={triggerOpenFilePicker}
                      className="sketch-btn-sm btn-blue flex-1 py-1.5 text-[11px] font-semibold"
                    >
                      Open File
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateBlankPdf()}
                      className="sketch-btn-sm btn-yellow flex-1 py-1.5 text-[11px] font-semibold"
                    >
                      Blank A4
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {filteredLibraryDocs.length === 0 ? (
                    <p className="text-xs opacity-60 px-2 py-6 text-center">
                      No local documents saved on this PC yet.
                    </p>
                  ) : (
                    filteredLibraryDocs.map((d) => {
                      const isActive = d.id === activeDocId && Boolean(pdfBytes);
                      const bmCount = d.bookmarks?.length ?? d.bookmarkedPages?.length ?? 0;
                      return (
                        <div
                          key={d.id}
                          className={`group rounded-lg px-2.5 py-2 flex items-start justify-between gap-2 transition-colors ${
                            isActive
                              ? "bg-[var(--primary-yellow-soft)]"
                              : "hover:bg-[var(--bg-surface-alt)]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void handleReopenLibraryDoc(d)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <p className="truncate text-xs font-semibold text-[var(--ink)]">
                              {d.name}
                            </p>
                            <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                              <span className="text-[var(--primary-blue)] font-semibold">
                                p.{d.lastPage || 1}/{d.pageCount || 1}
                              </span>
                              {bmCount > 0 && (
                                <span className="text-[var(--primary-red)]">{bmCount} bm</span>
                              )}
                              <span>{d.collection}</span>
                            </div>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <ActionTooltip
                              label={d.favorite ? "Remove favorite" : "Mark as favorite"}
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleFavoriteDoc(d)}
                                aria-label="Toggle favorite"
                                className={`p-1 cursor-pointer ${
                                  d.favorite
                                    ? "text-[var(--primary-yellow)]"
                                    : "opacity-65 hover:opacity-100"
                                }`}
                              >
                                <Star
                                  className={`h-3.5 w-3.5 ${d.favorite ? "fill-current" : ""}`}
                                />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label={`Delete ${d.name}`}>
                              <button
                                type="button"
                                onClick={() => void handleDeleteLibraryDoc(d.id)}
                                aria-label={`Delete ${d.name}`}
                                className="p-1 opacity-65 hover:text-[var(--primary-red)] hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </ActionTooltip>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="border-t border-[var(--border-ink)] p-2 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-[var(--ink-muted)]">Stored locally on PC</span>
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    disabled={libraryDocs.length === 0 && notes.length === 0}
                    title={
                      libraryDocs.length === 0 && notes.length === 0
                        ? "No local PC data to clear"
                        : "Remove all local PDFs and notes from this PC"
                    }
                    className="text-[10px] font-semibold text-[var(--primary-red)] hover:underline disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Clear PC data
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Center Canvas / Landing / Local Library Home */}
        <div className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-canvas)]">
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center p-8">
              <PencilLoader label="Opening in Kamimo PDF…" />
            </div>
          ) : loadError ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <div className="sketch-card max-w-md w-full p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--primary-red)]">
                  Could not open document
                </p>
                <p className="text-xs opacity-85 leading-relaxed">{loadError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {(src || file) && (
                    <button
                      type="button"
                      onClick={() => setReloadSeq((n) => n + 1)}
                      className="sketch-btn btn-paper border border-[var(--border-ink)] px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={triggerOpenFilePicker}
                    className="sketch-btn btn-blue px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>Open File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateBlankPdf()}
                    className="sketch-btn btn-yellow px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    <span>Blank Sheet</span>
                  </button>
                </div>
              </div>
            </div>
          ) : showLanding ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsLandingDragOver(true);
              }}
              onDragLeave={() => setIsLandingDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsLandingDragOver(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped && isSupportedDocumentFile(dropped)) {
                  void handleLoadLocalFile(dropped);
                } else if (dropped) {
                  toast.error("Unsupported file format.");
                }
              }}
              className="flex-1 overflow-y-auto p-6 sm:p-10 flex flex-col items-center justify-center"
            >
              <div className="w-full max-w-2xl space-y-6">
                <div
                  className="rounded-2xl p-8 sm:p-10 text-center transition-colors"
                  style={{
                    backgroundColor: isLandingDragOver
                      ? "var(--primary-yellow-soft)"
                      : "var(--bg-surface)",
                    border: isLandingDragOver
                      ? "1.5px dashed var(--primary-blue)"
                      : "1px solid var(--border-ink)",
                  }}
                >
                  <div className="mx-auto mb-5 flex items-center justify-center gap-2.5">
                    <AtelierLogoMark className="h-8 w-6" />
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
                    {isLandingDragOver
                      ? "Drop your document to open"
                      : "Kamimo PDF Reader & Studio"}
                  </h1>
                  <p className="mt-2.5 max-w-lg mx-auto text-sm leading-relaxed text-[var(--ink-muted)]">
                    Open PDF, Word (.docx), Markdown, TXT, RTF, HTML, CSV, JSON, or images right on
                    your PC. Files stay local in IndexedDB — no sign-in required.
                  </p>

                  <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={triggerOpenFilePicker}
                      className="sketch-btn btn-red inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                    >
                      <FolderOpen className="h-4 w-4" />
                      Open File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowLibraryHome(true);
                        void refreshLibraryList();
                      }}
                      className="sketch-btn btn-blue inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                    >
                      <Library className="h-4 w-4" />
                      Continue to Library
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateBlankPdf()}
                      className="sketch-btn btn-yellow inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Blank Sheet
                    </button>
                    {onImportFromDrive && (
                      <button
                        type="button"
                        onClick={onImportFromDrive}
                        className="sketch-btn btn-paper border border-[var(--border-ink)] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold"
                      >
                        <Cloud className="h-4 w-4 text-[var(--primary-blue)]" />
                        Google Drive
                      </button>
                    )}
                  </div>
                </div>

                {libraryDocs.length > 0 && (
                  <div className="flex items-center justify-between px-1 text-xs text-[var(--ink-muted)]">
                    <span>
                      {libraryDocs.length} local{" "}
                      {libraryDocs.length === 1 ? "document" : "documents"} stored on this PC
                    </span>
                    <button
                      type="button"
                      onClick={() => setConfirmClearOpen(true)}
                      className="font-semibold text-[var(--primary-red)] hover:underline cursor-pointer"
                    >
                      Clear PC data
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : showLibraryHome && !pdfBytes ? (
            <div className="flex-1 overflow-y-auto p-6 sm:p-10">
              <div className="mx-auto max-w-3xl space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <AtelierLogoMark className="h-6 w-5" />
                    <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                      Local PC Library
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={triggerOpenFilePicker}
                      className="sketch-btn btn-red px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Open File
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateBlankPdf()}
                      className="sketch-btn btn-yellow px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Blank Sheet
                    </button>
                    {libraryDocs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearOpen(true)}
                        className="sketch-btn btn-paper border border-[var(--border-ink)] px-3 py-2 text-xs font-semibold text-[var(--primary-red)]"
                      >
                        Clear PC data
                      </button>
                    )}
                  </div>
                </div>

                {libraryDocs.length === 0 ? (
                  <div className="sketch-card p-10 text-center space-y-3">
                    <p className="text-sm font-semibold text-[var(--ink)]">
                      Your local library is empty
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Open any document from your PC or start a blank A4 sheet. Everything stays
                      private in IndexedDB.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {libraryDocs.map((d) => {
                      const bmCount = d.bookmarks?.length ?? d.bookmarkedPages?.length ?? 0;
                      return (
                        <div
                          key={d.id}
                          className="sketch-card p-4 flex items-start justify-between gap-3 hover:border-[var(--primary-blue)] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => void handleReopenLibraryDoc(d)}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <p className="truncate font-display text-sm font-bold text-[var(--ink)]">
                              {d.name}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                              <span className="text-[var(--primary-blue)] font-semibold">
                                p.{d.lastPage || 1}/{d.pageCount || 1}
                              </span>
                              {bmCount > 0 && (
                                <span className="text-[var(--primary-red)] font-semibold">
                                  {bmCount} {bmCount === 1 ? "bookmark" : "bookmarks"}
                                </span>
                              )}
                            </div>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <ActionTooltip
                              label={d.favorite ? "Remove favorite" : "Mark as favorite"}
                            >
                              <button
                                type="button"
                                onClick={() => void handleToggleFavoriteDoc(d)}
                                aria-label="Toggle favorite"
                                className={`p-1 cursor-pointer ${
                                  d.favorite
                                    ? "text-[var(--primary-yellow)]"
                                    : "opacity-65 hover:opacity-100"
                                }`}
                              >
                                <Star className={`h-4 w-4 ${d.favorite ? "fill-current" : ""}`} />
                              </button>
                            </ActionTooltip>
                            <ActionTooltip label={`Delete ${d.name}`}>
                              <button
                                type="button"
                                onClick={() => void handleDeleteLibraryDoc(d.id)}
                                aria-label={`Delete ${d.name}`}
                                className="p-1 opacity-65 hover:text-[var(--primary-red)] hover:opacity-100 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </ActionTooltip>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <PDFCanvas
              pdfBytes={pdfBytes}
              docId={activeDocId}
              docName={displayName}
              pageNumber={pageNumber}
              pageDirection={pageDirection}
              scrollRequest={scrollRequest}
              scrollMode={scrollMode}
              fitMode={fitMode}
              zoom={zoom}
              tool={tool}
              penStyle={penStyle}
              highlightStyle={highlightStyle}
              highlightWidth={highlightWidth}
              underlineStyle={underlineStyle}
              underlineThickness={underlineThickness}
              eraserSize={eraserSize}
              activeColor={activeColor}
              strokeWidth={strokeWidth}
              fontSize={fontSize}
              readingFilter={readingFilter}
              scaleUnit={scaleUnit}
              scaleRatio={scaleRatio}
              laserColor={laserColor}
              annotationsByPage={annotationsByPage}
              bookmarkedPages={bookmarkedPages}
              bookmarksByPage={bookmarksByPage}
              flatSections={flatSections}
              showInlineDividers={!compact}
              onToggleBookmarkPage={handleToggleBookmarkPage}
              onReadingProgressChange={setReadingProgress}
              onPageCountResolved={handlePageCountResolved}
              onSectionsExtracted={handleSectionsExtracted}
              onSectionsLoadingChange={handleSectionsLoadingChange}
              onAskGeminiAboutSection={handleAskGeminiAboutSection}
              onVisiblePageChange={handleVisiblePageChange}
              onComputedZoom={handleComputedZoom}
              onManualZoomChange={handleManualZoomChange}
              onAddAnnotation={handleAddAnnotation}
              onDeleteAnnotation={handleDeleteAnnotation}
              onReplacePageAnnotations={handleReplacePageAnnotations}
              onDropFile={(dropped) => void handleLoadLocalFile(dropped)}
              onOpenFileClick={triggerOpenFilePicker}
              onCreateBlankPdf={() => void handleCreateBlankPdf()}
            />
          )}
        </div>

        {/* Right Studio Panel: Notepad & Ask Gemini */}
        {rightPanelOpen && (
          <aside className="sketch-panel border-y-0 border-r-0 w-80 sm:w-[360px] max-w-[88vw] shrink-0 flex flex-col overflow-hidden z-10">
            <div className="flex items-center justify-between px-2.5 py-2 border-b border-[var(--border-ink)] gap-2">
              <div className="flex items-center gap-1 bg-[var(--bg-surface-alt)] rounded-lg p-0.5 flex-1">
                <button
                  type="button"
                  onClick={() => setRightTab("notepad")}
                  className={`flex-1 py-1 text-[11px] font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1 ${
                    rightTab === "notepad"
                      ? "bg-[var(--bg-surface)] text-[var(--primary-blue)]"
                      : "opacity-75"
                  }`}
                >
                  <NotebookPen className="h-3.5 w-3.5" />
                  Notepad
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab("gemini")}
                  className={`flex-1 py-1 text-[11px] font-semibold rounded-md cursor-pointer flex items-center justify-center gap-1 ${
                    rightTab === "gemini"
                      ? "bg-[var(--primary-yellow)] text-[var(--primary-yellow-ink)]"
                      : "opacity-75"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask Gemini
                </button>
              </div>
              <ActionTooltip label="Close studio panel">
                <button
                  type="button"
                  onClick={() => setRightPanelOpen(false)}
                  className="sketch-btn-sm btn-paper p-1"
                  aria-label="Close studio panel"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </ActionTooltip>
            </div>

            {rightTab === "notepad" ? (
              <StudioNotepad
                notes={notes}
                activeNote={activeNote}
                activeDocId={activeDocId || null}
                activeDocName={displayName}
                currentPage={pageNumber}
                isDark={isDark}
                onSelectNote={(id) => setActiveNoteId(id)}
                onCreateNote={handleCreateNote}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onJumpToPage={jumpToPage}
              />
            ) : (
              <AskGeminiPanel
                documentName={displayName}
                pageNumber={pageNumber}
                totalPages={totalPages}
                pageTexts={pageTexts}
                sections={flatSections}
                pendingPrompt={pendingGeminiPrompt}
                onJumpToPage={jumpToPage}
                onSendToNotepad={handleSendAnswerToNotepad}
              />
            )}
          </aside>
        )}
      </div>

      {/* Inline Clear PC Data Confirmation Modal (no window.confirm) */}
      {confirmClearOpen && (
        <div
          ref={confirmClearDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Clear all local PC data"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="sketch-card w-full max-w-sm p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[var(--ink)]">
              Clear all local PC data?
            </h3>
            <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
              This removes all locally stored PDF files, annotations, bookmarks, and notes from
              IndexedDB on this device.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="sketch-btn btn-paper border border-[var(--border-ink)] px-3.5 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleClearAllPcData()}
                className="sketch-btn btn-red px-3.5 py-2 text-xs font-semibold"
              >
                Clear PC data
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
