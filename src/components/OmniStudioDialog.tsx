import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { OmniStudioShowcase } from "@/components/OmniStudioShowcase";
import { VisuallyHidden } from "@radix-ui/react-visually-hidden";
import { OPEN_OMNI_STUDIO_EVENT } from "@/lib/omniStudioEvents";

export function OmniStudioDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    if (typeof window !== "undefined") {
      window.addEventListener(OPEN_OMNI_STUDIO_EVENT, handleOpen);
      return () => {
        window.removeEventListener(OPEN_OMNI_STUDIO_EVENT, handleOpen);
      };
    }
    return undefined;
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-4xl p-0 overflow-y-auto max-h-[90vh] border-border bg-background shadow-2xl">
        <VisuallyHidden>
          <DialogTitle>Omni Studio Architecture & Effects</DialogTitle>
        </VisuallyHidden>
        <div className="p-2 sm:p-4">
          <OmniStudioShowcase />
        </div>
      </DialogContent>
    </Dialog>
  );
}
