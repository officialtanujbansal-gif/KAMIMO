import React, { useEffect, useRef, useState } from "react";
import type * as pdfjsLib from "pdfjs-dist";
import { ChevronLeft, ChevronRight, ListTree, Sparkles } from "lucide-react";
import type { PdfSectionItem, ReadingFilter } from "../types";

const FILTER_CSS: Record<ReadingFilter, string> = {
  original: "none",
  warm: "sepia(0.18) saturate(0.95) brightness(0.99)",
  invert: "invert(0.92) hue-rotate(180deg) contrast(0.95)",
  contrast: "contrast(1.22) grayscale(0.2)",
};

const FLIP_DURATION_MS = 620;

interface FlipState {
  direction: "forward" | "backward";
  fromLeft: number;
  fromRight: number | null;
  toLeft: number;
  toRight: number | null;
  key: number;
}

interface PassportBookSpreadProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  docId: string | null;
  docName: string;
  totalPages: number;
  pageNumber: number;
  pageSize: { width: number; height: number };
  zoom: number;
  readingFilter: ReadingFilter;
  bookmarkedPages: Set<number>;
  sectionForSpread?: { section: PdfSectionItem; index: number };
  showInlineDividers: boolean;
  onFlipToPage: (targetPage: number) => void;
  onAskGeminiAboutSection: (section: PdfSectionItem) => void;
  renderPage: (pageNum: number, side: "left" | "right") => React.ReactNode;
}

interface SnapshotLeafProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNum: number | null;
  width: number;
  height: number;
  side: "left" | "right";
  readingFilter: ReadingFilter;
  docName: string;
  cacheRef: React.MutableRefObject<Map<number, HTMLCanvasElement>>;
  liveCanvasesRef: React.MutableRefObject<Map<number, HTMLCanvasElement>>;
}

const PassportEndpaper: React.FC<{
  width: number;
  height: number;
  side: "left" | "right";
  docName: string;
}> = ({ width, height, side, docName }) => (
  <div
    className={`relative flex flex-col items-center justify-center overflow-hidden p-8 text-center ${
      side === "left" ? "rounded-l-[6px]" : "rounded-r-[6px]"
    }`}
    style={{
      width: `${width}px`,
      height: `${height}px`,
      backgroundColor: "var(--passport-endpaper)",
    }}
  >
    <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-ink)] px-6">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[var(--border-ink)] text-[var(--ink-muted)] opacity-60">
        <span className="font-mono text-[10px] font-bold tracking-widest uppercase">End</span>
      </div>
      <p className="max-w-[200px] truncate font-display text-xs font-semibold text-[var(--ink-muted)] opacity-80">
        {docName || "Kamimo Passport"}
      </p>
      <p className="mt-1 font-mono text-[10px] tracking-wide text-[var(--ink-muted)] opacity-55 uppercase">
        Inside Cover
      </p>
    </div>
  </div>
);

const SnapshotLeaf: React.FC<SnapshotLeafProps> = ({
  pdfDoc,
  pageNum,
  width,
  height,
  side,
  readingFilter,
  docName,
  cacheRef,
  liveCanvasesRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const dest = canvasRef.current;
    if (!dest || !pageNum) return;

    const drawFromSource = (src: HTMLCanvasElement) => {
      const ctx = dest.getContext("2d");
      if (!ctx) return;
      dest.width = src.width;
      dest.height = src.height;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, dest.width, dest.height);
      ctx.drawImage(src, 0, 0);
    };

    const cached = cacheRef.current.get(pageNum);
    if (cached) {
      drawFromSource(cached);
      return;
    }

    const live = liveCanvasesRef.current.get(pageNum);
    if (live && live.width > 0 && live.height > 0) {
      drawFromSource(live);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        if (pdfDoc.loadingTask?.destroyed) return;
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled || pdfDoc.loadingTask?.destroyed) return;
        const baseVp = page.getViewport({ scale: 1 });
        const scale = Math.min(1.6, Math.max(0.6, width / Math.max(1, baseVp.width)));
        const vp = page.getViewport({ scale });
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.floor(vp.width));
        off.height = Math.max(1, Math.floor(vp.height));
        const offCtx = off.getContext("2d");
        if (!offCtx) return;
        await page.render({ canvasContext: offCtx, viewport: vp, canvas: off }).promise;
        if (cancelled || pdfDoc.loadingTask?.destroyed) return;
        cacheRef.current.set(pageNum, off);
        drawFromSource(off);
      } catch {
        // non-fatal during transient flip
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, width, cacheRef, liveCanvasesRef]);

  if (!pageNum) {
    return <PassportEndpaper width={width} height={height} side={side} docName={docName} />;
  }

  return (
    <canvas
      ref={canvasRef}
      className={`block bg-white ${side === "left" ? "rounded-l-[6px]" : "rounded-r-[6px]"}`}
      style={{
        width: `${width}px`,
        height: `${height}px`,
        filter: FILTER_CSS[readingFilter],
      }}
    />
  );
};

