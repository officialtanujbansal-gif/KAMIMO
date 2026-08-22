import { useState, useEffect } from "react";
import { Clock } from "lucide-react";

export function DigitalClock() {
  const [dateState, setDateState] = useState<{
    dayNumber: number;
    monthName: string;
    weekdayName: string;
    timeStr: string;
  } | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const dayNumber = now.getDate();
      const monthName = now.toLocaleDateString("en-US", { month: "long" }).toUpperCase();
      const weekdayName = now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase();
      const timeStr = now.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });

      setDateState({
        dayNumber,
        monthName,
        weekdayName,
        timeStr,
      });
    };

    updateTime();
    // Update every second or minute
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!dateState) return null;

  return (
    <div
      id="hero-digital-clock"
      className="relative overflow-hidden rounded-2xl bg-[#fdfcfb] dark:bg-[#1a1c1e] border border-[#e5e5e5] dark:border-[#2e3034] p-3 sm:p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] select-none w-full h-full flex flex-col justify-center"
    >
      {/* Decorative ambient subtle glow */}
      <div className="absolute -right-8 -top-8 w-28 h-28 bg-primary/5 rounded-full blur-2xl pointer-events-none" />

      <div className="relative flex items-center justify-between gap-2.5 sm:gap-3.5 min-w-0 w-full">
        {/* Giant Date Number */}
        <div className="relative flex items-center justify-center shrink-0 min-w-[2.5rem] xs:min-w-[3rem] sm:min-w-[3.5rem]">
          <span className="font-serif text-3xl xs:text-4xl sm:text-4xl md:text-5xl xl:text-6xl font-bold leading-none tracking-tighter text-primary/85 dark:text-primary/75 drop-shadow-xs select-none">
            {dateState.dayNumber}
          </span>
        </div>

        {/* Typographic Month, Time, and Weekday Stack */}
        <div className="flex flex-col justify-center items-start flex-1 min-w-0 pl-2.5 sm:pl-3 border-l border-[#e5e5e5] dark:border-[#2e3034] overflow-hidden">
          {/* Month in bold tracked uppercase */}
          <span className="font-sans font-extrabold text-xs sm:text-sm tracking-[0.14em] text-[#111827] dark:text-[#f9fafb] leading-tight truncate w-full">
            {dateState.monthName}
          </span>

          {/* Middle row: Accent hairline + live time badge */}
          <div className="flex items-center gap-1.5 sm:gap-2 my-1 w-full overflow-hidden">
            <span className="h-px w-3.5 sm:w-5 bg-[#d1d5db] dark:bg-[#4b5563] shrink-0" />
            <div className="flex items-center gap-1 font-mono text-[11px] sm:text-xs font-semibold tracking-tight text-[#374151] dark:text-[#d1d5db] truncate">
              <Clock className="h-3 w-3 text-primary shrink-0 stroke-[2.2]" />
              <span className="truncate">{dateState.timeStr}</span>
            </div>
          </div>

          {/* Weekday in bold wide-tracked uppercase */}
          <span className="font-sans font-black text-[10px] sm:text-xs tracking-[0.18em] text-[#1f2937] dark:text-[#e5e7eb] leading-tight truncate w-full">
            {dateState.weekdayName}
          </span>
        </div>
      </div>
    </div>
  );
}
