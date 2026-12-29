import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  docKind,
  googleViewerTabUrl,
  gviewEmbedUrl,
  isGoogleDriveUrl,
  isPublicUrl,
  officeEmbedUrl,
  type DocKind,
} from "@/lib/viewer";
import { pdfjsLib } from "@/lib/pdfWorker";
import { SecureDocumentViewer } from "@/components/SecureDocumentViewer";
import { AcademicDocumentSkeleton } from "@/components/AcademicDocumentSkeleton";
import { BackButton } from "@/components/BackButton";
import { ActionTooltip } from "@/components/ui/icon-tooltip";

const LazyAtelierPdfViewer = lazy(() =>
  import("@/atelier-pdf/AtelierPdfViewer").then((mod) => ({ default: mod.AtelierPdfViewer })),
);
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCw,
  Scan,
  Search,
  SlidersHorizontal,
  Table as TableIcon,
  ZoomIn,
  ZoomOut,
  Copy,
  Check,
  Keyboard,
  Printer,
  Clock,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";

/* ------------------------------------------------------------------ *
 * Shared states & Components
 * ------------------------------------------------------------------ */

export function ViewerSpinner({
  label = "Preparing your document…",
  name,
}: {
  label?: string;
  name?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <AcademicDocumentSkeleton
        title={name}
        statusMessage={label}
        theme="parchment"
        pageCount={1}
      />
    </div>
  );
}

export function EmbedFrame({
  src,
  title,
  fallbackUrl,
}: {
  src: string;
  title: string;
  fallbackUrl?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [frameFailed, setFrameFailed] = useState(false);

  // Watchdog timer for frame loading
  useEffect(() => {
    setLoaded(false);
    setFrameFailed(false);
    const timer = setTimeout(() => {
      setLoaded(true);
    }, 7000);
    return () => clearTimeout(timer);
  }, [src, reloadKey]);

  const titleKind = docKind(title);
  const srcKind = docKind(src);
  const kind = titleKind !== "other" ? titleKind : srcKind;

  const isPdf =
    kind === "pdf" || title.toLowerCase().endsWith(".pdf") || src.toLowerCase().includes(".pdf");
  if (isPdf) {
    return (
      <Suspense fallback={<ViewerSpinner label="Loading Kamimo PDF…" name={title} />}>
        <LazyAtelierPdfViewer src={src} docId={src} name={title} className="h-[82vh]" />
      </Suspense>
    );
  }

  // If a wrapped Google Docs Viewer or Office Viewer URL was passed with a local/dev target, unwrap it
  let effectiveSrc = src;
  if (src.includes("docs.google.com/gview")) {
    try {
      const parsed = new URL(src);
      const inner = parsed.searchParams.get("url");
      if (inner && !isPublicUrl(inner)) {
        effectiveSrc = inner;
      }
    } catch {
      // ignore
    }
  } else if (src.includes("view.officeapps.live.com/op/embed.aspx")) {
    try {
      const parsed = new URL(src);
      const inner = parsed.searchParams.get("src");
      if (inner && !isPublicUrl(inner)) {
        effectiveSrc = inner;
      }
    } catch {
      // ignore
    }
  }

  const isBlobOrLocal = !isPublicUrl(effectiveSrc);

  if (isBlobOrLocal) {
    if (kind === "docx") {
      return <DocxViewer src={effectiveSrc} name={title} />;
    }
    if (kind === "xlsx" || kind === "pptx" || kind === "office") {
      return <OfficeViewer src={effectiveSrc} name={title} kind={kind} />;
    }
    if (kind === "csv") {
      return <CsvViewer src={effectiveSrc} name={title} />;
    }
    if (kind === "text") {
      return <TextViewer src={effectiveSrc} />;
    }
    if (kind === "image") {
      return <ImageViewer src={effectiveSrc} name={title} />;
    }
    return <SecureDocumentViewer src={effectiveSrc} name={title} fallbackUrl={fallbackUrl} />;
  }

  const googleTabUrl = googleViewerTabUrl(fallbackUrl || effectiveSrc, title);

  return (
    <div className="relative flex flex-col h-[82vh] w-full overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Globe className="h-3.5 w-3.5" />
          <span className="truncate max-w-xs sm:max-w-md font-medium">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              setLoaded(false);
              setFrameFailed(false);
              setReloadKey((k) => k + 1);
            }}
          >
            <RefreshCw className="mr-1 h-3 w-3" /> Reload preview
          </Button>
          <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
            <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1 h-3 w-3" /> Open in Google Tab
            </a>
          </Button>
          {fallbackUrl && isPublicUrl(fallbackUrl) && (
            <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
              <a href={fallbackUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 h-3 w-3" /> Open source in new tab
              </a>
            </Button>
          )}
        </div>
      </div>

      <div className="relative flex-1 w-full bg-muted/20">
        {!loaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-background/90">
            <ViewerSpinner label="Loading preview frame…" name={title} />
          </div>
        )}
        {frameFailed ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center p-8 bg-card/95 text-center">
            <div className="max-w-md space-y-3">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
                <Globe className="h-6 w-6" />
              </div>
              <h3 className="font-serif text-lg font-medium text-foreground">
                Document Frame Blocked
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The external document host restricts framing in-app. You can open its source
                directly in a new tab or view via Google Docs Viewer.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {fallbackUrl && isPublicUrl(fallbackUrl) && (
                  <Button asChild size="sm" className="bg-primary hover:bg-primary/90 text-xs">
                    <a href={fallbackUrl} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open Source in New Tab
                    </a>
                  </Button>
                )}
                <Button
                  asChild
                  size="sm"
                  variant={fallbackUrl && isPublicUrl(fallbackUrl) ? "outline" : "default"}
                  className={
                    fallbackUrl && isPublicUrl(fallbackUrl)
                      ? "text-xs"
                      : "bg-primary hover:bg-primary/90 text-xs"
                  }
                >
                  <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in Google Tab
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    setFrameFailed(false);
                    setLoaded(false);
                    setReloadKey((k) => k + 1);
                  }}
                >
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Retry Frame
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <iframe
            key={reloadKey}
            src={effectiveSrc}
            title={title}
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(true);
              setFrameFailed(true);
            }}
            className="h-full w-full border-0"
            allow="autoplay; fullscreen; clipboard-read; clipboard-write"
            sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-downloads"
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Advanced In-App PDF Viewer (PDF.js with zoom, pages, thumbs, rotate)
 * ------------------------------------------------------------------ */

