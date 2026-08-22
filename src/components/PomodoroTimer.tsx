import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Play, Pause, RotateCcw, Timer, Flame, Coffee, Sparkles, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type PomodoroMode = "focus" | "shortBreak" | "longBreak";

const MODE_DURATIONS: Record<PomodoroMode, number> = {
  focus: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
};

const MODE_LABELS: Record<PomodoroMode, string> = {
  focus: "Focus",
  shortBreak: "5m Break",
  longBreak: "15m Break",
};

export function PomodoroTimer() {
  const [mode, setMode] = useState<PomodoroMode>("focus");
  const [timeLeft, setTimeLeft] = useState<number>(MODE_DURATIONS.focus);
  const [isRunning, setIsRunning] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Play gentle chime on timer completion using browser Web Audio API
  const playCompletionChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.3); // A5

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.8);
    } catch {
      // Audio play error ignored
    }
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (isRunning) {
      interval = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setIsRunning(false);
            playCompletionChime();
            if (mode === "focus") {
              toast.success("Focus block completed! Time for a 5-minute break.", {
                description: "25 minutes of deep focus logged.",
                icon: <Sparkles className="h-4 w-4 text-amber-500" />,
              });
              setMode("shortBreak");
              return MODE_DURATIONS.shortBreak;
            } else {
              toast.info("Break completed! Ready for your next focus session.", {
                icon: <Flame className="h-4 w-4 text-emerald-500" />,
              });
              setMode("focus");
              return MODE_DURATIONS.focus;
            }
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isRunning, mode, playCompletionChime]);

  const toggleTimer = () => {
    setIsRunning((prev) => !prev);
  };

  const resetTimer = (newMode?: PomodoroMode) => {
    const targetMode = newMode ?? mode;
    setIsRunning(false);
    if (newMode) setMode(newMode);
    setTimeLeft(MODE_DURATIONS[targetMode]);
  };

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  return (
    <div id="hero-pomodoro-timer" className="w-full">
      <div
        className={cn(
          "flex items-center justify-between gap-2 px-4 py-2 rounded-xl border transition-all duration-300 shadow-[0_1px_3px_rgba(0,0,0,0.03)] text-xs font-mono select-none w-full",
          isRunning
            ? "bg-[#fdfcfb] dark:bg-[#1a1c1e] border-[#b8d5b8] dark:border-[#385338] ring-1 ring-[#9abf9a]/30"
            : "bg-[#fdfcfb] dark:bg-[#1a1c1e] border-[#e5e5e5] dark:border-[#2e3034]",
        )}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-1.5 transition-colors cursor-pointer focus:outline-none group/trigger select-none"
              title="Change Pomodoro mode"
            >
              {mode === "focus" ? (
                <Flame
                  className={cn(
                    "h-4 w-4 transition-colors stroke-[2.2] shrink-0",
                    isRunning
                      ? "text-[#658765] dark:text-[#88b088] animate-pulse"
                      : "text-[#2b2f36] dark:text-[#d1d5db] group-hover/trigger:text-[#111827]",
                  )}
                />
              ) : (
                <Coffee
                  className={cn(
                    "h-4 w-4 transition-colors stroke-[2.2] shrink-0",
                    isRunning
                      ? "text-[#658765] dark:text-[#88b088] animate-pulse"
                      : "text-[#2b2f36] dark:text-[#d1d5db] group-hover/trigger:text-[#111827]",
                  )}
                />
              )}
              <span
                className={cn(
                  "font-sans font-semibold text-xs transition-colors",
                  isRunning
                    ? "text-[#587958] dark:text-[#9bc29b]"
                    : "text-[#4b5563] dark:text-[#9ca3af] group-hover/trigger:text-[#1f2937]",
                )}
              >
                {MODE_LABELS[mode]}
              </span>
              <ChevronDown className="h-3 w-3 text-muted-foreground/70 group-hover/trigger:text-foreground transition-all duration-200 group-hover/trigger:translate-y-0.5 shrink-0" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-40">
            <DropdownMenuItem onClick={() => resetTimer("focus")}>
              <Flame className="h-3.5 w-3.5 mr-2 text-amber-500" />
              <span>25m Focus Session</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => resetTimer("shortBreak")}>
              <Coffee className="h-3.5 w-3.5 mr-2 text-emerald-500" />
              <span>5m Short Break</span>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => resetTimer("longBreak")}>
              <Timer className="h-3.5 w-3.5 mr-2 text-indigo-400" />
              <span>15m Long Break</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => resetTimer()}>
              <RotateCcw className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
              <span>Reset Timer</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-mono font-bold text-sm tracking-tight transition-colors",
              isRunning
                ? "text-[#4d6e4d] dark:text-[#a0c7a0]"
                : "text-[#1f2937] dark:text-[#f3f4f6]",
            )}
          >
            {formattedTime}
          </span>

          <div className="h-3.5 w-px bg-[#e5e5e5] dark:bg-[#2e3034] mx-0.5" />

          {/* Play/Pause Button */}
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "h-6 w-6 rounded-full p-0 transition-colors lossless-press cursor-pointer",
              isRunning
                ? "text-[#658765] dark:text-[#88b088] hover:bg-[#9abf9a]/15 hover:text-[#4d6e4d]"
                : "text-[#2b2f36] dark:text-[#d1d5db] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#111827]",
            )}
            onClick={toggleTimer}
            aria-label={isRunning ? "Pause focus timer" : "Start focus timer"}
          >
            {isRunning ? (
              <Pause className="h-3 w-3 fill-current" />
            ) : (
              <Play className="h-3 w-3 fill-current ml-0.5" />
            )}
          </Button>

          {/* Reset button */}
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 rounded-full p-0 text-[#6b7280] dark:text-[#9ca3af] hover:text-[#1f2937] dark:hover:text-[#f3f4f6] hover:bg-black/5 dark:hover:bg-white/10 lossless-press cursor-pointer"
            onClick={() => resetTimer()}
            aria-label="Reset timer"
          >
            <RotateCcw className="h-3 w-3 stroke-[2.2]" />
          </Button>
        </div>
      </div>
    </div>
  );
}
