import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

function formatTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function LiveHeaderClock({ className = "" }: { className?: string }) {
  const [timeText, setTimeText] = useState<string>("--:--");

  useEffect(() => {
    const update = () => setTimeText(formatTime(new Date()));
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-muted-foreground select-none whitespace-nowrap shrink-0 ${className}`}
      aria-label={`Current time ${timeText}`}
      title="Local time"
    >
      <Clock className="h-3.5 w-3.5 text-primary/90 shrink-0" aria-hidden="true" />
      <span>{timeText}</span>
    </span>
  );
}
