import React, { useEffect, useRef, useState } from "react";
import { useRouterState, useLocation } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { LoadingScreen } from "@/components/LoadingScreen";

interface PageTransitionLoaderProps {
  /** Minimum display time on route transitions so the book-flip animation reads smoothly */
  minDurationMs?: number;
  /** Minimum display time on initial page load */
  initialDurationMs?: number;
}

function getLoadingCopy(pathname: string): { title: string; subtext: string } {
  if (pathname === "/") {
    return {
      title: "Opening your library…",
      subtext: "Setting out your shelves and study books",
    };
  }
  if (pathname.startsWith("/subjects/")) {
    return {
      title: "Opening subject shelf…",
      subtext: "Arranging course books, playlists, and notes",
    };
  }
  if (pathname.startsWith("/documents/upload")) {
    return {
      title: "Preparing upload desk…",
      subtext: "Getting your document vault ready for new files",
    };
  }
  if (pathname.startsWith("/documents")) {
    return {
      title: "Opening document library…",
      subtext: "Gathering your PDFs, papers, and reading notes",
    };
  }
  if (pathname.startsWith("/viewer")) {
    return {
      title: "Opening document reader…",
      subtext: "Spreading the pages for focused reading",
    };
  }
  if (pathname.startsWith("/playlist")) {
    return {
      title: "Opening lecture playlist…",
      subtext: "Loading videos, chapters, and saved timestamps",
    };
  }
  if (pathname.startsWith("/shared")) {
    return {
      title: "Opening shared library…",
      subtext: "Fetching collaborative shelves and materials",
    };
  }
  if (pathname.startsWith("/dashboard")) {
    return {
      title: "Opening your dashboard…",
      subtext: "Bringing up your shelves and recent study sessions",
    };
  }
  if (pathname.startsWith("/settings")) {
    return {
      title: "Opening settings…",
      subtext: "Loading your workspace theme and preferences",
    };
  }
  if (pathname.startsWith("/my-data")) {
    return {
      title: "Opening your data vault…",
      subtext: "Preparing export and local backup options",
    };
  }
  if (pathname.startsWith("/how-to-use")) {
    return {
      title: "Opening study guide…",
      subtext: "Turning to the Kamimo walkthrough pages",
    };
  }
  if (pathname.startsWith("/auth")) {
    return {
      title: "Opening sign-in desk…",
      subtext: "Preparing your personal study library",
    };
  }
  if (
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/cookies") ||
    pathname.startsWith("/contact")
  ) {
    return {
      title: "Turning to page…",
      subtext: "Opening library details and information",
    };
  }
  return {
    title: "Turning the page…",
    subtext: "Loading the next view in your library",
  };
}

export function PageTransitionLoader({
  minDurationMs = 460,
  initialDurationMs = 700,
}: PageTransitionLoaderProps) {
  const isRouterLoading = useRouterState({
    select: (state) => state.isLoading || state.status === "pending",
  });
  const location = useLocation();
  const lastPathRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failsafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [visible, setVisible] = useState(true);
  const [holdActive, setHoldActive] = useState(true);
  const [failsafeExpired, setFailsafeExpired] = useState(false);
  const [copy, setCopy] = useState(() => getLoadingCopy(location.pathname));

  useEffect(() => {
    const isInitial = lastPathRef.current === null || lastPathRef.current === location.pathname;
    lastPathRef.current = location.pathname;

    setCopy(getLoadingCopy(location.pathname));
    setVisible(true);
    setHoldActive(true);
    setFailsafeExpired(false);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (failsafeRef.current) {
      clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }

    const duration = isInitial ? initialDurationMs : minDurationMs;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHoldActive(false);
    }, duration);

    failsafeRef.current = setTimeout(() => {
      failsafeRef.current = null;
      setFailsafeExpired(true);
      setHoldActive(false);
      setVisible(false);
    }, 3500);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (failsafeRef.current) {
        clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
    };
  }, [location.pathname, initialDurationMs, minDurationMs]);

  useEffect(() => {
    if (failsafeExpired) {
      setVisible(false);
      return;
    }
    if (isRouterLoading) {
      setVisible(true);
      return;
    }
    if (!holdActive) {
      setVisible(false);
    }
  }, [isRouterLoading, holdActive, failsafeExpired]);

  const showScreen = !failsafeExpired && (visible || isRouterLoading || holdActive);

  return (
    <AnimatePresence>
      {showScreen && (
        <motion.div
          key="book-flip-loading-overlay"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          className={`fixed inset-0 z-[9998] ${
            holdActive || isRouterLoading ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          <LoadingScreen message={copy.title} subtext={copy.subtext} fullscreen={true} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
