import { cn } from "@/lib/utils";
import { BookOpen, FileText, Layers } from "lucide-react";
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
  subjectName,
  theme = "parchment",
  showThumbnails = false,
  pageCount = 2,
  className,
  statusMessage = "Preparing PDF folio…",
}: AcademicDocumentSkeletonProps) {
  const atmosphereStyles = {
    parchment: {
      canvas: "bg-[#EFECE6] text-[#141416] dark:bg-[#0D0D0F] dark:text-[#F3F2EE]",
      sheet: "bg-[#FFFFFF] dark:bg-[#1A1A1D] border-[#E2DFD7] dark:border-[#2D2D32]",
      boneLine: "bg-[#141416]/12 dark:bg-[#F3F2EE]/12",
      boneLineSubtle: "bg-[#141416]/6 dark:bg-[#F3F2EE]/6",
      giltAccent: "bg-[#2563EB]/20 dark:bg-[#3B82F6]/25",
      thumbBg: "bg-[#F9F8F6] dark:bg-[#1A1A1D] border-[#E2DFD7] dark:border-[#2D2D32]",
    },
    daylight: {
      canvas: "bg-[#F9F8F6] text-[#141416] dark:bg-[#121214] dark:text-[#F3F2EE]",
      sheet: "bg-[#FFFFFF] dark:bg-[#1A1A1D] border-[#E2DFD7] dark:border-[#2D2D32]",
      boneLine: "bg-[#141416]/12 dark:bg-[#F3F2EE]/12",
      boneLineSubtle: "bg-[#141416]/6 dark:bg-[#F3F2EE]/6",
      giltAccent: "bg-[#2563EB]/20 dark:bg-[#3B82F6]/25",
      thumbBg: "bg-[#FFFFFF] dark:bg-[#1A1A1D] border-[#E2DFD7] dark:border-[#2D2D32]",
    },
    nocturnal: {
      canvas: "bg-[#0D0D0F] text-[#F3F2EE]",
      sheet: "bg-[#1A1A1D] border-[#2D2D32]",
      boneLine: "bg-[#F3F2EE]/12",
      boneLineSubtle: "bg-[#F3F2EE]/6",
      giltAccent: "bg-[#3B82F6]/25",
      thumbBg: "bg-[#121214] border-[#2D2D32]",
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
      {showThumbnails && (
        <aside className="w-36 sm:w-44 shrink-0 border-r border-border bg-card/60 p-2.5 overflow-hidden flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="h-3 w-16 rounded-xs bg-muted-foreground/15" />
            <Layers className="h-3 w-3 text-muted-foreground/40" />
          </div>
          <div className="space-y-3 pt-1">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn(
                  "w-full rounded-md p-1.5 border flex flex-col items-center gap-1.5",
                  atmosphereStyles.thumbBg,
                )}
              >
                <div className="w-full aspect-[1/1.414] rounded-xs bg-background/60 p-2 flex flex-col justify-between">
                  <div className="h-1.5 w-1/2 rounded-xs bg-muted-foreground/20" />
                  <div className="space-y-1 my-auto">
                    <div className="h-1 w-full rounded-xs bg-muted-foreground/15" />
                    <div className="h-1 w-4/5 rounded-xs bg-muted-foreground/15" />
                    <div className="h-1 w-3/4 rounded-xs bg-muted-foreground/15" />
                  </div>
                  <div className="h-1 w-1/3 rounded-xs bg-muted-foreground/20 self-end" />
                </div>
                <div className="h-2 w-4 rounded-xs bg-muted-foreground/20" />
              </div>
            ))}
          </div>
        </aside>
      )}

      <div className="relative flex-1 h-full w-full overflow-y-auto p-4 sm:p-8 flex flex-col items-center">
        <div className="sticky top-2 z-20 mb-6 flex items-center gap-2.5 rounded-md border border-border bg-card px-3.5 py-1.5 text-xs">
          <BookOpen className="h-3.5 w-3.5 text-primary" />
          <span className="font-serif font-medium text-foreground">{statusMessage}</span>
          <span className="text-muted-foreground">·</span>
          <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Atelier Canvas
          </span>
        </div>

        <div className="flex flex-col items-center gap-6 w-full max-w-3xl">
          {Array.from({ length: pageCount }, (_, pageIdx) => {
            const isFirst = pageIdx === 0;
            return (
              <div
                key={pageIdx}
                className={cn(
                  "relative w-full max-w-2xl rounded-xs border p-6 sm:p-10",
                  "aspect-[1/1.38] min-h-[540px] sm:min-h-[680px] flex flex-col justify-between overflow-hidden",
                  atmosphereStyles.sheet,
                )}
              >
                <div className="space-y-3 shrink-0">
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
                    <span className="truncate max-w-[200px]">
                      {subjectName || "Atelier PDF Studio"}
                    </span>
                    <span>Folio {pageIdx + 1}</span>
                  </div>
                  <div className={cn("h-px w-full", atmosphereStyles.boneLine)} />
                </div>

                <div className="flex-1 my-6 space-y-6">
                  {isFirst ? (
                    <>
                      <div className="space-y-2.5 pt-2">
                        {title ? (
                          <h2 className="font-serif text-lg sm:text-xl font-semibold text-foreground/85 leading-snug">
                            {title}
                          </h2>
                        ) : (
                          <>
                            <div
                              className={cn("h-6 w-11/12 rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn(
                                "h-5 w-3/4 rounded-xs",
                                atmosphereStyles.boneLineSubtle,
                              )}
                            />
                          </>
                        )}
                      </div>

                      <div className="rounded-md border border-border p-4 sm:p-5 space-y-2.5">
                        <span className="font-serif italic text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Abstract
                        </span>
                        <div className="space-y-1.5 pt-1">
                          <div className={cn("h-2 w-full rounded-xs", atmosphereStyles.boneLine)} />
                          <div
                            className={cn("h-2 w-[94%] rounded-xs", atmosphereStyles.boneLine)}
                          />
                          <div
                            className={cn("h-2 w-[86%] rounded-xs", atmosphereStyles.boneLine)}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-2">
                        {[0, 1].map((col) => (
                          <div key={col} className="space-y-2">
                            <div
                              className={cn(
                                "h-3 w-2/5 rounded-xs mb-1.5",
                                atmosphereStyles.giltAccent,
                              )}
                            />
                            <div
                              className={cn("h-2 w-full rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn("h-2 w-[96%] rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn("h-2 w-[90%] rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn(
                                "h-2 w-[84%] rounded-xs",
                                atmosphereStyles.boneLineSubtle,
                              )}
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="rounded-md border border-border p-6 flex flex-col items-center justify-center gap-3">
                        <div className="h-14 w-28 rounded-xs bg-muted/40 flex items-center justify-center">
                          <FileText className="h-6 w-6 text-muted-foreground/40" />
                        </div>
                        <span className="text-[10px] font-serif italic text-muted-foreground">
                          Folio {pageIdx + 1} — Rendering page stream
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 pt-2">
                        {[0, 1].map((col) => (
                          <div key={col} className="space-y-2">
                            <div
                              className={cn("h-2 w-full rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn("h-2 w-[92%] rounded-xs", atmosphereStyles.boneLine)}
                            />
                            <div
                              className={cn(
                                "h-2 w-[85%] rounded-xs",
                                atmosphereStyles.boneLineSubtle,
                              )}
                            />
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-2 shrink-0 pt-4">
                  <div className={cn("h-px w-24", atmosphereStyles.boneLine)} />
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                    <span>PC Vault</span>
                    <span>Page {pageIdx + 1}</span>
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
