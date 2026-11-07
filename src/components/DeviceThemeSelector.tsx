import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useDeviceTheme, type DeviceThemeId } from "@/lib/deviceTheme";
import {
  Check,
  Sparkles,
  Monitor,
  Laptop,
  Smartphone,
  Gamepad2,
  Terminal,
  BookOpen,
} from "lucide-react";
import { toast } from "sonner";

interface DeviceThemeSelectorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeviceThemeSelector({ open, onOpenChange }: DeviceThemeSelectorProps) {
  const { theme, activeResolvedTheme, detectedInfo, setDeviceTheme, themes } = useDeviceTheme();

  const handleSelect = (id: DeviceThemeId) => {
    setDeviceTheme(id);
    const chosen = themes.find((t) => t.id === id);
    toast.success(`Aesthetic shifted: ${chosen?.name || id}`, {
      description: "Device specific styling and geometry applied instantly.",
    });
  };

  const getDeviceIcon = (id: DeviceThemeId) => {
    switch (id) {
      case "auto":
        return <Sparkles className="h-4 w-4 text-primary" />;
      case "creme-editorial":
        return <BookOpen className="h-4 w-4 text-amber-700 dark:text-amber-400" />;
      case "apple-glass":
        return <Smartphone className="h-4 w-4 text-blue-500" />;
      case "macos-titanium":
        return <Laptop className="h-4 w-4 text-slate-400" />;
      case "android-material":
        return <Smartphone className="h-4 w-4 text-emerald-500" />;
      case "cyberdeck-oled":
        return <Terminal className="h-4 w-4 text-emerald-400" />;
      case "gameboy-retro":
        return <Gamepad2 className="h-4 w-4 text-amber-500" />;
      default:
        return <Monitor className="h-4 w-4" />;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto border-border/80 bg-card p-6 shadow-xl">
        <DialogHeader className="space-y-1.5 pb-2 border-b border-border/60">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
              ⚡ Hardware Aesthetics
            </span>
            <span className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
              <span>Detected:</span>
              <strong className="text-foreground">{detectedInfo.platformName}</strong>
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <span>Device Specific Themes</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold border border-amber-500/20">
              VIBE CHECK ✨
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Tune your Atheneum experience to match your exact hardware aesthetic. Whether you’re on
            an Apple Liquid Retina display, a dark M-series studio, or an ultra-contrast OLED
            cyberdeck.
          </DialogDescription>
        </DialogHeader>

        {/* Current Active Hardware Status */}
        <div className="rounded-xl border border-border/70 bg-muted/40 p-3.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-background border border-border flex items-center justify-center text-lg shadow-2xs">
              {detectedInfo.deviceIcon}
            </div>
            <div>
              <p className="font-semibold text-foreground">
                Current active profile:{" "}
                <span className="text-primary font-bold">
                  {themes.find((t) => t.id === activeResolvedTheme)?.name}
                </span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                {theme === "auto"
                  ? `Auto-adapting to your ${detectedInfo.platformName}`
                  : "Manually pinned override"}
              </p>
            </div>
          </div>
          {theme !== "auto" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSelect("auto")}
              className="text-[11px] h-7 px-2.5 font-medium shrink-0"
            >
              Reset to Auto
            </Button>
          )}
        </div>

        {/* Themes Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {themes.map((t) => {
            const isSelected = theme === t.id;
            const isEffective = activeResolvedTheme === t.id;

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelect(t.id)}
                className={`relative group text-left p-3.5 rounded-xl border transition-all duration-200 flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "border-primary bg-primary/5 shadow-xs ring-1 ring-primary/40"
                    : "border-border/70 bg-card hover:border-foreground/30 hover:bg-muted/30"
                }`}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <div className="flex items-center gap-2">
                    <div className="h-7 w-7 rounded-md bg-muted flex items-center justify-center text-sm shadow-2xs">
                      {getDeviceIcon(t.id)}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground leading-tight">{t.name}</h4>
                      <span className="text-[9px] font-mono font-semibold text-muted-foreground uppercase tracking-wider">
                        {t.badge}
                      </span>
                    </div>
                  </div>

                  {isSelected ? (
                    <span className="h-5 w-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] shrink-0">
                      <Check className="h-3 w-3" />
                    </span>
                  ) : isEffective ? (
                    <span className="text-[9px] font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded border border-primary/20 shrink-0">
                      Active
                    </span>
                  ) : null}
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">{t.tagline}</p>

                {/* Micro preview bar */}
                <div className="w-full h-1.5 rounded-full bg-muted/60 overflow-hidden flex">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      backgroundColor: t.accentColor,
                      width: isSelected || isEffective ? "100%" : "30%",
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Gen-Z sticker note */}
        <div className="pt-2 flex items-center justify-between text-[11px] text-muted-foreground border-t border-border/50">
          <span className="flex items-center gap-1.5">
            <span className="font-semibold text-foreground">💡 Pro tip:</span>
            <span>Switch anytime via Profile Menu or Spotlight (Ctrl+K)</span>
          </span>
          <span className="inline-block transform -rotate-2 px-2 py-0.5 rounded bg-pink-500/10 text-pink-600 dark:text-pink-400 font-bold border border-pink-500/20 text-[10px]">
            HITS DIFFERENT 🔥
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
