import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SupabaseDiagnosticPanel } from "@/components/SupabaseDiagnosticPanel";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { OPEN_SUPABASE_DIAGNOSTICS_EVENT } from "@/lib/supabaseDiagnosticsEvents";

export function SupabaseDiagnosticDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    if (typeof window !== "undefined") {
      window.addEventListener(OPEN_SUPABASE_DIAGNOSTICS_EVENT, handleOpen);
      return () => {
        window.removeEventListener(OPEN_SUPABASE_DIAGNOSTICS_EVENT, handleOpen);
      };
    }
    return undefined;
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="max-w-2xl w-[95vw] sm:w-[90vw] p-4 sm:p-6 bg-card border-border shadow-2xl rounded-2xl max-h-[90vh] overflow-y-auto"
        aria-describedby="supabase-diagnostic-desc"
      >
        <VisuallyHidden>
          <DialogTitle>Supabase Instance Connectivity Diagnostics</DialogTitle>
          <p id="supabase-diagnostic-desc">
            Diagnostic console to verify Supabase database linkage, roundtrip latency, and
            authentication status.
          </p>
        </VisuallyHidden>

        <SupabaseDiagnosticPanel onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
