import { useState, useEffect, useRef, useCallback } from "react";
import { Calendar, Target, Pencil, RotateCcw, GripHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { scheduleQuietDriveAutoSync } from "@/lib/driveSync";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export interface ExamTargetData {
  examName: string;
  examDate: string;
  subjectTrack?: string;
}

interface CardLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ResizeDirection = "e" | "w" | "s" | "se" | "sw";

const STORAGE_KEY = "atheneum_student_exam_target";
const LAYOUT_STORAGE_PREFIX = "atheneum_student_exam_card_layout_";

const DEFAULT_TARGET: ExamTargetData = {
  examName: "Final Semester Examination",
  examDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  subjectTrack: "All Courses of Study",
};

const POSTER_DEFAULTS = {
  width: 152,
  height: 158,
  minWidth: 112,
  minHeight: 118,
  maxWidth: 440,
  maxHeight: 440,
};

const MOBILE_POSTER_DEFAULTS = {
  width: 128,
  height: 142,
  minWidth: 108,
  minHeight: 116,
  maxWidth: 340,
  maxHeight: 360,
};

const CARD_DEFAULTS = {
  width: 300,
  height: 118,
  minWidth: 210,
  minHeight: 96,
  maxWidth: 620,
  maxHeight: 340,
};

function clampNumber(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, val));
}

function getDefaultLayout(variant: "default" | "poster", layoutKey: string): CardLayout {
  if (variant === "poster") {
    const isMobileKey = layoutKey.includes("mobile");
    const base = isMobileKey ? MOBILE_POSTER_DEFAULTS : POSTER_DEFAULTS;
    return { x: 0, y: 0, width: base.width, height: base.height };
  }
  return { x: 0, y: 0, width: CARD_DEFAULTS.width, height: CARD_DEFAULTS.height };
}

