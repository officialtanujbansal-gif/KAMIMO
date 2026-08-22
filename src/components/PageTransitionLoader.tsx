import React, { useEffect, useState } from "react";
import { useRouterState, useLocation } from "@tanstack/react-router";
import { motion, AnimatePresence } from "motion/react";
import { LoadingScreen } from "@/components/LoadingScreen";

interface PageTransitionLoaderProps {
  /** Delay in milliseconds before showing full overlay loading page to avoid flash on instant routes */
  minDelayMs?: number;
}

export function PageTransitionLoader({ minDelayMs = 120 }: PageTransitionLoaderProps) {
  const [mounted, setMounted] = useState(false);
  const isLoading = useRouterState({
    select: (state) => state.isLoading || state.status === "pending",
  });
  const location = useLocation();

  const [showFullOverlay, setShowFullOverlay] = useState(false);
  const [loadingContext, setLoadingContext] = useState({
    title: "Loading Academic Workspace…",
    subtext: "Retrieving coursework, lecture notes, and study telemetry",
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  // Dynamically tailor message based on target route
  useEffect(() => {
    if (!mounted) return;
    const path = location.pathname;
    if (path.startsWith("/subjects/")) {
      setLoadingContext({
        title: "Loading Subject Vault…",
        subtext: "Connecting course curriculum, playlists, and study marginalia",
      });
    } else if (path.startsWith("/documents")) {
      setLoadingContext({
        title: "Loading Document Library…",
        subtext: "Preparing PDF indexer and scholarly paper viewer",
      });
    } else if (path.startsWith("/playlist")) {
      setLoadingContext({
        title: "Opening Lecture Playlist…",
        subtext: "Loading synchronized timestamps and video telemetry",
      });
    } else if (path.startsWith("/shared")) {
      setLoadingContext({
        title: "Accessing Shared Library…",
        subtext: "Resolving peer course vault and collaborative access rules",
      });
    } else if (path.startsWith("/dashboard")) {
      setLoadingContext({
        title: "Opening Study Dashboard…",
        subtext: "Computing study streak, active courses, and upcoming lectures",
      });
    } else if (path.startsWith("/auth")) {
      setLoadingContext({
        title: "Authenticating Scholar Vault…",
        subtext: "Verifying credentials and Google Cloud Firestore tokens",
      });
    } else {
      setLoadingContext({
        title: "Loading Next Page…",
        subtext: "Synchronizing page state and resources",
      });
    }
  }, [location.pathname, mounted]);

  // Avoid visual flicker: only show full backdrop if route transition exceeds minDelayMs
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (isLoading) {
      timer = setTimeout(() => {
        setShowFullOverlay(true);
      }, minDelayMs);
    } else {
      setShowFullOverlay(false);
    }

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [isLoading, minDelayMs]);

  if (!mounted) {
    return null;
  }

  return (
    <>
      {/* Top Thin Laser Progress Line: Appears immediately on any route change */}
      <AnimatePresence>
        {isLoading && (
          <motion.div
            key="top-laser-progress"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed top-0 left-0 right-0 h-[3px] bg-muted/40 z-[9999] pointer-events-none overflow-hidden"
          >
            <motion.div
              className="h-full bg-gradient-to-r from-primary via-amber-500 to-primary shadow-xs"
              initial={{ x: "-100%", width: "40%" }}
              animate={{ x: "250%", width: ["30%", "70%", "30%"] }}
              transition={{
                repeat: Infinity,
                duration: 1.1,
                ease: "easeInOut",
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full Loading Screen Overlay: Loads smoothly only till next page updates */}
      <AnimatePresence>
        {isLoading && showFullOverlay && (
          <motion.div
            key="full-page-loading-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="fixed inset-0 z-[9998]"
          >
            <LoadingScreen
              message={loadingContext.title}
              subtext={loadingContext.subtext}
              fullscreen={true}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
