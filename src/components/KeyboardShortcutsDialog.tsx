import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Keyboard, Command, Play, Search, Sparkles, X } from "lucide-react";

import { OPEN_KEYBOARD_SHORTCUTS_EVENT } from "@/lib/keyboardShortcutEvents";

export function KeyboardShortcutsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setOpen(true);
    window.addEventListener(OPEN_KEYBOARD_SHORTCUTS_EVENT, handleOpen);

    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle on Cmd+/ or Ctrl+/ or ? when not typing in an input
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;

      if (!isInput && e.key === "?" && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if ((e.key === "/" || e.key === "?") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener(OPEN_KEYBOARD_SHORTCUTS_EVENT, handleOpen);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const shortcuts = [
    {
      group: "Lecture & Video Player",
      items: [
        { keys: ["Space"], description: "Play or pause video playback" },
        { keys: ["←", "→"], description: "Seek 10 seconds backward or forward" },
        { keys: ["Shift", ">"], description: "Increase playback speed" },
        { keys: ["Shift", "<"], description: "Decrease playback speed" },
      ],
    },
    {
      group: "Navigation & Search",
      items: [
        { keys: ["⌘ / Ctrl", "K"], description: "Global search (subjects, materials, notes)" },
        { keys: ["⌘ / Ctrl", "J"], description: "Open AI Apps launcher (Gemini, ChatGPT, Claude)" },
        { keys: ["?"], description: "Open keyboard shortcuts cheat sheet" },
        { keys: ["Esc"], description: "Close active modal, drawer, or dialog" },
      ],
    },
  ];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md p-6 font-sans">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="font-serif text-lg font-bold">Keyboard Shortcuts</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Speed through lecture navigation, search, and study recall.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {shortcuts.map((group) => (
            <div key={group.group} className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {group.group}
              </h4>
              <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-muted/20">
                {group.items.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2 text-xs">
                    <span className="text-foreground/90 font-medium">{item.description}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, i) => (
                        <kbd
                          key={i}
                          className="px-1.5 py-0.5 rounded border border-border/80 bg-background font-mono text-[11px] font-semibold text-foreground shadow-2xs"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
