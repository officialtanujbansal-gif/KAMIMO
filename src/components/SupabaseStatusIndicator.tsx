import { useState, useEffect, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { checkSupabaseQuickStatus, type DiagnosticStatus } from "@/lib/supabaseDiagnostics";
import { openSupabaseDiagnostics } from "@/lib/supabaseDiagnosticsEvents";
import { Database, RefreshCw, Activity, ShieldCheck, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface SupabaseStatusIndicatorProps {
  className?: string;
  variant?: "pill" | "minimal" | "button" | "footer";
  showLatency?: boolean;
}

export function SupabaseStatusIndicator({
  className,
  variant = "pill",
  showLatency = true,
}: SupabaseStatusIndicatorProps) {
  const [status, setStatus] = useState<DiagnosticStatus>("pending");
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [message, setMessage] = useState<string>("Checking database connectivity...");
  const [isPending, startTransition] = useTransition();

  const refreshStatus = () => {
    startTransition(async () => {
      try {
        const res = await checkSupabaseQuickStatus();
        setStatus(res.status);
        setLatencyMs(res.latencyMs);
        setMessage(res.message);
      } catch (err: unknown) {
        setStatus("disconnected");
        setMessage(err instanceof Error ? err.message : "Failed to connect");
      }
    });
  };

  useEffect(() => {
    refreshStatus();
    // Heartbeat check every 60s
    const interval = setInterval(refreshStatus, 60000);
    return () => clearInterval(interval);
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    openSupabaseDiagnostics();
  };

  const getStatusColor = () => {
    switch (status) {
      case "healthy":
        return {
          dot: "bg-emerald-500 ring-emerald-500/20",
          text: "text-emerald-700 dark:text-emerald-400",
          border:
            "border-emerald-500/30 hover:border-emerald-500/50 bg-emerald-500/5 hover:bg-emerald-500/10",
          label: "Supabase Live",
        };
      case "degraded":
        return {
          dot: "bg-amber-500 ring-amber-500/20",
          text: "text-amber-700 dark:text-amber-400",
          border:
            "border-amber-500/30 hover:border-amber-500/50 bg-amber-500/5 hover:bg-amber-500/10",
          label: "Supabase Slow",
        };
      case "placeholder":
        return {
          dot: "bg-sky-500 ring-sky-500/20",
          text: "text-sky-700 dark:text-sky-400",
          border: "border-sky-500/30 hover:border-sky-500/50 bg-sky-500/5 hover:bg-sky-500/10",
          label: "Supabase Local",
        };
      case "disconnected":
        return {
          dot: "bg-destructive ring-destructive/20",
          text: "text-destructive",
          border:
            "border-destructive/30 hover:border-destructive/50 bg-destructive/5 hover:bg-destructive/10",
          label: "Supabase Offline",
        };
      default:
        return {
          dot: "bg-muted-foreground animate-pulse",
          text: "text-muted-foreground",
          border: "border-border/60 bg-muted/20",
          label: "Connecting...",
        };
    }
  };

  const color = getStatusColor();

  if (variant === "footer") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          "inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono transition-all border cursor-pointer lossless-press",
          color.border,
          color.text,
          className,
        )}
        title="Click to view full Supabase Diagnostics"
      >
        <span
          className={cn("h-1.5 w-1.5 rounded-full ring-2 shrink-0 transition-all", color.dot, {
            "animate-pulse": status === "healthy",
          })}
        />
        <Database className="h-2.5 w-2.5 opacity-75 shrink-0" />
        <span className="font-semibold">{color.label}</span>
        {showLatency && latencyMs > 0 && (
          <span className="opacity-75 font-normal">({latencyMs}ms)</span>
        )}
      </button>
    );
  }

  if (variant === "minimal") {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={handleClick}
              className={cn(
                "relative flex h-7 w-7 items-center justify-center rounded-lg border border-border/70 hover:border-primary/40 bg-card/60 transition-all cursor-pointer",
                className,
              )}
              aria-label="Supabase Status"
            >
              <Database className="h-3.5 w-3.5 text-muted-foreground" />
              <span
                className={cn(
                  "absolute top-1 right-1 h-1.5 w-1.5 rounded-full ring-1 ring-background",
                  color.dot,
                )}
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="text-xs max-w-xs">
            <p className="font-semibold">{color.label}</p>
            <p className="text-[10px] text-muted-foreground">{message}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={handleClick}
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-all cursor-pointer lossless-press select-none group",
              color.border,
              className,
            )}
          >
            <span
              className={cn("h-2 w-2 rounded-full ring-2 shrink-0 transition-all", color.dot, {
                "animate-pulse": status === "healthy",
              })}
            />
            <Database className="h-3 w-3 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
            <span className={cn("text-[11px] font-semibold", color.text)}>{color.label}</span>
            {showLatency && latencyMs > 0 && (
              <span className="text-[10px] text-muted-foreground/80 font-mono hidden sm:inline">
                {latencyMs}ms
              </span>
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" className="text-xs p-2.5 max-w-xs shadow-lg">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span>{color.label}</span>
              {latencyMs > 0 && <span className="font-mono text-[10px]">{latencyMs}ms</span>}
            </div>
            <p className="text-[11px] text-muted-foreground leading-snug">{message}</p>
            <p className="text-[10px] text-primary/80 font-medium pt-1 border-t border-border/50">
              Click to open complete diagnostic matrix
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
