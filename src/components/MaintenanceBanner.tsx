import { useState, useEffect } from "react";
import { AlertTriangle, X } from "lucide-react";

export function MaintenanceBanner() {
  const [maintenance, setMaintenance] = useState<{
    active: boolean;
    message?: string;
  }>({ active: false });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      // Check if maintenance notice is configured in environment or localStorage
      const stored = localStorage.getItem("atheneum_maintenance_notice");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed?.active) {
          setMaintenance(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  if (!maintenance.active || dismissed) return null;

  return (
    <div
      role="alert"
      className="bg-primary/95 text-primary-foreground px-4 py-2 text-xs text-center flex items-center justify-between gap-3 shadow-xs relative z-50 font-medium"
    >
      <div className="flex items-center justify-center gap-2 flex-1 min-w-0">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
        <span className="truncate">
          {maintenance.message ||
            "Scheduled Academic Library Maintenance: Systems are performing scheduled database backups. All services remain accessible."}
        </span>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="p-1 hover:bg-primary-foreground/15 rounded transition-colors text-primary-foreground shrink-0"
        aria-label="Dismiss maintenance notice"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