export const PassportBookSpread: React.FC<PassportBookSpreadProps> = ({
  pdfDoc,
  docId,
  docName,
  totalPages,
  pageNumber,
  pageSize,
  zoom,
  readingFilter,
  bookmarkedPages,
  sectionForSpread,
  showInlineDividers,
  onFlipToPage,
  onAskGeminiAboutSection,
  renderPage,
}) => {
  const displayWidth = Math.floor(pageSize.width * zoom);
  const displayHeight = Math.floor(pageSize.height * zoom);

  const spreadIndex = Math.floor((Math.max(1, Math.min(totalPages, pageNumber)) - 1) / 2);
  const totalSpreads = Math.max(1, Math.ceil(totalPages / 2));
  const leftPage = spreadIndex * 2 + 1;
  const rightPage = leftPage + 1 <= totalPages ? leftPage + 1 : null;

  const canGoPrev = spreadIndex > 0;
  const canGoNext = spreadIndex < totalSpreads - 1;

  const prevSpreadRef = useRef<{
    index: number;
    left: number;
    right: number | null;
    docId: string | null;
  }>({
    index: spreadIndex,
    left: leftPage,
    right: rightPage,
    docId,
  });
  const flipKeyRef = useRef(0);
  const flipTimerRef = useRef<number | null>(null);
  const snapshotCacheRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const liveCanvasesRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const spreadWrapperRef = useRef<HTMLDivElement | null>(null);

  const [flip, setFlip] = useState<FlipState | null>(null);

  const latestSpreadRef = useRef({ index: spreadIndex, left: leftPage, right: rightPage });
  latestSpreadRef.current = { index: spreadIndex, left: leftPage, right: rightPage };

  // Clear bitmap cache when switching documents
  useEffect(() => {
    snapshotCacheRef.current.clear();
    liveCanvasesRef.current.clear();
    setFlip(null);
    const { index, left, right } = latestSpreadRef.current;
    prevSpreadRef.current = { index, left, right, docId };
  }, [docId]);

  // Helper to capture currently visible canvases right before flipping
  const captureLiveCanvases = () => {
    const root = spreadWrapperRef.current;
    if (!root) return;
    const nodes = root.querySelectorAll<HTMLElement>("[data-page-number]");
    nodes.forEach((node) => {
      const pNum = Number(node.getAttribute("data-page-number"));
      const canvas = node.querySelector("canvas");
      if (pNum && canvas && canvas.width > 0 && canvas.height > 0) {
        liveCanvasesRef.current.set(pNum, canvas);
        // Copy a fast scaled snapshot into cache so even after unmount it stays crisp
        const snap = document.createElement("canvas");
        const maxW = 1000;
        const ratio = canvas.width > maxW ? maxW / canvas.width : 1;
        snap.width = Math.max(1, Math.floor(canvas.width * ratio));
        snap.height = Math.max(1, Math.floor(canvas.height * ratio));
        const sCtx = snap.getContext("2d");
        if (sCtx) {
          sCtx.fillStyle = "#FFFFFF";
          sCtx.fillRect(0, 0, snap.width, snap.height);
          sCtx.drawImage(canvas, 0, 0, snap.width, snap.height);
          snapshotCacheRef.current.set(pNum, snap);
        }
      }
    });
  };

  // Warm the outgoing snapshot cache while resting so toolbar/keyboard/bookmark flips start immediately
  useEffect(() => {
    if (flip) return;
    const t = window.setTimeout(() => {
      captureLiveCanvases();
    }, 320);
    return () => window.clearTimeout(t);
  }, [flip, leftPage, rightPage, zoom, docId]);

  // Trigger 3D flip animation when spread changes on the same document
  useEffect(() => {
    const prev = prevSpreadRef.current;
    if (prev.docId !== docId) {
      prevSpreadRef.current = { index: spreadIndex, left: leftPage, right: rightPage, docId };
      return;
    }
    if (prev.index === spreadIndex) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!prefersReduced) {
      const direction: "forward" | "backward" = spreadIndex > prev.index ? "forward" : "backward";
      flipKeyRef.current += 1;
      setFlip({
        direction,
        fromLeft: prev.left,
        fromRight: prev.right,
        toLeft: leftPage,
        toRight: rightPage,
        key: flipKeyRef.current,
      });

      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
      flipTimerRef.current = window.setTimeout(() => {
        setFlip(null);
        flipTimerRef.current = null;
      }, FLIP_DURATION_MS + 25);
    }

    prevSpreadRef.current = { index: spreadIndex, left: leftPage, right: rightPage, docId };
  }, [spreadIndex, leftPage, rightPage, docId]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) {
        window.clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  // Quietly pre-render adjacent spread pages so flips are instantaneous and crisp
  useEffect(() => {
    if (pdfDoc.loadingTask?.destroyed) return;
    let cancelled = false;

    const candidatePages = [leftPage - 2, leftPage - 1, leftPage + 2, leftPage + 3].filter(
      (p) => p >= 1 && p <= totalPages && !snapshotCacheRef.current.has(p),
    );

    const timer = window.setTimeout(async () => {
      for (const p of candidatePages) {
        if (cancelled || pdfDoc.loadingTask?.destroyed) break;
        try {
          const page = await pdfDoc.getPage(p);
          if (cancelled || pdfDoc.loadingTask?.destroyed) break;
          const baseVp = page.getViewport({ scale: 1 });
          const targetW = Math.min(900, Math.max(420, displayWidth));
          const vp = page.getViewport({ scale: targetW / Math.max(1, baseVp.width) });
          const off = document.createElement("canvas");
          off.width = Math.max(1, Math.floor(vp.width));
          off.height = Math.max(1, Math.floor(vp.height));
          const ctx = off.getContext("2d");
          if (!ctx) continue;
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, off.width, off.height);
          await page.render({ canvasContext: ctx, viewport: vp, canvas: off }).promise;
          if (!cancelled && !pdfDoc.loadingTask?.destroyed) {
            snapshotCacheRef.current.set(p, off);
          }
        } catch {
          // ignore background pre-render failure
        }
      }
      // Keep cache lean
      if (snapshotCacheRef.current.size > 20) {
        const keys = Array.from(snapshotCacheRef.current.keys()).sort(
          (a, b) => Math.abs(b - leftPage) - Math.abs(a - leftPage),
        );
        for (const k of keys.slice(0, snapshotCacheRef.current.size - 16)) {
          snapshotCacheRef.current.delete(k);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [pdfDoc, leftPage, totalPages, displayWidth]);

  // Dynamic stacked paper-edge thicknesses (realistic passport feel)
  const leftStackLayers = Math.min(5, Math.max(1, spreadIndex));
  const rightStackLayers = Math.min(5, Math.max(1, totalSpreads - 1 - spreadIndex));
  const hasBookmarkedPageInSpread =
    bookmarkedPages.has(leftPage) || (rightPage !== null && bookmarkedPages.has(rightPage));

  const handleTurnPrev = () => {
    if (!canGoPrev) return;
    captureLiveCanvases();
    onFlipToPage(Math.max(1, (spreadIndex - 1) * 2 + 1));
  };

  const handleTurnNext = () => {
    if (!canGoNext) return;
    captureLiveCanvases();
    onFlipToPage(Math.min(totalPages, (spreadIndex + 1) * 2 + 1));
  };

  const SECTION_BADGE_CLASSES = ["btn-red", "btn-blue", "btn-yellow"];

  return (
    <div className="mx-auto my-auto flex flex-col items-center">
      {/* Slim Auto Section Banner above the Passport Spread when a section starts here */}
      {showInlineDividers && sectionForSpread && (
        <div
          style={{ width: `${displayWidth * 2 + 32}px` }}
          className="mb-3 box-border flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 overflow-hidden rounded-xl border border-[var(--border-ink)] bg-[var(--bg-surface)] px-3.5 py-2"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                SECTION_BADGE_CLASSES[sectionForSpread.index % SECTION_BADGE_CLASSES.length]
              }`}
            >
              <ListTree className="h-3 w-3 shrink-0" />
              Sec {String(sectionForSpread.index + 1).padStart(2, "0")}
            </span>
            <span
              title={sectionForSpread.section.title}
              className="min-w-0 flex-1 truncate font-display text-xs font-bold leading-snug text-[var(--ink)]"
            >
              {sectionForSpread.section.title}
            </span>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-[var(--primary-blue)] tabular-nums">
              Page {sectionForSpread.section.page}
            </span>
            <button
              type="button"
              onClick={() => onAskGeminiAboutSection(sectionForSpread.section)}
              className="sketch-btn-sm btn-yellow inline-flex shrink-0 items-center gap-1 whitespace-nowrap px-2 py-0.5 text-[11px] font-semibold"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              Ask Gemini
            </button>
          </div>
        </div>
      )}

      {/* Main Passport Book Stage + Side Page-Turn Controls */}
      <div className="passport-book-stage relative flex items-center gap-3">
        {/* Previous Spread Turn Button (outside cover so pages stay 100% drawable) */}
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={handleTurnPrev}
          aria-label="Flip to previous spread"
          title="Flip back (Left Arrow)"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-ink)] bg-[var(--bg-surface)] text-[var(--primary-blue)] hover:bg-[var(--bg-surface-alt)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        {/* Wrapped Passport Cover */}
        <div className="passport-book-cover relative p-[10px]">
          <div className="passport-book-stitch-frame relative p-[6px]">
            {/* Stacked Paper Edges Deck (Left & Right) */}
            <div className="relative flex items-stretch">
              {/* Left stacked page edge layers */}
              {canGoPrev && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex shrink-0 items-stretch"
                  style={{ width: `${leftStackLayers * 2}px` }}
                >
                  {Array.from({ length: leftStackLayers }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        width: "2px",
                        marginTop: `${(leftStackLayers - i) * 1.5}px`,
                        marginBottom: `${(leftStackLayers - i) * 1.5}px`,
                        backgroundColor: "var(--passport-edge)",
                        borderLeft: "1px solid var(--passport-edge-line)",
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Facing Pages Spread + 3D Flip Overlay */}
              <div
                ref={spreadWrapperRef}
                className="passport-spread-surface relative flex bg-white"
                style={{
                  width: `${displayWidth * 2}px`,
                  height: `${displayHeight}px`,
                  borderRadius: "6px",
                  boxShadow: "0 2px 6px rgba(0,0,0,0.16)",
                }}
              >
                {/* Left Page Slot */}
                <div
                  className="relative overflow-hidden rounded-l-[6px]"
                  style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
                >
                  {flip && flip.direction === "forward" ? (
                    <SnapshotLeaf
                      pdfDoc={pdfDoc}
                      pageNum={flip.fromLeft}
                      width={displayWidth}
                      height={displayHeight}
                      side="left"
                      readingFilter={readingFilter}
                      docName={docName}
                      cacheRef={snapshotCacheRef}
                      liveCanvasesRef={liveCanvasesRef}
                    />
                  ) : (
                    renderPage(leftPage, "left")
                  )}

                  {/* Subtle inner spine gutter crease shadow (left page) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10"
                    style={{
                      background:
                        "linear-gradient(270deg, rgba(16,22,32,0.22) 0%, rgba(16,22,32,0.08) 28%, rgba(16,22,32,0) 100%)",
                    }}
                  />
                </div>

                {/* Right Page Slot */}
                <div
                  className="relative overflow-hidden rounded-r-[6px]"
                  style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
                >
                  {flip && flip.direction === "backward" ? (
                    <SnapshotLeaf
                      pdfDoc={pdfDoc}
                      pageNum={flip.fromRight}
                      width={displayWidth}
                      height={displayHeight}
                      side="right"
                      readingFilter={readingFilter}
                      docName={docName}
                      cacheRef={snapshotCacheRef}
                      liveCanvasesRef={liveCanvasesRef}
                    />
                  ) : rightPage ? (
                    renderPage(rightPage, "right")
                  ) : (
                    <PassportEndpaper
                      width={displayWidth}
                      height={displayHeight}
                      side="right"
                      docName={docName}
                    />
                  )}

                  {/* Subtle inner spine gutter crease shadow (right page) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10"
                    style={{
                      background:
                        "linear-gradient(90deg, rgba(16,22,32,0.22) 0%, rgba(16,22,32,0.08) 28%, rgba(16,22,32,0) 100%)",
                    }}
                  />
                </div>

                {/* Center Stitched Passport Binding Seam */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 z-20 flex w-[3px] -translate-x-1/2 flex-col items-center justify-evenly py-6"
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(15,20,28,0.18), rgba(255,255,255,0.12), rgba(15,20,28,0.24))",
                  }}
                >
                  {[0, 1, 2, 3, 4].map((stitchIdx) => (
                    <span
                      key={stitchIdx}
                      className="block h-5 w-[1.5px] rounded-full opacity-60"
                      style={{ backgroundColor: "var(--passport-stitch)" }}
                    />
                  ))}
                </div>

                {/* Cast shadow sweeping across the resting opposite page during flip */}
                {flip && (
                  <div
                    key={`cast-${flip.key}`}
                    aria-hidden="true"
                    className={`passport-flip-cast-shadow ${
                      flip.direction === "forward"
                        ? "passport-flip-cast-forward"
                        : "passport-flip-cast-backward"
                    }`}
                  />
                )}

                {/* 3D Turning Passport Leaf */}
                {flip && (
                  <div
                    key={`leaf-${flip.key}`}
                    aria-hidden="true"
                    className={`passport-flip-leaf ${
                      flip.direction === "forward"
                        ? "passport-flip-leaf-forward"
                        : "passport-flip-leaf-backward"
                    }`}
                  >
                    {/* Front face of the turning leaf */}
                    <div
                      className={`passport-flip-face ${
                        flip.direction === "forward" ? "rounded-r-[6px]" : "rounded-l-[6px]"
                      }`}
                    >
                      <SnapshotLeaf
                        pdfDoc={pdfDoc}
                        pageNum={flip.direction === "forward" ? flip.fromRight : flip.fromLeft}
                        width={displayWidth}
                        height={displayHeight}
                        side={flip.direction === "forward" ? "right" : "left"}
                        readingFilter={readingFilter}
                        docName={docName}
                        cacheRef={snapshotCacheRef}
                        liveCanvasesRef={liveCanvasesRef}
                      />
                      <div
                        className={
                          flip.direction === "forward"
                            ? "passport-flip-shade-forward"
                            : "passport-flip-shade-backward"
                        }
                      />
                    </div>

                    {/* Back face of the turning leaf */}
                    <div
                      className={`passport-flip-face passport-flip-face-back ${
                        flip.direction === "forward" ? "rounded-l-[6px]" : "rounded-r-[6px]"
                      }`}
                    >
                      <SnapshotLeaf
                        pdfDoc={pdfDoc}
                        pageNum={flip.direction === "forward" ? flip.toLeft : flip.toRight}
                        width={displayWidth}
                        height={displayHeight}
                        side={flip.direction === "forward" ? "left" : "right"}
                        readingFilter={readingFilter}
                        docName={docName}
                        cacheRef={snapshotCacheRef}
                        liveCanvasesRef={liveCanvasesRef}
                      />
                      <div
                        className={
                          flip.direction === "forward"
                            ? "passport-flip-shade-backward"
                            : "passport-flip-shade-forward"
                        }
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Right stacked page edge layers */}
              {canGoNext && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none flex shrink-0 items-stretch"
                  style={{ width: `${rightStackLayers * 2}px` }}
                >
                  {Array.from({ length: rightStackLayers }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        width: "2px",
                        marginTop: `${(i + 1) * 1.5}px`,
                        marginBottom: `${(i + 1) * 1.5}px`,
                        backgroundColor: "var(--passport-edge)",
                        borderRight: "1px solid var(--passport-edge-line)",
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Woven Red Bookmark Ribbon peeking out of the spine when current spread is bookmarked */}
          {hasBookmarkedPageInSpread && (
            <svg
              aria-hidden="true"
              width="14"
              height="24"
              viewBox="0 0 14 24"
              fill="none"
              className="pointer-events-none absolute -bottom-[18px] left-1/2 z-30 -translate-x-1/2"
            >
              <path d="M0 0 H14 V24 L7 18 L0 24 Z" fill="var(--primary-red)" />
            </svg>
          )}
        </div>

        {/* Next Spread Turn Button (outside cover so pages stay 100% drawable) */}
        <button
          type="button"
          disabled={!canGoNext}
          onClick={handleTurnNext}
          aria-label="Flip to next spread"
          title="Flip forward (Right Arrow)"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-ink)] bg-[var(--bg-surface)] text-[var(--primary-blue)] hover:bg-[var(--bg-surface-alt)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Subtle Passport Spread Caption */}
      <div className="mt-5 flex items-center gap-2 font-mono text-[11px] font-semibold text-[var(--primary-blue)] tabular-nums">
        <span>
          {rightPage ? `Pages ${leftPage}–${rightPage}` : `Page ${leftPage}`} of {totalPages}
        </span>
        {totalSpreads > 1 && (
          <>
            <span aria-hidden="true" className="text-[var(--ink-muted)]">
              ·
            </span>
            <span className="text-[var(--ink-muted)]">
              Spread {spreadIndex + 1} / {totalSpreads}
            </span>
          </>
        )}
      </div>
    </div>
  );
};
