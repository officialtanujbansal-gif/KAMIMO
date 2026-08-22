import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { LoadingVaultIllustration } from "@/components/LoadingVaultIllustration";
import { AtheneumLogo } from "@/components/AtheneumLogo";

interface GridscapeLoadingScreenProps {
  /** Duration in ms for the transition animation (defaults to 1500ms = 1.5s) */
  durationMs?: number;
}

const TELEMETRY_STAGES = [
  { progress: 20, text: "INITIALIZING ATHENEUM STUDY VAULT", step: "01/04" },
  { progress: 50, text: "CONNECTING SMART CURRICULUM NODES", step: "02/04" },
  { progress: 80, text: "SYNCHRONIZING NOTES & FLASHCARDS", step: "03/04" },
  { progress: 100, text: "STUDY VAULT READY", step: "04/04" },
];

export function GridscapeLoadingScreen({ durationMs = 1500 }: GridscapeLoadingScreenProps) {
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(true);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);

  const prevPathRef = useRef<string>(location.pathname);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const triggerLoader = useCallback(() => {
    setIsLoading(true);
    setIsFadingOut(false);
    setProgress(5);
    setStageIndex(0);

    if (timerRef.current) clearTimeout(timerRef.current);
    if (animIntervalRef.current) clearInterval(animIntervalRef.current);

    const startTime = Date.now();
    const intervalTime = 30;

    animIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);

      if (pct >= 85) {
        setStageIndex(3);
      } else if (pct >= 55) {
        setStageIndex(2);
      } else if (pct >= 25) {
        setStageIndex(1);
      } else {
        setStageIndex(0);
      }

      if (elapsed >= durationMs) {
        if (animIntervalRef.current) clearInterval(animIntervalRef.current);
        setIsFadingOut(true);

        timerRef.current = setTimeout(() => {
          setIsLoading(false);
          setIsFadingOut(false);
        }, 350);
      }
    }, intervalTime);
  }, [durationMs]);

  useEffect(() => {
    triggerLoader();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (animIntervalRef.current) clearInterval(animIntervalRef.current);
    };
  }, [triggerLoader]);

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      triggerLoader();
    }
  }, [location.pathname, triggerLoader]);

  if (!isLoading) return null;

  const currentStage = TELEMETRY_STAGES[stageIndex];

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-background/98 select-none transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-y-auto p-4 sm:p-6 ${
        isFadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      aria-live="polite"
      aria-label="Loading Atheneum Vault"
    >
      {/* Precision Grid Matrix Backdrop */}
      <div
        className="absolute inset-0 gridscape-bg gridscape-mask opacity-80 pointer-events-none"
        aria-hidden="true"
      />

      {/* Atmospheric Luminous Core Glow */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36rem] h-[36rem] bg-blue-500/10 rounded-full blur-3xl pointer-events-none animate-glow-pulse"
        aria-hidden="true"
      />

      {/* Main Glass Architectural Loader Card */}
      <div className="lossless-transform relative z-10 mx-auto w-full max-w-lg rounded-2xl border border-border/90 bg-card/95 p-6 sm:p-8 shadow-gridscape backdrop-blur-md my-auto">
        {/* Precision Corner Crosshair Brackets */}
        <span className="absolute top-2 left-2 text-[10px] text-primary/60 font-mono select-none">
          ┌
        </span>
        <span className="absolute top-2 right-2 text-[10px] text-primary/60 font-mono select-none">
          ┐
        </span>
        <span className="absolute bottom-2 left-2 text-[10px] text-primary/60 font-mono select-none">
          └
        </span>
        <span className="absolute bottom-2 right-2 text-[10px] text-primary/60 font-mono select-none">
          ┘
        </span>

        {/* Header Telemetry */}
        <div className="flex items-center justify-between border-b border-border/70 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <AtheneumLogo size={28} />
            <div>
              <div className="font-sans font-bold text-sm leading-tight tracking-tight text-foreground">
                Atheneum
              </div>
              <div className="text-[8.5px] font-semibold text-muted-foreground tracking-widest uppercase">
                Personal Study Vault
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border/80 bg-background/80 text-[10px] text-primary shadow-2xs">
            <Radio className="h-2.5 w-2.5 text-emerald-500 animate-pulse" />
            <span className="font-mono text-[9px] font-semibold">SYNCING</span>
          </div>
        </div>

        {/* Center Artwork: Mobile Smartphone + Vault Book */}
        <div className="my-2 flex flex-col items-center justify-center text-center">
          <LoadingVaultIllustration size={280} showPillars={false} />

          <div className="font-sans font-bold text-base text-foreground tracking-tight mt-3">
            {currentStage.text}
          </div>
          <div className="text-[10px] text-muted-foreground mt-1 flex items-center gap-2">
            <span>STEP {currentStage.step}</span>
            <span>•</span>
            <span>STAGE 0{stageIndex + 1}</span>
            <span>•</span>
            <span className="text-primary font-mono font-bold">{progress}%</span>
          </div>
        </div>

        {/* Architectural Progress Meter */}
        <div className="space-y-2 mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted/80 border border-border/70 p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 transition-all duration-75 ease-out shadow-xs"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-1 font-mono">
            <span>VAULT SYNC</span>
            <span className="text-primary font-semibold">
              {((progress / 100) * (durationMs / 1000)).toFixed(2)}s /{" "}
              {(durationMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
