import React from "react";
import { cn } from "@/lib/utils";
import { BookOpen, Sparkles, ShieldCheck, FileText, Layers } from "lucide-react";
import type { ReadingTheme } from "@/components/SecureDocumentViewer";

export interface AcademicDocumentSkeletonProps {
  title?: string;
  author?: string;
  subjectName?: string;
  theme?: ReadingTheme;
  showThumbnails?: boolean;
  pageCount?: number;
  className?: string;
  statusMessage?: string;
}

export function AcademicDocumentSkeleton({
  title,
  author,
  subjectName,
  theme = "parchment",
  showThumbnails = false,
  pageCount = 2,
  className,
  statusMessage = "Initializing scholarly manuscript…",
}: AcademicDocumentSkeletonProps) {
  const isDark = theme === "nocturnal";
  const isParchment = theme === "parchment";

  // Atmosphere styling maps
  const atmosphereStyles = {
    parchment: {
      canvas: "bg-[#fcfaf7] dark:bg-[#1a1714] text-amber-950/80 dark:text-amber-100/80",
      sheet:
        "bg-[#fffdfa] dark:bg-[#231f1a] border-amber-900/15 dark:border-amber-500/15 shadow-[0_8px_30px_rgb(180,140,90,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.4)]",
      boneLine: "bg-amber-900/10 dark:bg-amber-100/10",
      boneLineSubtle: "bg-amber-900/6 dark:bg-amber-100/6",
      giltAccent: "bg-amber-700/20 dark:bg-amber-400/20",
      thumbBg: "bg-amber-900/5 dark:bg-amber-100/5 border-amber-900/10 dark:border-amber-500/10",
      headerGlow: "text-amber-800 dark:text-amber-300",
      watermark: "text-amber-900/5 dark:text-amber-100/5",
    },
    daylight: {
      canvas: "bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100",
      sheet:
        "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-[0_8px_30px_rgb(0,0,0,0.06)]",
      boneLine: "bg-slate-200 dark:bg-slate-800",
      boneLineSubtle: "bg-slate-100 dark:bg-slate-800/60",
      giltAccent: "bg-slate-300 dark:bg-slate-700",
      thumbBg: "bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700",
      headerGlow: "text-slate-700 dark:text-slate-300",
      watermark: "text-slate-900/5 dark:text-slate-100/5",
    },
    nocturnal: {
      canvas: "bg-[#121113] text-stone-200",
      sheet: "bg-[#1c1a1f] border-stone-800 shadow-[0_8px_32px_rgb(0,0,0,0.6)]",
      boneLine: "bg-stone-800",
      boneLineSubtle: "bg-stone-800/60",
      giltAccent: "bg-amber-500/20",
      thumbBg: "bg-stone-900 border-stone-800",
      headerGlow: "text-amber-300/80",
      watermark: "text-stone-100/5",
    },
  }[theme];

  return (
    <div
      className={cn(
        "relative flex flex-1 w-full h-full overflow-hidden transition-colors select-none",
        atmosphereStyles.canvas,
        className,
      )}
      aria-label="Loading document"
      aria-busy="true"
      role="status"
    >
      {/* ------------------------------------------------------------------ */}
      {/* 1. Optional Sidebar Thumbnails Skeleton                           */}
      {/* ------------------------------------------------------------------ */}
      {showThumbnails && (
        <aside className="w-36 sm:w-44 shrink-0 border-r border-border/60 bg-muted/20 p-2.5 overflow-hidden flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="h-3 w-16 rounded-sm bg-muted-foreground/15 animate-pulse" />
            <Layers className="h-3 w-3 text-muted-foreground/40" />
          </div>
          <div className="space-y-3 pt-1">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn(
                  "w-full rounded-md p-1.5 border flex flex-col items-center gap-1.5 animate-pulse",
                  atmosphereStyles.thumbBg,
                )}
              >
                <div className="w-full aspect-[1/1.414] rounded-xs bg-muted/40 p-2 flex flex-col justify-between">
                  <div className="h-1.5 w-1/2 rounded-full bg-muted-foreground/20" />
                  <div className="space-y-1 my-auto">
                    <div className="h-1 w-full rounded-full bg-muted-foreground/15" />
                    <div className="h-1 w-4/5 rounded-full bg-muted-foreground/15" />
                    <div className="h-1 w-3/4 rounded-full bg-muted-foreground/15" />
                  </div>
                  <div className="h-1 w-1/3 rounded-full bg-muted-foreground/20 self-end" />
                </div>
                <div className="h-2 w-4 rounded-xs bg-muted-foreground/20" />
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 2. Main Scholarly Reading Canvas & Manuscript Pages               */}
      {/* ------------------------------------------------------------------ */}
      <div className="relative flex-1 h-full w-full overflow-y-auto p-4 sm:p-8 flex flex-col items-center">
        {/* Floating Academic Shimmer Status Pill */}
        <div className="sticky top-2 z-20 mb-6 flex items-center gap-2.5 rounded-full border border-border/80 bg-background/90 px-3.5 py-1.5 text-xs shadow-scholar backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="relative flex items-center justify-center">
            <BookOpen className="h-3.5 w-3.5 text-primary animate-pulse" />
            <Sparkles className="absolute -top-1 -right-1 h-2 w-2 text-gilt animate-ping" />
          </div>
          <span className="font-serif font-medium text-foreground tracking-tight">
            {statusMessage}
          </span>
          <div className="h-3 w-px bg-border/80" />
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-sans text-muted-foreground">
            <ShieldCheck className="h-3 w-3 text-emerald-600" />
            Zero-API Native Pipeline
          </span>
        </div>

        {/* Stacked Academic Manuscript Folio Pages */}
        <div className="flex flex-col items-center gap-8 w-full max-w-3xl">
          {Array.from({ length: pageCount }, (_, pageIdx) => {
            const isFirst = pageIdx === 0;
            return (
              <div
                key={pageIdx}
                className={cn(
                  "relative w-full max-w-2xl rounded-sm border p-6 sm:p-10 transition-all duration-300",
                  "aspect-[1/1.38] min-h-[580px] sm:min-h-[720px] flex flex-col justify-between overflow-hidden",
                  atmosphereStyles.sheet,
                )}
              >
                {/* Background Watermark Seal */}
                <div
                  className={cn(
                    "pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-[120px] sm:text-[180px] font-bold select-none tracking-widest",
                    atmosphereStyles.watermark,
                  )}
                  aria-hidden
                >
                  <BookOpen className="w-1/2 h-1/2 opacity-10 stroke-[0.75]" />
                </div>

                {/* Shimmer overlay effect */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-primary/[0.03] to-transparent -translate-x-full animate-[shimmer_2.4s_infinite]" />

                {/* Top Folio & Header Rule */}
                <div className="relative z-10 space-y-3 shrink-0">
                  <div className="flex items-center justify-between text-[10px] font-serif uppercase tracking-widest text-muted-foreground/60">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-12 rounded-full bg-muted-foreground/20 animate-pulse" />
                      <span>•</span>
                      <span className="truncate max-w-[160px] font-medium">
                        {subjectName || "Scholarly Archive"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span>Folio</span>
                      <span className="font-mono">{pageIdx + 1}</span>
                    </div>
                  </div>

                  {/* Header Divider Rule */}
                  <div className="flex items-center gap-2">
                    <div className={cn("h-px flex-1", atmosphereStyles.boneLine)} />
                    <div className={cn("h-1 w-1 rounded-full", atmosphereStyles.giltAccent)} />
                    <div className={cn("h-px flex-1", atmosphereStyles.boneLine)} />
                  </div>
                </div>

                {/* Page Content Skeleton */}
                <div className="relative z-10 flex-1 my-6 space-y-6">
                  {/* First Page gets full Title, Author Byline & Abstract */}
                  {isFirst ? (
                    <>
                      {/* Document Title Skeleton */}
                      <div className="space-y-2.5 pt-2">
                        {title ? (
                          <h2 className="font-serif text-lg sm:text-xl font-semibold text-foreground/80 leading-snug">
                            {title}
                          </h2>
                        ) : (
                          <>
                            <div
                              className={cn(
                                "h-6 w-11/12 rounded-md animate-pulse",
                                atmosphereStyles.boneLine,
                              )}
                            />
                            <div
                              className={cn(
                                "h-5 w-3/4 rounded-md animate-pulse",
                                atmosphereStyles.boneLineSubtle,
                              )}
                            />
                          </>
                        )}

                        {/* Author / Metadata Badges */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <div
                            className={cn(
                              "h-3.5 w-24 rounded-full animate-pulse",
                              atmosphereStyles.giltAccent,
                            )}
                          />
                          <div
                            className={cn(
                              "h-3.5 w-32 rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                        </div>
                      </div>

                      {/* Abstract Box with Academic Border */}
                      <div
                        className={cn(
                          "rounded-lg border p-4 sm:p-5 space-y-2.5 bg-background/50 backdrop-blur-xs",
                          isParchment
                            ? "border-amber-900/15 dark:border-amber-500/15"
                            : "border-border/60",
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-serif italic text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Abstract
                          </span>
                          <div className={cn("h-px flex-1", atmosphereStyles.boneLineSubtle)} />
                        </div>
                        <div className="space-y-1.5 pt-1">
                          <div
                            className={cn(
                              "h-2 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[95%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[88%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                        </div>
                      </div>

                      {/* Double-Column Journal Paragraphs */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-2">
                        {/* Column 1 */}
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-3 w-1/3 rounded-full animate-pulse mb-1.5",
                              atmosphereStyles.giltAccent,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[98%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[92%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[86%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[94%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                        </div>

                        {/* Column 2 */}
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-3 w-2/5 rounded-full animate-pulse mb-1.5",
                              atmosphereStyles.giltAccent,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[96%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[90%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[84%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[90%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    /* Subsequent Pages: Continuing Columns & Scholarly Plate / Diagram */
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-2.5 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[96%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[92%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[85%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                        </div>
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-2.5 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[94%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[88%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2.5 w-[90%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                        </div>
                      </div>

                      {/* Scholarly Plate / Diagram Placeholder */}
                      <div
                        className={cn(
                          "rounded-lg border p-6 flex flex-col items-center justify-center gap-3",
                          atmosphereStyles.thumbBg,
                        )}
                      >
                        <div className="h-16 w-32 rounded-md bg-muted-foreground/10 flex items-center justify-center">
                          <FileText className="h-6 w-6 text-muted-foreground/30" />
                        </div>
                        <div
                          className={cn(
                            "h-2 w-48 rounded-full animate-pulse",
                            atmosphereStyles.boneLine,
                          )}
                        />
                        <span className="text-[10px] font-serif italic text-muted-foreground/60">
                          Figure 1.1 — Manuscript Vector Graph
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-2">
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-2 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[92%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[85%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                        </div>
                        <div className="space-y-2">
                          <div
                            className={cn(
                              "h-2 w-full rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[90%] rounded-full animate-pulse",
                              atmosphereStyles.boneLine,
                            )}
                          />
                          <div
                            className={cn(
                              "h-2 w-[80%] rounded-full animate-pulse",
                              atmosphereStyles.boneLineSubtle,
                            )}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Footnote & Folio Footer */}
                <div className="relative z-10 space-y-2 shrink-0 pt-4">
                  <div className={cn("h-px w-24", atmosphereStyles.boneLine)} />
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground/60 font-serif">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[9px]">1</span>
                      <div
                        className={cn(
                          "h-2 w-32 rounded-full animate-pulse",
                          atmosphereStyles.boneLineSubtle,
                        )}
                      />
                    </div>
                    <div className="font-mono text-[10px] tracking-wider">Page {pageIdx + 1}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
