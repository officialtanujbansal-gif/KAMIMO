import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { fetchGoogleWorkspaceJson, WorkspaceAuthError } from "@/lib/workspaceAuth";
import { GoogleConnectCard } from "@/components/monitor/GoogleSignInCard";
import { cn } from "@/lib/utils";

type CalendarEvent = {
  id: string;
  summary?: string;
  location?: string;
  hangoutLink?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

function formatEventTime(ev: CalendarEvent): { dayLabel: string; timeLabel: string } {
  if (ev.start?.dateTime) {
    const start = new Date(ev.start.dateTime);
    const end = ev.end?.dateTime ? new Date(ev.end.dateTime) : null;
    const dayLabel = start.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const tStart = start.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    const tEnd = end
      ? end.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
      : "";
    return { dayLabel, timeLabel: tEnd ? `${tStart} – ${tEnd}` : tStart };
  }
  if (ev.start?.date) {
    const start = new Date(`${ev.start.date}T00:00:00`);
    return {
      dayLabel: start.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
      timeLabel: "All day",
    };
  }
  return { dayLabel: "Upcoming", timeLabel: "" };
}

export function MonitorCalendarTab({
  accessToken,
  onConnect,
  isConnecting,
  authError,
}: {
  accessToken: string | null;
  onConnect: () => void;
  isConnecting: boolean;
  authError?: string | null;
}) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        timeMin: new Date().toISOString(),
        maxResults: "20",
        singleEvents: "true",
        orderBy: "startTime",
      });
      const data = await fetchGoogleWorkspaceJson<{ items?: CalendarEvent[] }>(
        `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      );
      setEvents(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        setError("Your Google session expired. Please reconnect.");
      } else {
        setError(err instanceof Error ? err.message : "Could not load Google Calendar events.");
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (accessToken) {
      void loadEvents();
    }
  }, [accessToken, loadEvents]);

  if (!accessToken) {
    return (
      <GoogleConnectCard
        serviceName="Google Calendar"
        description="View your upcoming classes, study blocks, and exams right inside this desk monitor—with permission from your Google account."
        onConnect={onConnect}
        isConnecting={isConnecting}
        error={authError || error}
      />
    );
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col gap-3">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <CalendarDays className="h-4 w-4 text-indigo-300" />
          <span>Upcoming Events</span>
        </div>
        <div className="flex items-center gap-2">
          <ActionTooltip label={loading ? "Refreshing events…" : "Refresh Calendar events"}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              aria-label="Refresh calendar events"
              title={loading ? "Refreshing events…" : "Refresh Calendar events"}
              onClick={() => void loadEvents()}
              className="h-8 border-white/15 bg-white/5 text-white hover:bg-white/15 cursor-pointer"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </ActionTooltip>
          <a
            href="https://calendar.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-3 text-xs font-semibold text-white hover:bg-white/18 shrink-0"
          >
            <span>Full Calendar</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onConnect}
              className="underline font-semibold cursor-pointer"
            >
              Reconnect
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 holo-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
            <span>Loading your calendar…</span>
          </div>
        ) : events.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-300">
            No upcoming events found on your primary calendar.
          </div>
        ) : (
          events.map((ev) => {
            const { dayLabel, timeLabel } = formatEventTime(ev);
            return (
              <div
                key={ev.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 hover:border-indigo-300/45 hover:bg-white/[0.07] transition-all"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-indigo-500/20 border border-indigo-400/30 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-200">
                      {dayLabel}
                    </span>
                    {timeLabel && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-200">
                        <Clock className="h-3 w-3 text-slate-300" />
                        {timeLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-white leading-snug">
                    {ev.summary || "(Untitled event)"}
                  </p>
                  {ev.location && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-300">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {ev.hangoutLink && (
                    <a
                      href={ev.hangoutLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 text-[10.5px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <Video className="h-3 w-3" />
                      <span>Meet</span>
                    </a>
                  )}
                  {ev.htmlLink && (
                    <ActionTooltip label="Open event in Google Calendar">
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${ev.summary || "event"} in Google Calendar`}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </ActionTooltip>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