type PdfPage = {
  getViewport: (o: { scale: number; rotation?: number }) => { width: number; height: number };
  render: (o: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => {
    promise: Promise<void>;
    cancel: () => void;
  };
};

type PdfDoc = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
};

export function PdfViewer({ src, name }: { src: string; name: string }) {
  return (
    <Suspense fallback={<ViewerSpinner label="Loading Kamimo PDF…" name={name} />}>
      <LazyAtelierPdfViewer src={src} docId={src} name={name} className="h-[82vh]" />
    </Suspense>
  );
}

export function LegacyPdfViewer({ src, name }: { src: string; name: string }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [zoom, setZoom] = useState(1.0);
  const [rotation, setRotation] = useState(0);
  const [fit, setFit] = useState<"width" | "page" | "custom">("width");
  const [failed, setFailed] = useState(false);
  const [showThumbs, setShowThumbs] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeEngine, setActiveEngine] = useState<"native" | "browser" | "gview" | "office">(
    "native",
  );
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [loadingPage, setLoadingPage] = useState(false);

  const isPublic = isPublicUrl(src);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<{ cancel: () => void; promise?: Promise<void> } | null>(null);

  // Initialize PDF with bundled local worker
  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    setFailed(false);
    setPage(1);
    setPageInput("1");
    setThumbs([]);

    (async () => {
      try {
        let loaded: PdfDoc | null = null;

        // Try ArrayBuffer first (safest for blob, local, and storage data)
        try {
          const resp = await fetch(src);
          if (resp.ok) {
            const ab = await resp.arrayBuffer();
            loaded = (await pdfjsLib.getDocument({
              data: new Uint8Array(ab),
            }).promise) as unknown as PdfDoc;
          }
        } catch (fetchErr) {
          console.warn("ArrayBuffer fetch failed, falling back to direct URL:", fetchErr);
        }

        if (!loaded) {
          loaded = (await pdfjsLib.getDocument({
            url: src,
            withCredentials: false,
          }).promise) as unknown as PdfDoc;
        }

        if (!cancelled && loaded) {
          setDoc(loaded);
          setFailed(false);
        }
      } catch (err) {
        console.warn("Direct PDF loading fallback to browser engine:", err);
        if (!cancelled) {
          setFailed(true);
          setActiveEngine("browser");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [src]);

  // Render current page
  const renderPage = useCallback(
    async (pdf: PdfDoc, pageNumber: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
          await renderTaskRef.current.promise?.catch(() => {});
        } catch {
          // ignore cancel error
        }
      }

      setLoadingPage(true);
      try {
        const p = await pdf.getPage(pageNumber);
        const base = p.getViewport({ scale: 1, rotation });
        const availableWidth = container.clientWidth - 48;
        const availableHeight = container.clientHeight - 48;

        let scale = zoom;
        if (fit === "width") {
          scale = Math.max(0.3, Math.min(3.5, availableWidth / base.width));
        } else if (fit === "page") {
          scale = Math.max(
            0.3,
            Math.min(3.5, Math.min(availableWidth / base.width, availableHeight / base.height)),
          );
        }

        const viewport = p.getViewport({ scale, rotation });
        const ratio = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        const renderTask = p.render({ canvasContext: ctx, viewport });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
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
          // ignore expected cancellation during rapid scroll or zoom
        } else {
          console.error("PDF page render error:", err);
        }
      } finally {
        setLoadingPage(false);
      }
    },
    [zoom, fit, rotation],
  );

  useEffect(() => {
    if (!doc) return;
    void renderPage(doc, page);
  }, [doc, page, renderPage]);

  // Generate page thumbnails in background
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    (async () => {
      const out: string[] = [];
      const count = Math.min(doc.numPages, 30);
      for (let i = 1; i <= count; i += 1) {
        try {
          const p = await doc.getPage(i);
          const viewport = p.getViewport({ scale: 0.2, rotation: 0 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          await p.render({ canvasContext: ctx, viewport }).promise;
          out.push(canvas.toDataURL("image/jpeg", 0.65));
          if (cancelled) return;
        } catch {
          // ignore thumbnail fail
        }
      }
      if (!cancelled) setThumbs(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const handlePageChange = useCallback(
    (newPage: number) => {
      if (!doc) return;
      const clamped = Math.max(1, Math.min(doc.numPages, newPage));
      setPage(clamped);
      setPageInput(String(clamped));
    },
    [doc],
  );

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!isNaN(parsed) && doc) {
      handlePageChange(parsed);
    }
  };

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }

      if (!doc) return;

      const key = e.key;

      if (
        key === "ArrowRight" ||
        key === "PageDown" ||
        key === "j" ||
        key === "n" ||
        (key === " " && !e.shiftKey)
      ) {
        e.preventDefault();
        handlePageChange(page + 1);
      } else if (
        key === "ArrowLeft" ||
        key === "PageUp" ||
        key === "k" ||
        key === "p" ||
        (key === " " && e.shiftKey)
      ) {
        e.preventDefault();
        handlePageChange(page - 1);
      } else if (key === "Home") {
        e.preventDefault();
        handlePageChange(1);
      } else if (key === "End") {
        e.preventDefault();
        handlePageChange(doc.numPages);
      } else if (key === "+" || key === "=") {
        e.preventDefault();
        setFit("custom");
        setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))));
      } else if (key === "-" || key === "_") {
        e.preventDefault();
        setFit("custom");
        setZoom((z) => Math.max(0.3, Number((z - 0.15).toFixed(2))));
      } else if (key === "0") {
        e.preventDefault();
        setFit("width");
      } else if (key.toLowerCase() === "w") {
        e.preventDefault();
        setFit("width");
      } else if (key.toLowerCase() === "h") {
        e.preventDefault();
        setFit("page");
      } else if (key.toLowerCase() === "r") {
        e.preventDefault();
        setRotation((r) => (r + 90) % 360);
      } else if (key.toLowerCase() === "f") {
        e.preventDefault();
        setIsFullscreen((v) => !v);
      } else if (key.toLowerCase() === "t") {
        e.preventDefault();
        setShowThumbs((v) => !v);
      } else if (key === "?") {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      } else if (key === "Escape" && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [doc, page, handlePageChange, isFullscreen]);

  if (activeEngine === "gview" && isPublic) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
          <span className="text-muted-foreground">
            Viewing with <strong>Google Docs Embed Preview</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setFailed(false);
                setActiveEngine("native");
              }}
            >
              <Eye className="mr-1 h-3.5 w-3.5" /> Native Reader
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setActiveEngine("office")}
            >
              Office Web Viewer
            </Button>
          </div>
        </div>
        <EmbedFrame src={gviewEmbedUrl(src)} title={name} fallbackUrl={src} />
      </div>
    );
  }

  if (activeEngine === "office" && isPublic) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
          <span className="text-muted-foreground">
            Viewing with <strong>Microsoft Office Viewer</strong>
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setActiveEngine("gview")}
            >
              Google Docs Viewer
            </Button>
            {!failed && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setActiveEngine("native")}
              >
                Native PDF.js
              </Button>
            )}
          </div>
        </div>
        <EmbedFrame src={officeEmbedUrl(src)} title={name} fallbackUrl={src} />
      </div>
    );
  }

  if (activeEngine === "browser" || (failed && !doc)) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span className="text-muted-foreground">
              Viewing with <strong>Direct Browser PDF Engine</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                setFailed(false);
                setActiveEngine("native");
              }}
            >
              <RefreshCw className="mr-1 h-3.5 w-3.5" /> Canvas Reader (PDF.js)
            </Button>
            {isPublic && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setActiveEngine("gview")}
              >
                Google Docs Embed
              </Button>
            )}
            <Button asChild size="sm" variant="ghost" className="h-7 text-xs">
              <a href={src} download={name}>
                <Download className="mr-1 h-3 w-3" /> Download
              </a>
            </Button>
          </div>
        </div>

        <div className="relative h-[82vh] w-full overflow-hidden rounded-xl border border-border bg-card">
          <Suspense fallback={<ViewerSpinner label="Loading Kamimo PDF…" name={name} />}>
            <LazyAtelierPdfViewer src={src} docId={src} name={name} className="h-full" />
          </Suspense>
        </div>
      </div>
    );
  }

  if (!doc) return <ViewerSpinner label="Loading document with PDF.js…" name={name} />;

  return (
    <div
      className={cn(
        "space-y-3",
        isFullscreen &&
          "fixed inset-0 z-50 bg-background/95 backdrop-blur-md p-4 flex flex-col h-screen overflow-hidden",
      )}
    >
      {/* PDF Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card/90 p-2 shadow-sm shrink-0">
        {/* Navigation */}
        <div className="flex items-center gap-1">
          <ActionTooltip label={page <= 1 ? "Already on first page" : "First page (Home)"}>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="First page (Home)"
              disabled={page <= 1}
              onClick={() => handlePageChange(1)}
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <ActionTooltip
            label={page <= 1 ? "Already on first page" : "Previous page (Left Arrow or K)"}
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Previous page (Left Arrow or K)"
              disabled={page <= 1}
              onClick={() => handlePageChange(page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </ActionTooltip>

          <form onSubmit={handlePageInputSubmit} className="flex items-center gap-1.5 px-1">
            <Input
              type="text"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={handlePageInputSubmit}
              className="h-8 w-12 text-center text-xs"
              aria-label="Current page number"
            />
            <span className="text-xs text-muted-foreground">/ {doc.numPages}</span>
          </form>

          <ActionTooltip
            label={page >= doc.numPages ? "Already on last page" : "Next page (Right Arrow or J)"}
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Next page (Right Arrow or J)"
              disabled={page >= doc.numPages}
              onClick={() => handlePageChange(page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <ActionTooltip label={page >= doc.numPages ? "Already on last page" : "Last page (End)"}>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Last page (End)"
              disabled={page >= doc.numPages}
              onClick={() => handlePageChange(doc.numPages)}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </ActionTooltip>
        </div>

        {/* Zoom & View Modes */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-2">
          <ActionTooltip label="Zoom out (-)">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom out (-)"
              onClick={() => {
                setFit("custom");
                setZoom((z) => Math.max(0.3, Number((z - 0.15).toFixed(2))));
              }}
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
          </ActionTooltip>

          <span className="w-14 text-center text-xs font-medium">
            {fit === "width" ? "Fit W" : fit === "page" ? "Fit H" : `${Math.round(zoom * 100)}%`}
          </span>

          <ActionTooltip label="Zoom in (+)">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom in (+)"
              onClick={() => {
                setFit("custom");
                setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))));
              }}
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
          </ActionTooltip>

          <Button
            variant={fit === "width" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 text-xs px-2.5"
            onClick={() => setFit("width")}
            title="Fit Width (W)"
          >
            Fit width
          </Button>

          <Button
            variant={fit === "page" ? "secondary" : "ghost"}
            size="sm"
            className="h-8 text-xs px-2.5"
            onClick={() => setFit("page")}
            title="Fit Page (H)"
          >
            <Scan className="mr-1.5 h-3.5 w-3.5" /> Fit page
          </Button>

          <ActionTooltip label="Rotate 90° (R)">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Rotate clockwise"
              onClick={() => setRotation((r) => (r + 90) % 360)}
            >
              <RotateCw className="h-4 w-4" />
            </Button>
          </ActionTooltip>

          <Button
            variant={showThumbs ? "secondary" : "ghost"}
            size="sm"
            className="hidden sm:inline-flex h-8 text-xs px-2"
            onClick={() => setShowThumbs((v) => !v)}
            title="Toggle thumbnails (T)"
          >
            <SlidersHorizontal className="mr-1 h-3.5 w-3.5" /> Thumbs
          </Button>
        </div>

        {/* Engine switcher & Shortcuts guide */}
        <div className="flex items-center gap-1.5">
          <ActionTooltip label="Keyboard shortcuts (?)">
            <Button
              variant={showShortcuts ? "secondary" : "ghost"}
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              aria-label="Keyboard shortcuts"
              onClick={() => setShowShortcuts((v) => !v)}
            >
              <Keyboard className="h-4 w-4" />
            </Button>
          </ActionTooltip>

          <ActionTooltip
            label={isFullscreen ? "Exit Fullscreen (Esc or F)" : "Enter Fullscreen (F)"}
          >
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
              onClick={() => setIsFullscreen((v) => !v)}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </ActionTooltip>

          {isPublic ? (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs hidden sm:inline-flex"
              onClick={() => setActiveEngine("gview")}
              title="Switch to Google Docs Embed preview"
            >
              <Globe className="mr-1.5 h-3.5 w-3.5" /> Google Embed
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs hidden sm:inline-flex"
              onClick={() => setActiveEngine("browser")}
              title="Switch to direct browser PDF engine"
            >
              <Eye className="mr-1.5 h-3.5 w-3.5" /> Browser Engine
            </Button>
          )}
        </div>
      </div>

      {/* Keyboard Shortcuts Hint Banner */}
      {showShortcuts && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-foreground">⌨ Shortcuts:</span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">←</kbd> /{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">→</kbd> or{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">J</kbd> /{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">K</kbd> Page
              Navigation
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">+</kbd> /{" "}
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">-</kbd> Zoom
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">W</kbd> Fit
              Width
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">H</kbd> Fit
              Height
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">R</kbd> Rotate
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">F</kbd>{" "}
              Fullscreen
            </span>
            <span>
              <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">T</kbd>{" "}
              Thumbnails
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs px-2"
            onClick={() => setShowShortcuts(false)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {/* Main Canvas & Thumbnails */}
      <div
        className={cn(
          "grid gap-4 transition-all flex-1 min-h-0",
          showThumbs ? "lg:grid-cols-[10rem_1fr]" : "grid-cols-1",
        )}
      >
        {showThumbs && (
          <div
            className={cn(
              "hidden flex-col gap-2 overflow-y-auto rounded-xl border bg-card/60 p-2.5 lg:flex",
              isFullscreen ? "max-h-full" : "max-h-[80vh]",
            )}
          >
            <div className="flex items-center justify-between pb-1 px-1 border-b text-xs text-muted-foreground font-medium">
              <span>Pages ({doc.numPages})</span>
            </div>
            {thumbs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin mb-1.5" />
                <span>Loading thumbs…</span>
              </div>
            ) : (
              thumbs.map((thumb, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handlePageChange(i + 1)}
                  className={cn(
                    "group relative overflow-hidden rounded-md border bg-background transition-all",
                    page === i + 1
                      ? "ring-2 ring-primary shadow-sm"
                      : "opacity-80 hover:opacity-100 hover:border-primary/50",
                  )}
                  aria-label={`Go to page ${i + 1}`}
                >
                  <img src={thumb} alt={`Page ${i + 1}`} className="w-full object-contain" />
                  <span
                    className={cn(
                      "block py-0.5 text-center text-[10px] font-medium",
                      page === i + 1
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/80 text-muted-foreground",
                    )}
                  >
                    {i + 1}
                  </span>
                </button>
              ))
            )}
          </div>
        )}

        <div
          ref={containerRef}
          className={cn(
            "relative overflow-auto rounded-xl border border-border bg-muted/40 p-4 flex flex-col items-center justify-start",
            isFullscreen ? "h-full" : "min-h-[50vh] max-h-[80vh]",
          )}
        >
          {loadingPage && (
            <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 rounded-md border border-border bg-background/95 px-3 py-1 text-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>Rendering page {page}…</span>
            </div>
          )}
          <canvas
            ref={canvasRef}
            className="block mx-auto rounded bg-white shadow-md transition-all"
          />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * DOCX (Mammoth HTML viewer + Office Web / Google Embed Fallback)
 * ------------------------------------------------------------------ */

async function loadMammothConverter(): Promise<
  ((input: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string; messages?: unknown[] }>) | null
> {
  try {
    const { loadMammothConvertToHtml } = await import("@/lib/loadMammoth");
    return await loadMammothConvertToHtml();
  } catch (err) {
    console.warn("Mammoth browser bundle failed:", err);
  }
  return null;
}

export function DocxViewer({
  src,
  name,
  fallbackEmbed,
}: {
  src: string;
  name: string;
  fallbackEmbed?: string;
}) {
  const [html, setHtml] = useState<string | null>(null);
  const [rawText, setRawText] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [fontSize, setFontSize] = useState(16);
  const [theme, setTheme] = useState<"standard" | "parchment" | "night">("standard");
  const [searchQuery, setSearchQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<"html" | "office" | "gview">("html");
  const isPublic = isPublicUrl(src);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [convertFn, response] = await Promise.all([loadMammothConverter(), fetch(src)]);
        if (!response.ok) {
          throw new Error(`Failed to load document (${response.status} ${response.statusText})`);
        }
        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength === 0) {
          throw new Error("The document file is empty (0 bytes).");
        }

        if (!convertFn) {
          throw new Error("Word processor converter (Mammoth) could not be loaded.");
        }

        const result = await convertFn({ arrayBuffer });
        if (!cancelled) {
          // Word files are untrusted input: strip scripts, handlers and script links.
          const generatedHtml =
            DOMPurify.sanitize(result.value) ||
            "<p class='text-muted-foreground italic'>Empty document</p>";
          setHtml(generatedHtml);

          // Extract plain text for word count and search
          const tempDiv = document.createElement("div");
          tempDiv.innerHTML = generatedHtml;
          setRawText(tempDiv.textContent || tempDiv.innerText || "");
        }
      } catch (err) {
        console.warn("Direct DOCX render failed:", err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not parse document directly.");
          if (isPublic) {
            setViewMode("office");
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src, isPublic]);

  const stats = useMemo(() => {
    if (!rawText) return { words: 0, readingMinutes: 0, characters: 0 };
    const words = rawText.trim().split(/\s+/).filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.ceil(words / 200));
    return { words, readingMinutes, characters: rawText.length };
  }, [rawText]);

  const handleCopyText = () => {
    if (!rawText) return;
    void navigator.clipboard.writeText(rawText);
    setCopied(true);
    toast.success("Document text copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  if (isPublic && (viewMode === "office" || (error && viewMode !== "gview" && fallbackEmbed))) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
          <span className="text-muted-foreground">
            Viewing with <strong>Microsoft Office Web Viewer</strong>
          </span>
          <div className="flex items-center gap-2">
            {html && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setViewMode("html")}
              >
                <FileText className="mr-1 h-3 w-3" /> Manuscript HTML
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setViewMode("gview")}
            >
              Google Docs Embed
            </Button>
          </div>
        </div>
        <EmbedFrame src={officeEmbedUrl(src)} title={name} fallbackUrl={src} />
      </div>
    );
  }

  if (isPublic && viewMode === "gview") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-2 text-xs">
          <span className="text-muted-foreground">
            Viewing with <strong>Google Docs Preview</strong>
          </span>
          <div className="flex items-center gap-2">
            {html && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={() => setViewMode("html")}
              >
                Manuscript HTML
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => setViewMode("office")}
            >
              Office Web Viewer
            </Button>
          </div>
        </div>
        <EmbedFrame src={gviewEmbedUrl(src)} title={name} fallbackUrl={src} />
      </div>
    );
  }

  if (error && !html) {
    const googleTabUrl = googleViewerTabUrl(src, name);
    return (
      <div className="flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-xl border border-border bg-card max-w-lg mx-auto my-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-primary/10 text-primary mb-4">
          <FileText className="h-7 w-7" />
        </div>
        <h3 className="font-serif text-xl font-semibold mb-2 text-foreground">{name}</h3>
        <p className="text-muted-foreground text-xs sm:text-sm max-w-md mb-2 leading-relaxed">
          {error.includes("0 bytes") || error.includes("empty")
            ? "This document file appears to be empty (0 bytes) or was not populated properly."
            : "The in-memory Word manuscript converter could not parse this DOCX file directly. You can view it in a Google tab or download to open locally."}
        </p>
        <p className="text-[11px] font-mono text-muted-foreground mb-6 uppercase tracking-wider">
          Format: Word Document (.docx)
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {isPublicUrl(src) && (
            <Button
              asChild
              size="default"
              className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              <a href={src} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" /> Open Source in New Tab
              </a>
            </Button>
          )}
          <Button
            asChild
            size="default"
            variant={isPublicUrl(src) ? "secondary" : "default"}
            className={isPublicUrl(src) ? "gap-2" : "gap-2 bg-primary hover:bg-primary/90"}
          >
            <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" /> Open in Google Tab
            </a>
          </Button>
          <Button asChild variant="outline" size="default" className="gap-2">
            <a href={src} download={name}>
              <Download className="h-4 w-4" /> Download Document
            </a>
          </Button>
        </div>
      </div>
    );
  }

  if (html === null)
    return <ViewerSpinner label="Rendering manuscript with Mammoth…" name={name} />;

  return (
    <div className="space-y-3">
      {/* Top Academic Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border bg-card/80 p-2.5 shadow-sm">
        {/* Zoom & Font controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <ActionTooltip label="Zoom out">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))))}
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <span className="w-12 text-center text-xs font-medium">{Math.round(zoom * 100)}%</span>
          <ActionTooltip label="Zoom in">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.1).toFixed(2))))}
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs px-2"
            onClick={() => {
              setZoom(1);
              setFontSize(16);
            }}
          >
            Reset
          </Button>

          <div className="h-4 w-px bg-border mx-1" />

          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs px-2"
            onClick={() => setFontSize((s) => Math.max(12, s - 1))}
            title="Decrease font size"
          >
            A-
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs px-2"
            onClick={() => setFontSize((s) => Math.min(24, s + 1))}
            title="Increase font size"
          >
            A+
          </Button>
        </div>

        {/* Search & Metadata */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-52">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Find in text…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>

          {/* Theme selector */}
          <div className="flex items-center rounded-lg border bg-muted/30 p-0.5">
            <button
              type="button"
              onClick={() => setTheme("standard")}
              className={cn(
                "px-2 py-1 text-[11px] font-medium rounded-md transition-colors",
                theme === "standard"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => setTheme("parchment")}
              className={cn(
                "px-2 py-1 text-[11px] font-medium rounded-md transition-colors",
                theme === "parchment"
                  ? "bg-[#EFECE6] text-[#141416] border border-[#E2DFD7]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Paper
            </button>
            <button
              type="button"
              onClick={() => setTheme("night")}
              className={cn(
                "px-2 py-1 text-[11px] font-medium rounded-md transition-colors",
                theme === "night"
                  ? "bg-[#1A1A1D] text-[#F3F2EE] border border-[#2D2D32]"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Charcoal
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={handleCopyText}
            title="Copy entire document text"
          >
            {copied ? (
              <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="mr-1 h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={handlePrint}
            title="Print document"
          >
            <Printer className="mr-1 h-3.5 w-3.5" />
            Print
          </Button>

          {isPublic && (
            <div className="flex items-center gap-1.5 pl-1 border-l">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setViewMode("office")}
              >
                Office Embed
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Document Stats Header */}
      <div className="flex items-center justify-between px-3 py-1 text-[11px] text-muted-foreground bg-muted/20 rounded-lg border border-border/40">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <BookOpen className="h-3 w-3 text-primary" />
            <span>{stats.words.toLocaleString()} words</span>
          </span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3 text-muted-foreground" />
            <span>~{stats.readingMinutes} min read</span>
          </span>
          {searchQuery && (
            <>
              <span>·</span>
              <span className="text-primary font-medium">
                Searching: &ldquo;{searchQuery}&rdquo;
              </span>
            </>
          )}
        </div>
        <div className="text-[10px] tracking-wider uppercase font-sans">DOCX Manuscript Engine</div>
      </div>

      {/* Rendered Document Body */}
      <div
        className={cn(
          "max-h-[80vh] overflow-auto rounded-xl border p-8 sm:p-14 transition-colors",
          theme === "standard" && "bg-card text-foreground border-border",
          theme === "parchment" &&
            "bg-[#F9F8F6] dark:bg-[#1A1A1D] text-[#141416] dark:text-[#F3F2EE] border-border",
          theme === "night" && "bg-[#121214] text-[#F3F2EE] border-[#2D2D32]",
        )}
      >
        <article
          className="docx-prose max-w-3xl mx-auto origin-top transition-all"
          style={{
            zoom,
            fontSize: `${fontSize}px`,
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Office Documents (PowerPoint, Excel & General Office Embeds)
 * ------------------------------------------------------------------ */

export function OfficeViewer({
  src,
  name,
  kind,
}: {
  src: string;
  name: string;
  kind?: "pptx" | "xlsx" | "office";
}) {
  const [engine, setEngine] = useState<"office" | "gview">("office");

  const isExcel = kind === "xlsx" || name.endsWith(".xlsx") || name.endsWith(".xls");
  const isPpt = kind === "pptx" || name.endsWith(".pptx") || name.endsWith(".ppt");
  const isPublic = isPublicUrl(src);

  const officeUrl = officeEmbedUrl(src);
  const gviewUrl = gviewEmbedUrl(src);

  if (!isPublic) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card/80 p-3 shadow-sm">
          <div className="flex items-center gap-2">
            {isExcel ? (
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
            ) : isPpt ? (
              <FileText className="h-5 w-5 text-amber-600" />
            ) : (
              <Globe className="h-5 w-5 text-primary" />
            )}
            <div>
              <p className="text-sm font-medium">{name}</p>
              <p className="text-xs text-muted-foreground">
                {isExcel
                  ? "Spreadsheet File (.xlsx)"
                  : isPpt
                    ? "Presentation File (.pptx)"
                    : "Office File"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild size="sm">
              <a href={src} download={name}>
                <Download className="mr-2 h-4 w-4" /> Download File
              </a>
            </Button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center p-12 text-center rounded-xl border border-border bg-card">
          {isExcel ? (
            <FileSpreadsheet className="h-14 w-14 text-primary mb-4" />
          ) : isPpt ? (
            <FileText className="h-14 w-14 text-primary mb-4" />
          ) : (
            <Globe className="h-14 w-14 text-primary mb-4" />
          )}
          <h3 className="font-serif text-xl font-medium mb-2">{name}</h3>
          <p className="text-muted-foreground text-sm max-w-md mb-6">
            This Office document has been loaded securely into Kamimo. You can download and edit it
            locally with Microsoft Office, Google Docs, or LibreOffice.
          </p>
          <div className="flex gap-3">
            <Button asChild>
              <a href={src} download={name}>
                <Download className="mr-2 h-4 w-4" /> Download to Open
              </a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2.5">
        <div className="flex items-center gap-2">
          {isExcel ? (
            <FileSpreadsheet className="h-4 w-4 text-primary" />
          ) : isPpt ? (
            <FileText className="h-4 w-4 text-primary" />
          ) : (
            <Globe className="h-4 w-4 text-primary" />
          )}
          <span className="text-xs font-medium">
            {isExcel ? "Spreadsheet Preview" : isPpt ? "Presentation Slides" : "Office Document"}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            · {kind || "Office"}
          </span>
        </div>

        <Tabs
          value={engine}
          onValueChange={(v) => setEngine(v as "office" | "gview")}
          className="w-auto"
        >
          <TabsList className="h-8">
            <TabsTrigger value="office" className="text-xs px-3">
              Office Web Viewer
            </TabsTrigger>
            <TabsTrigger value="gview" className="text-xs px-3">
              Google Docs Viewer
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <EmbedFrame src={engine === "office" ? officeUrl : gviewUrl} title={name} fallbackUrl={src} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * CSV & Tabular Data Interactive Viewer
 * ------------------------------------------------------------------ */

export function CsvViewer({ src, name }: { src: string; name: string }) {
  const [rows, setRows] = useState<string[][]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(src)
      .then((res) => {
        if (!res.ok) throw new Error("Could not download table data.");
        return res.text();
      })
      .then((raw) => {
        if (cancelled) return;
        // Simple CSV parser supporting quotes and commas/tabs
        const delimiter = src.endsWith(".tsv") || raw.includes("\t") ? "\t" : ",";
        const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
        const parsed = lines.map((line) => {
          // Simple split with basic quote handling
          const cols: string[] = [];
          let current = "";
          let insideQuotes = false;
          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') {
              insideQuotes = !insideQuotes;
            } else if (char === delimiter && !insideQuotes) {
              cols.push(current.trim().replace(/^"|"$/g, ""));
              current = "";
            } else {
              current += char;
            }
          }
          cols.push(current.trim().replace(/^"|"$/g, ""));
          return cols;
        });
        setRows(parsed);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [src]);

  if (loading) return <ViewerSpinner label="Parsing tabular data…" />;
  if (error || rows.length === 0) {
    return <OfficeViewer src={src} name={name} kind="xlsx" />;
  }

  const headers = rows[0] || [];
  const dataRows = rows.slice(1);
  const filtered = search
    ? dataRows.filter((r) => r.some((cell) => cell.toLowerCase().includes(search.toLowerCase())))
    : dataRows;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/80 p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <TableIcon className="h-4 w-4 text-emerald-600" />
          <span className="text-xs font-medium">
            {filtered.length} of {dataRows.length} records
          </span>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search rows…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="max-h-[75vh] overflow-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur border-b">
            <tr>
              <th className="py-2.5 px-3 font-semibold text-muted-foreground w-12 text-center border-r">
                #
              </th>
              {headers.map((h, i) => (
                <th
                  key={i}
                  className="py-2.5 px-3 font-semibold text-foreground border-r last:border-r-0"
                >
                  {h || `Col ${i + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((row, idx) => (
              <tr key={idx} className="hover:bg-muted/40 transition-colors">
                <td className="py-2 px-3 text-center text-muted-foreground border-r bg-muted/10">
                  {idx + 1}
                </td>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="py-2 px-3 border-r last:border-r-0 whitespace-nowrap max-w-xs truncate"
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Text, Markdown and Code Viewer
 * ------------------------------------------------------------------ */

export function TextViewer({ src }: { src: string }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState(14);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(src)
      .then((r) => {
        if (!r.ok) throw new Error("The file could not be downloaded.");
        return r.text();
      })
      .then((t) => !cancelled && setText(t))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (error) {
    const googleTabUrl = googleViewerTabUrl(src, "Document");
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center text-sm text-muted-foreground max-w-lg mx-auto my-6">
        <p className="font-serif text-lg font-semibold text-foreground mb-2">
          Unable to Read Plain Text
        </p>
        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">{error}</p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {isPublicUrl(src) && (
            <Button asChild size="sm" className="bg-primary text-primary-foreground shadow-xs">
              <a href={src} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open Source in New Tab
              </a>
            </Button>
          )}
          <Button asChild variant={isPublicUrl(src) ? "outline" : "default"} size="sm">
            <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open in Google Tab
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={src} download="document.txt">
              <Download className="mr-1.5 h-3.5 w-3.5" /> Download File
            </a>
          </Button>
        </div>
      </div>
    );
  }

  if (text === null) return <ViewerSpinner label="Loading the manuscript text…" />;

  const lines = text.split("\n");
  const filteredLines = filter
    ? lines.filter((l) => l.toLowerCase().includes(filter.toLowerCase()))
    : lines;

  const handleCopy = () => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("Text copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card/80 p-2.5 shadow-sm">
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{lines.length} lines</span>
          <span>·</span>
          <span>{text.length.toLocaleString()} characters</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-48">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Find in text…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            onClick={() => setFontSize((s) => Math.max(10, s - 1))}
          >
            A-
          </Button>
          <span className="text-xs text-muted-foreground">{fontSize}px</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
            onClick={() => setFontSize((s) => Math.min(22, s + 1))}
          >
            A+
          </Button>

          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleCopy}>
            {copied ? (
              <Check className="mr-1 h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="mr-1 h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>

      <div className="max-h-[78vh] overflow-auto rounded-xl border border-border bg-card p-6">
        <pre
          className="font-mono whitespace-pre-wrap leading-relaxed select-text"
          style={{ fontSize: `${fontSize}px` }}
        >
          {filteredLines.join("\n")}
        </pre>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Image Viewer
 * ------------------------------------------------------------------ */

export function ImageViewer({ src, name }: { src: string; name: string }) {
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center text-sm text-muted-foreground max-w-lg mx-auto my-6">
        <p className="font-serif text-lg font-semibold text-foreground mb-2">
          Image Not Loading In-App
        </p>
        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
          The image could not be loaded into the reader frame. You can open its direct source in a
          new tab or download the file.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {isPublicUrl(src) && (
            <Button asChild size="sm" className="bg-primary text-primary-foreground shadow-xs">
              <a href={src} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Open Source in New Tab
              </a>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <a href={src} download={name || "image"}>
              <Download className="mr-1.5 h-3.5 w-3.5" /> Download Image
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border bg-card/80 p-2 shadow-sm">
        <div className="flex items-center gap-2">
          <ActionTooltip label="Zoom out">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.2).toFixed(2))))}
            >
              <ZoomOut className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <span className="w-14 text-center text-xs font-medium">{Math.round(zoom * 100)}%</span>
          <ActionTooltip label="Zoom in">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.2).toFixed(2))))}
            >
              <ZoomIn className="h-4 w-4" />
            </Button>
          </ActionTooltip>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setZoom(1)}>
            Reset
          </Button>
        </div>

        <ActionTooltip label="Rotate 90°">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Rotate 90 degrees"
            onClick={() => setRot((r) => (r + 90) % 360)}
          >
            <RotateCw className="h-4 w-4" />
          </Button>
        </ActionTooltip>
      </div>

      <div className="flex max-h-[78vh] min-h-[50vh] items-center justify-center overflow-auto rounded-xl border border-border bg-muted/30 p-6">
        <img
          src={src}
          alt={name}
          onError={() => setHasError(true)}
          className="max-h-full max-w-full object-contain transition-transform"
          style={{ transform: `scale(${zoom}) rotate(${rot}deg)` }}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Master Document Body Renderer (Routes to right viewer)
 * ------------------------------------------------------------------ */

export function DocumentBody({
  src,
  name,
  kind,
  subjectName,
  className,
  allowDownload = true,
  hideEmbeddedNotes = false,
  onOpenLocalFile,
  onSaveCopyToPc,
  onSaveToLibrary,
  onExtractedPageText,
  onPageChange,
}: {
  src: string;
  name: string;
  kind?: DocKind;
  subjectName?: string;
  className?: string;
  allowDownload?: boolean;
  hideEmbeddedNotes?: boolean;
  onOpenLocalFile?: () => void;
  onSaveCopyToPc?: () => void;
  onSaveToLibrary?: () => void;
  onExtractedPageText?: (text: string, pageNumber: number) => void;
  onPageChange?: (page: number, totalPages: number) => void;
}) {
  const isGoogle = isGoogleDriveUrl(src);
  const nameKind = docKind(name);
  const srcKind = docKind(src);
  const resolved =
    kind && kind !== "other"
      ? kind
      : nameKind !== "other"
        ? nameKind
        : srcKind !== "other"
          ? srcKind
          : "other";

  if (isGoogle) {
    return (
      <SecureDocumentViewer
        src={src}
        name={name}
        docType={resolved}
        subjectName={subjectName}
        className={className}
        initialViewMode="embed"
        allowDownload={allowDownload}
        hideEmbeddedNotes={hideEmbeddedNotes}
        fallbackUrl={allowDownload ? src : undefined}
        onOpenLocalFile={onOpenLocalFile}
        onSaveCopyToPc={onSaveCopyToPc}
        onSaveToLibrary={onSaveToLibrary}
        onExtractedPageText={onExtractedPageText}
        onPageChange={onPageChange}
      />
    );
  }

  const isPdf =
    resolved === "pdf" || name.toLowerCase().endsWith(".pdf") || src.toLowerCase().includes(".pdf");

  if (isPdf)
    return (
      <Suspense fallback={<ViewerSpinner label="Loading Kamimo PDF…" name={name} />}>
        <LazyAtelierPdfViewer
          src={src}
          docId={src}
          name={name}
          className={cn("min-h-[520px]", className)}
          onOpenLocalFile={onOpenLocalFile}
          onSaveCopyToPc={onSaveCopyToPc}
          onExtractedPageText={onExtractedPageText}
          onPageChange={onPageChange}
        />
      </Suspense>
    );
  if (resolved === "docx")
    return (
      <DocxViewer
        src={src}
        name={name}
        fallbackEmbed={isPublicUrl(src) ? officeEmbedUrl(src) : undefined}
      />
    );
  if (resolved === "pptx") return <OfficeViewer src={src} name={name} kind="pptx" />;
  if (resolved === "xlsx") return <OfficeViewer src={src} name={name} kind="xlsx" />;
  if (resolved === "csv") return <CsvViewer src={src} name={name} />;
  if (resolved === "office") return <OfficeViewer src={src} name={name} kind="office" />;
  if (resolved === "text") return <TextViewer src={src} />;
  if (resolved === "image") return <ImageViewer src={src} name={name} />;

  return (
    <SecureDocumentViewer
      src={src}
      name={name}
      docType={resolved}
      subjectName={subjectName}
      className={className}
      allowDownload={allowDownload}
      hideEmbeddedNotes={hideEmbeddedNotes}
      fallbackUrl={allowDownload && isPublicUrl(src) ? src : undefined}
      onOpenLocalFile={onOpenLocalFile}
      onSaveCopyToPc={onSaveCopyToPc}
      onSaveToLibrary={onSaveToLibrary}
      onExtractedPageText={onExtractedPageText}
      onPageChange={onPageChange}
    />
  );
}

export { SecureDocumentViewer } from "@/components/SecureDocumentViewer";

/* ------------------------------------------------------------------ *
 * Fullscreen Shell
 * ------------------------------------------------------------------ */

export function FullscreenShell({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  return (
    <div ref={ref} className={cn(full && "fixed inset-0 z-50 overflow-auto bg-background p-6")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <BackButton label="Back to previous" className="mb-0" />
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void ref.current?.requestFullscreen();
          }}
        >
          {full ? (
            <>
              <Minimize2 className="mr-1.5 h-4 w-4" /> Exit full screen
            </>
          ) : (
            <>
              <Maximize2 className="mr-1.5 h-4 w-4" /> Full screen
            </>
          )}
          <span className="sr-only"> {label}</span>
        </Button>
      </div>
      {children}
    </div>
  );
}

export { AcademicDocumentSkeleton } from "@/components/AcademicDocumentSkeleton";