function loadSavedLayout(variant: "default" | "poster", layoutKey: string): CardLayout {
  const fallback = getDefaultLayout(variant, layoutKey);
  try {
    const raw = localStorage.getItem(`${LAYOUT_STORAGE_PREFIX}${layoutKey}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CardLayout>;
    const limits =
      variant === "poster"
        ? layoutKey.includes("mobile")
          ? MOBILE_POSTER_DEFAULTS
          : POSTER_DEFAULTS
        : CARD_DEFAULTS;
    const x = typeof parsed.x === "number" && Number.isFinite(parsed.x) ? parsed.x : fallback.x;
    const y = typeof parsed.y === "number" && Number.isFinite(parsed.y) ? parsed.y : fallback.y;
    const width =
      typeof parsed.width === "number" && Number.isFinite(parsed.width)
        ? clampNumber(parsed.width, limits.minWidth, limits.maxWidth)
        : fallback.width;
    const height =
      typeof parsed.height === "number" && Number.isFinite(parsed.height)
        ? clampNumber(parsed.height, limits.minHeight, limits.maxHeight)
        : fallback.height;
    return { x, y, width, height };
  } catch {
    return fallback;
  }
}

export function ExamCountdownCard({
  variant = "default",
  layoutKey = variant,
}: {
  variant?: "default" | "poster";
  layoutKey?: string;
}) {
  const [data, setData] = useState<ExamTargetData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {
      // ignore
    }
    return DEFAULT_TARGET;
  });

  const [layout, setLayout] = useState<CardLayout>(() => loadSavedLayout(variant, layoutKey));
  const [interactionMode, setInteractionMode] = useState<"idle" | "drag" | "resize">("idle");

  const cardRef = useRef<HTMLDivElement | null>(null);
  const layoutRef = useRef<CardLayout>(layout);
  layoutRef.current = layout;

  const suppressClickRef = useRef(false);

  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [formExamName, setFormExamName] = useState(data.examName);
  const [formExamDate, setFormExamDate] = useState(data.examDate);
  const [formSubjectTrack, setFormSubjectTrack] = useState(data.subjectTrack || "");
  const [fieldErrors, setFieldErrors] = useState<{ examName?: string; examDate?: string }>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const [daysLeft, setDaysLeft] = useState<number>(0);
  const [isPassed, setIsPassed] = useState<boolean>(false);

  const defaultLayout = getDefaultLayout(variant, layoutKey);
  const limits =
    variant === "poster"
      ? layoutKey.includes("mobile")
        ? MOBILE_POSTER_DEFAULTS
        : POSTER_DEFAULTS
      : CARD_DEFAULTS;

  const isCustomized =
    Math.abs(layout.x - defaultLayout.x) > 1 ||
    Math.abs(layout.y - defaultLayout.y) > 1 ||
    Math.abs(layout.width - defaultLayout.width) > 1 ||
    Math.abs(layout.height - defaultLayout.height) > 1;

  const persistLayout = useCallback(
    (next: CardLayout) => {
      try {
        localStorage.setItem(`${LAYOUT_STORAGE_PREFIX}${layoutKey}`, JSON.stringify(next));
        scheduleQuietDriveAutoSync();
      } catch {
        // ignore storage quota errors
      }
    },
    [layoutKey],
  );

  const getBoundsInfo = useCallback(() => {
    const el = cardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    const boundsEl = el.closest('[data-exam-stage-bounds="true"]') as HTMLElement | null;
    const boundsRect = boundsEl
      ? boundsEl.getBoundingClientRect()
      : new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const cur = layoutRef.current;
    return {
      boundsRect,
      anchorLeft: rect.left - cur.x,
      anchorTop: rect.top - cur.y,
    };
  }, []);

  // Re-clamp layout whenever viewport resizes so the card never drifts off-stage
  useEffect(() => {
    const clampToStage = () => {
      const info = getBoundsInfo();
      if (!info) return;
      const pad = 8;
      const cur = layoutRef.current;
      const maxAvailW = Math.max(limits.minWidth, info.boundsRect.width - pad * 2);
      const maxAvailH = Math.max(limits.minHeight, info.boundsRect.height - pad * 2);
      const nextW = clampNumber(cur.width, limits.minWidth, Math.min(limits.maxWidth, maxAvailW));
      const nextH = clampNumber(
        cur.height,
        limits.minHeight,
        Math.min(limits.maxHeight, maxAvailH),
      );
      const minX = info.boundsRect.left + pad - info.anchorLeft;
      const maxX = info.boundsRect.right - pad - nextW - info.anchorLeft;
      const minY = info.boundsRect.top + pad - info.anchorTop;
      const maxY = info.boundsRect.bottom - pad - nextH - info.anchorTop;
      const nextX = clampNumber(cur.x, minX, maxX);
      const nextY = clampNumber(cur.y, minY, maxY);

      if (nextX !== cur.x || nextY !== cur.y || nextW !== cur.width || nextH !== cur.height) {
        const clamped = { x: nextX, y: nextY, width: nextW, height: nextH };
        setLayout(clamped);
        persistLayout(clamped);
      }
    };

    const raf = window.requestAnimationFrame(clampToStage);
    window.addEventListener("resize", clampToStage);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", clampToStage);
    };
  }, [
    getBoundsInfo,
    limits.maxHeight,
    limits.maxWidth,
    limits.minHeight,
    limits.minWidth,
    persistLayout,
  ]);

  useEffect(() => {
    const calculateCountdown = () => {
      const targetTime = new Date(data.examDate).setHours(0, 0, 0, 0);
      const now = new Date().setHours(0, 0, 0, 0);
      const difference = targetTime - now;

      if (isNaN(targetTime) || difference < 0) {
        setDaysLeft(0);
        setIsPassed(true);
        return;
      }

      const days = Math.ceil(difference / (1000 * 60 * 60 * 24));
      setDaysLeft(days);
      setIsPassed(false);
    };

    calculateCountdown();
    const interval = setInterval(calculateCountdown, 1000 * 60);
    return () => clearInterval(interval);
  }, [data.examDate]);

  const isEditDirty = Boolean(
    isEditDialogOpen &&
    (formExamName !== data.examName ||
      formExamDate !== data.examDate.slice(0, 10) ||
      formSubjectTrack !== (data.subjectTrack || "")),
  );
  useUnsavedChangesWarning(isEditDirty);

  const handleOpenEdit = () => {
    setFormExamName(data.examName);
    setFormExamDate(data.examDate.slice(0, 10));
    setFormSubjectTrack(data.subjectTrack || "");
    setFieldErrors({});
    setConfirmDiscard(false);
    setIsEditDialogOpen(true);
  };

  const handleEditDialogOpenChange = (next: boolean) => {
    if (!next && isEditDirty) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) {
      setFieldErrors({});
      setConfirmDiscard(false);
    }
    setIsEditDialogOpen(next);
  };

  const handleResetLayout = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const reset = getDefaultLayout(variant, layoutKey);
    setLayout(reset);
    persistLayout(reset);
    toast.success("Exam card position and size reset");
  };

  const handleDragPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-drag="true"]')) return;

    const info = getBoundsInfo();
    if (!info) return;

    e.preventDefault();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const startLayout = { ...layoutRef.current };
    const pad = 8;
    let moved = false;

    const minX = info.boundsRect.left + pad - info.anchorLeft;
    const maxX = info.boundsRect.right - pad - startLayout.width - info.anchorLeft;
    const minY = info.boundsRect.top + pad - info.anchorTop;
    const maxY = info.boundsRect.bottom - pad - startLayout.height - info.anchorTop;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startClientX;
      const dy = ev.clientY - startClientY;
      if (!moved && Math.hypot(dx, dy) > 4) {
        moved = true;
        suppressClickRef.current = true;
        setInteractionMode("drag");
      }
      if (!moved) return;

      const nextX = clampNumber(startLayout.x + dx, minX, maxX);
      const nextY = clampNumber(startLayout.y + dy, minY, maxY);
      setLayout({ ...startLayout, x: Math.round(nextX), y: Math.round(nextY) });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setInteractionMode("idle");
      if (moved) {
        persistLayout(layoutRef.current);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 50);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const handleResizePointerDown =
    (dir: ResizeDirection) => (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault();
      e.stopPropagation();

      const info = getBoundsInfo();
      if (!info) return;

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const startLayout = { ...layoutRef.current };
      const pad = 8;

      suppressClickRef.current = true;
      setInteractionMode("resize");

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        let nextX = startLayout.x;
        let nextW = startLayout.width;
        let nextH = startLayout.height;

        if (dir === "e" || dir === "se") {
          const availRight = info.boundsRect.right - pad - (info.anchorLeft + startLayout.x);
          const maxW = Math.min(limits.maxWidth, Math.max(limits.minWidth, availRight));
          nextW = clampNumber(startLayout.width + dx, limits.minWidth, maxW);
        }

        if (dir === "w" || dir === "sw") {
          const fixedRightOffset = startLayout.x + startLayout.width;
          const availLeft = info.anchorLeft + fixedRightOffset - (info.boundsRect.left + pad);
          const maxW = Math.min(limits.maxWidth, Math.max(limits.minWidth, availLeft));
          nextW = clampNumber(startLayout.width - dx, limits.minWidth, maxW);
          nextX = fixedRightOffset - nextW;
        }

        if (dir === "s" || dir === "se" || dir === "sw") {
          const availBottom = info.boundsRect.bottom - pad - (info.anchorTop + startLayout.y);
          const maxH = Math.min(limits.maxHeight, Math.max(limits.minHeight, availBottom));
          nextH = clampNumber(startLayout.height + dy, limits.minHeight, maxH);
        }

        setLayout({
          x: Math.round(nextX),
          y: startLayout.y,
          width: Math.round(nextW),
          height: Math.round(nextH),
        });
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        setInteractionMode("idle");
        persistLayout(layoutRef.current);
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 50);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

  const handleCardClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    handleOpenEdit();
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { examName?: string; examDate?: string } = {};
    if (!formExamName.trim()) {
      nextErrors.examName = "Please enter the exam title.";
    }
    if (!formExamDate) {
      nextErrors.examDate = "Please select a target exam date.";
    }
    if (nextErrors.examName || nextErrors.examDate) {
      setFieldErrors(nextErrors);
      document.getElementById(nextErrors.examName ? "exam-name" : "exam-date")?.focus();
      return;
    }
    setFieldErrors({});

    const updated: ExamTargetData = {
      examName: formExamName.trim(),
      examDate: formExamDate,
      subjectTrack: formSubjectTrack.trim() || "All Courses of Study",
    };

    setData(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      scheduleQuietDriveAutoSync();
    } catch {
      // ignore
    }

    setConfirmDiscard(false);
    setIsEditDialogOpen(false);
    toast.success("Exam countdown updated!");
  };

  const formattedDate = (() => {
    try {
      const d = new Date(data.examDate);
      if (isNaN(d.getTime())) return "TARGET DATE";
      return d
        .toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
        .toUpperCase();
    } catch {
      return data.examDate;
    }
  })();

  // Proportional typography scaling as user resizes the card
  const posterScale = clampNumber(
    Math.min(layout.width / defaultLayout.width, layout.height / defaultLayout.height),
    0.78,
    2.25,
  );
  const tapeWidthPx = clampNumber(Math.round(layout.width * 0.34), 40, 108);
  const isActive = interactionMode !== "idle";

  return (
    <>
      {variant === "poster" ? (
        <div
          ref={cardRef}
          id="hero-exam-target-card"
          role="group"
          tabIndex={0}
          aria-label={`Exam countdown poster for ${data.examName}. Press Enter to edit or use corner handles to resize.`}
          onPointerDown={handleDragPointerDown}
          onClick={handleCardClick}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleOpenEdit();
            }
          }}
          title="Drag to move, pull corners to resize, or click / press Enter to edit"
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transform: `translate3d(${layout.x}px, ${layout.y}px, 0)`,
            touchAction: "none",
          }}
          className={`group relative select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 rounded-[4px] ${
            isActive
              ? "z-50 rotate-0 cursor-grabbing"
              : "rotate-[-2deg] hover:rotate-0 transition-[transform,box-shadow] duration-150 cursor-grab"
          }`}
        >
          {/* Single strip of translucent masking tape holding poster onto the wall */}
          <span
            aria-hidden="true"
            style={{ width: `${tapeWidthPx}px` }}
            className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rotate-[3deg] z-20 h-4.5 rounded-[1px] border border-[#14101c]/25 bg-[#f4e4b5]/85 shadow-[0_1px_2px_rgba(0,0,0,0.28)] flex items-center justify-center"
          >
            <GripHorizontal className="h-2.5 w-2.5 text-[#5b462e]/60" />
          </span>

          {/* Active dimension / coordinate hint shown only while dragging or resizing */}
          {isActive && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-7 right-0 z-30 rounded bg-[#0c1020]/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-[#67e8f9] shadow border border-white/15 tabular-nums whitespace-nowrap"
            >
              {layout.width} × {layout.height}
            </span>
          )}

          {/* Archival comic-ink wall poster paper */}
          <div
            style={{
              padding: `${Math.round(12 * clampNumber(posterScale, 0.8, 1.4))}px ${Math.round(
                10 * clampNumber(posterScale, 0.8, 1.45),
              )}px ${Math.round(10 * clampNumber(posterScale, 0.8, 1.4))}px`,
            }}
            className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[3px] border-[2px] border-[#14101c] bg-[linear-gradient(170deg,#fbf4e2_0%,#f1e2c2_100%)] text-[#1b1613] ${
              isActive
                ? "shadow-[8px_14px_0_rgba(12,10,20,0.45),0_22px_36px_-10px_rgba(0,0,0,0.75)] ring-2 ring-[#22d3ee]/70"
                : "shadow-[4px_7px_0_rgba(12,10,20,0.48),0_16px_28px_-10px_rgba(0,0,0,0.68)]"
            }`}
          >
            {/* Subtle corner crease & ruled accent line */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-2.5 border-t border-dashed border-[#8a6d43]/40"
            />

            {/* Header Row: Exam Target + Reset + Edit Controls */}
            <div className="relative z-10 flex items-center justify-between gap-1 shrink-0">
              <span
                style={{ fontSize: `${Math.round(8 * clampNumber(posterScale, 0.88, 1.55))}px` }}
                className="inline-block rounded-[2px] border border-[#991b1b]/55 bg-[#dc2626]/12 px-1 py-px font-mono font-extrabold uppercase tracking-[0.09em] text-[#991b1b] whitespace-nowrap"
              >
                Exam Target
              </span>

              <div className="flex items-center gap-0.5 shrink-0" data-no-drag="true">
                {isCustomized && (
                  <ActionTooltip label="Reset card position & size">
                    <button
                      type="button"
                      onClick={handleResetLayout}
                      aria-label="Reset card position and size"
                      className="inline-flex h-5 w-5 items-center justify-center rounded text-[#4a3723] hover:bg-[#14101c]/10 hover:text-[#14101c] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                    </button>
                  </ActionTooltip>
                )}
                <ActionTooltip label="Edit exam title & date">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenEdit();
                    }}
                    aria-label="Edit exam countdown"
                    className="inline-flex h-5 w-5 items-center justify-center rounded text-[#4a3723] hover:bg-[#14101c]/10 hover:text-[#b91c1c] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                </ActionTooltip>
              </div>
            </div>

            {/* Big Days Left Poster Headline */}
            <div className="my-1 flex flex-1 min-h-0 items-center justify-center gap-1.5 border-y border-[#14101c]/15 bg-[#fffdf7]/55 px-1">
              <span
                style={{ fontSize: `${Math.round(30 * posterScale)}px` }}
                className="font-serif font-black leading-none tracking-tight text-[#b91c1c] tabular-nums"
              >
                {isPassed ? "0" : daysLeft}
              </span>
              <span
                style={{ fontSize: `${Math.round(8.5 * clampNumber(posterScale, 0.85, 1.65))}px` }}
                className="font-mono font-bold uppercase tracking-[0.08em] text-[#4a3723] leading-[1.1] whitespace-pre-line"
              >
                {isPassed ? "due" : "days\nleft"}
              </span>
            </div>

            {/* Exam Title & Target Date */}
            <div className="shrink-0 space-y-1">
              <p
                style={{
                  fontSize: `${Math.round(10 * clampNumber(posterScale, 0.88, 1.6))}px`,
                  WebkitLineClamp: layout.height > 200 ? 3 : 2,
                }}
                className="font-sans font-extrabold uppercase tracking-[0.04em] text-[#1b1613] leading-[1.2] line-clamp-2 text-center"
              >
                {data.examName}
              </p>
              <div
                style={{ fontSize: `${Math.round(8.5 * clampNumber(posterScale, 0.88, 1.5))}px` }}
                className="flex items-center justify-center gap-1 font-mono font-semibold text-[#5b462e] tabular-nums"
              >
                <Calendar className="h-2.5 w-2.5 text-[#b91c1c] shrink-0" />
                <span className="truncate">{formattedDate}</span>
              </div>
            </div>

            {/* Edge & Corner Resize Handles */}
            <div
              data-no-drag="true"
              onPointerDown={handleResizePointerDown("w")}
              aria-hidden="true"
              className="absolute inset-y-3 left-0 z-20 w-2 cursor-ew-resize"
            />
            <div
              data-no-drag="true"
              onPointerDown={handleResizePointerDown("e")}
              aria-hidden="true"
              className="absolute inset-y-3 right-0 z-20 w-2 cursor-ew-resize"
            />
            <div
              data-no-drag="true"
              onPointerDown={handleResizePointerDown("s")}
              aria-hidden="true"
              className="absolute inset-x-3 bottom-0 z-20 h-2 cursor-ns-resize"
            />
            {/* Bottom-Left corner resize handle (helpful when anchored on right side on mobile) */}
            <div
              data-no-drag="true"
              role="separator"
              aria-label="Resize exam poster from bottom-left"
              onPointerDown={handleResizePointerDown("sw")}
              title="Drag to resize"
              className="absolute bottom-0 left-0 z-30 flex h-5 w-5 items-end justify-start p-1 cursor-nesw-resize opacity-35 hover:opacity-100 group-hover:opacity-75 transition-opacity"
            >
              <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 text-[#5b462e]" aria-hidden="true">
                <path
                  d="M1 3L7 9M1 6.5L3.5 9"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            {/* Bottom-Right corner resize handle */}
            <div
              data-no-drag="true"
              role="separator"
              aria-label="Resize exam poster from bottom-right"
              onPointerDown={handleResizePointerDown("se")}
              title="Drag to resize"
              className="absolute bottom-0 right-0 z-30 flex h-5 w-5 items-end justify-end p-1 cursor-nwse-resize opacity-55 hover:opacity-100 group-hover:opacity-100 transition-opacity"
            >
              <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 text-[#5b462e]" aria-hidden="true">
                <path
                  d="M9 3L3 9M9 6.5L6.5 9"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={cardRef}
          id="hero-exam-target-card"
          role="group"
          tabIndex={0}
          aria-label={`Exam countdown card for ${data.examName}. Press Enter to edit or use corner handle to resize.`}
          onPointerDown={handleDragPointerDown}
          onClick={handleCardClick}
          onKeyDown={(e) => {
            if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              handleOpenEdit();
            }
          }}
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transform: `translate3d(${layout.x}px, ${layout.y}px, 0)`,
            touchAction: "none",
          }}
          className={`relative overflow-hidden rounded-xl bg-background/85 backdrop-blur-md border p-3.5 sm:p-4 select-none flex flex-col justify-center group transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
            isActive
              ? "z-50 border-primary shadow-xl cursor-grabbing"
              : "z-30 border-border hover:border-primary/50 cursor-grab"
          }`}
          title="Drag to move, pull corners to resize, or click / press Enter to edit"
        >
          <div className="flex items-center justify-between gap-3 min-w-0 w-full">
            <div className="flex items-center justify-center shrink-0 min-w-[2.75rem] sm:min-w-[3.25rem]">
              <span
                style={{ fontSize: `${Math.round(34 * posterScale)}px` }}
                className="font-serif font-bold leading-none tracking-tight text-primary tabular-nums select-none"
              >
                {isPassed ? "0" : daysLeft}
              </span>
            </div>

            <div className="flex flex-col justify-center items-start flex-1 min-w-0 pl-3 border-l border-border overflow-hidden">
              <div className="flex items-center justify-between w-full gap-1">
                <span className="font-sans font-bold text-xs tracking-[0.12em] text-foreground leading-tight truncate uppercase flex-1">
                  {data.examName}
                </span>
                <div className="flex items-center gap-1 shrink-0" data-no-drag="true">
                  {isCustomized && (
                    <ActionTooltip label="Reset card position & size">
                      <button
                        type="button"
                        onClick={handleResetLayout}
                        aria-label="Reset card position and size"
                        className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    </ActionTooltip>
                  )}
                  <ActionTooltip label="Edit exam countdown">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenEdit();
                      }}
                      aria-label="Edit exam countdown"
                      className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  </ActionTooltip>
                </div>
              </div>

              <div className="flex items-center gap-2 my-1 w-full overflow-hidden">
                <span className="h-px w-4 bg-border shrink-0" />
                <div className="flex items-center gap-1 font-mono text-[11px] sm:text-xs font-medium tracking-tight text-muted-foreground truncate tabular-nums">
                  <Calendar className="h-3 w-3 text-primary shrink-0" />
                  <span className="truncate">{formattedDate}</span>
                </div>
              </div>

              <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground leading-tight truncate w-full uppercase">
                {isPassed ? "EXAM DATE REACHED" : "DAYS REMAINING"}
              </span>
            </div>
          </div>

          {/* Edge & Corner Resize Handles */}
          <div
            data-no-drag="true"
            onPointerDown={handleResizePointerDown("e")}
            aria-hidden="true"
            className="absolute inset-y-2 right-0 z-20 w-2 cursor-ew-resize"
          />
          <div
            data-no-drag="true"
            onPointerDown={handleResizePointerDown("s")}
            aria-hidden="true"
            className="absolute inset-x-2 bottom-0 z-20 h-2 cursor-ns-resize"
          />
          <div
            data-no-drag="true"
            role="separator"
            aria-label="Resize exam card"
            onPointerDown={handleResizePointerDown("se")}
            className="absolute bottom-0 right-0 z-30 flex h-5 w-5 items-end justify-end p-1 cursor-nwse-resize opacity-55 hover:opacity-100"
          >
            <svg
              viewBox="0 0 10 10"
              className="h-2.5 w-2.5 text-muted-foreground"
              aria-hidden="true"
            >
              <path
                d="M9 3L3 9M9 6.5L6.5 9"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      )}

      <Dialog open={isEditDialogOpen} onOpenChange={handleEditDialogOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-serif text-xl">
              <Target className="h-5 w-5 text-primary" />
              <span>Customize Exam Countdown</span>
            </DialogTitle>
            <DialogDescription>
              Set your target exam name and test date. You can also drag the card to move it or pull
              its corners to resize.
            </DialogDescription>
          </DialogHeader>

          <form noValidate onSubmit={handleSave} className="space-y-4 py-2">
            {confirmDiscard && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
              >
                <span className="font-medium">Discard unsaved exam countdown edits?</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setConfirmDiscard(false)}
                    className="h-7 px-2 text-xs"
                  >
                    Keep editing
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setConfirmDiscard(false);
                      setIsEditDialogOpen(false);
                    }}
                    className="h-7 px-2.5 text-xs"
                  >
                    Discard
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="exam-name" className="text-xs font-semibold">
                Exam Title
              </Label>
              <Input
                id="exam-name"
                value={formExamName}
                onChange={(e) => {
                  setFormExamName(e.target.value);
                  if (fieldErrors.examName) {
                    setFieldErrors((p) => ({ ...p, examName: undefined }));
                  }
                  if (confirmDiscard) setConfirmDiscard(false);
                }}
                placeholder="e.g. Final Semester Examination, SAT, USMLE"
                aria-invalid={Boolean(fieldErrors.examName)}
                aria-describedby={fieldErrors.examName ? "exam-name-error" : undefined}
                className={cn(
                  fieldErrors.examName && "border-destructive focus-visible:ring-destructive",
                )}
              />
              {fieldErrors.examName && (
                <p
                  id="exam-name-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.examName}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exam-date" className="text-xs font-semibold">
                Exam Date
              </Label>
              <Input
                id="exam-date"
                type="date"
                value={formExamDate}
                onChange={(e) => {
                  setFormExamDate(e.target.value);
                  if (fieldErrors.examDate) {
                    setFieldErrors((p) => ({ ...p, examDate: undefined }));
                  }
                  if (confirmDiscard) setConfirmDiscard(false);
                }}
                aria-invalid={Boolean(fieldErrors.examDate)}
                aria-describedby={fieldErrors.examDate ? "exam-date-error" : undefined}
                className={cn(
                  fieldErrors.examDate && "border-destructive focus-visible:ring-destructive",
                )}
              />
              {fieldErrors.examDate && (
                <p
                  id="exam-date-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.examDate}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subject-track" className="text-xs font-semibold">
                Track or Subject Focus (Optional)
              </Label>
              <Input
                id="subject-track"
                value={formSubjectTrack}
                onChange={(e) => {
                  setFormSubjectTrack(e.target.value);
                  if (confirmDiscard) setConfirmDiscard(false);
                }}
                placeholder="e.g. Computer Science, Medical Sciences"
              />
            </div>

            <DialogFooter className="pt-2 gap-2 sm:justify-between">
              <div>
                {isCustomized && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleResetLayout()}
                    className="gap-1.5 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Card Size &amp; Spot
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleEditDialogOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">Save Countdown</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
