import React from "react";
import { motion } from "motion/react";
import { Compass } from "lucide-react";
import { LoadingVaultIllustration } from "@/components/LoadingVaultIllustration";

export interface LoadingScreenProps {
  message?: string;
  subtext?: string;
  fullscreen?: boolean;
  showPillars?: boolean;
}

export function LoadingScreen({
  message = "Opening Personal Study Vault…",
  subtext = "Preparing curriculum modules, lecture notes, and telemetry",
  fullscreen = true,
  showPillars = true,
}: LoadingScreenProps) {
  return (
    <div
      id="atheneum-loading-screen"
      role="status"
      aria-live="polite"
      aria-label="Loading page content"
      className={`relative flex flex-col items-center justify-center bg-background/98 backdrop-blur-md text-foreground select-none z-50 overflow-y-auto ${
        fullscreen ? "fixed inset-0 min-h-screen w-screen p-4 sm:p-6" : "w-full py-12 min-h-[420px]"
      }`}
    >
      {/* Ambient Scholarly Background Grid & Beam */}
      <div
        className="absolute inset-0 pointer-events-none opacity-30 gridscape-bg"
        aria-hidden="true"
      />
      <div className="absolute inset-0 bg-radial from-blue-500/10 via-transparent to-transparent pointer-events-none" />

      {/* Top Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-muted/30 overflow-hidden z-50">
        <motion.div
          className="h-full bg-gradient-to-r from-blue-600 via-cyan-400 to-indigo-600 shadow-xs"
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{
            repeat: Infinity,
            duration: 1.4,
            ease: "easeInOut",
          }}
          style={{ width: "50%" }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: -6 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative z-10 flex flex-col items-center max-w-lg px-4 text-center my-auto"
      >
        {/* Loading Vault Artwork with Mobile Phone, 3D Book, and Pillars */}
        <LoadingVaultIllustration size={320} showPillars={showPillars} />

        {/* Dynamic Status Progress */}
        <div className="mt-5 flex flex-col items-center max-w-sm">
          <div className="flex items-center gap-2 rounded-full border border-border/80 bg-card/90 px-4 py-1.5 text-xs font-medium text-muted-foreground shadow-xs">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
              className="text-primary flex items-center justify-center"
            >
              <Compass className="h-3.5 w-3.5 text-blue-500" />
            </motion.div>
            <span className="font-sans text-[11px] font-semibold text-foreground">{message}</span>
          </div>

          <p className="mt-2 text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {subtext}
          </p>
        </div>
      </motion.div>
    </div>
  );
}
