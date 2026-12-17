import { useState, useEffect } from "react";
import { WifiOff, RefreshCw } from "lucide-react";

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    setIsOffline(!navigator.onLine);

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-600 text-amber-50 px-4 py-2.5 text-xs font-medium text-center flex items-center justify-center gap-2 shadow-md relative z-50 animate-in slide-in-from-top-2 duration-200"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-100" />
      <span>
        <strong>Working Offline:</strong> Network connection lost. Your study notes and video
        timestamps are safely cached locally in your browser and will synchronize once restored.
      </span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="ml-2 inline-flex items-center gap-1 rounded bg-amber-700/80 hover:bg-amber-800 px-2 py-0.5 text-[11px] font-semibold text-white transition-colors"
      >
        <RefreshCw className="h-3 w-3" />
        <span>Check Connection</span>
      </button>
    </div>
  );
}
