import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, Mail, RefreshCw, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { fetchGoogleWorkspaceJson, WorkspaceAuthError } from "@/lib/workspaceAuth";
import { GoogleConnectCard } from "@/components/monitor/GoogleSignInCard";
import { cn } from "@/lib/utils";

type GmailMessageSummary = {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread: boolean;
  bodyText: string;
};

type GmailApiMessage = {
  id: string;
  snippet?: string;
  labelIds?: string[];
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
    mimeType?: string;
    body?: { data?: string };
    parts?: Array<{
      mimeType?: string;
      body?: { data?: string };
      parts?: Array<{ mimeType?: string; body?: { data?: string } }>;
    }>;
  };
};

function getHeader(msg: GmailApiMessage, name: string): string {
  const found = msg.payload?.headers?.find(
    (h) => (h.name || "").toLowerCase() === name.toLowerCase(),
  );
  return found?.value || "";
}

function decodeBase64Url(encoded?: string): string {
  if (!encoded) return "";
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

function extractPlainText(msg: GmailApiMessage): string {
  const payload = msg.payload;
  if (!payload) return msg.snippet || "";
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  for (const part of payload.parts ?? []) {
    if (part.mimeType === "text/plain" && part.body?.data) {
      return decodeBase64Url(part.body.data);
    }
    for (const nested of part.parts ?? []) {
      if (nested.mimeType === "text/plain" && nested.body?.data) {
        return decodeBase64Url(nested.body.data);
      }
    }
  }
  return msg.snippet || "";
}

export function MonitorGmailTab({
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
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GmailMessageSummary | null>(null);

  const loadInbox = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchGoogleWorkspaceJson<{ messages?: Array<{ id: string }> }>(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=12&labelIds=INBOX",
      );
      const ids = (list.messages ?? []).slice(0, 12).map((m) => m.id);
      if (ids.length === 0) {
        setMessages([]);
        return;
      }

      const details = await Promise.all(
        ids.map((id) =>
          fetchGoogleWorkspaceJson<GmailApiMessage>(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`,
          ),
        ),
      );

      setMessages(
        details.map((d) => ({
          id: d.id,
          subject: getHeader(d, "Subject") || "(No subject)",
          from: getHeader(d, "From") || "Unknown sender",
          date: getHeader(d, "Date"),
          snippet: d.snippet || "",
          unread: Boolean(d.labelIds?.includes("UNREAD")),
          bodyText: extractPlainText(d),
        })),
      );
    } catch (err) {
      if (err instanceof WorkspaceAuthError && err.status === 401) {
        setError("Your Google session expired. Please reconnect.");
      } else {
        setError(err instanceof Error ? err.message : "Could not load Gmail messages.");
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (accessToken) {
      void loadInbox();
    }
  }, [accessToken, loadInbox]);

  if (!accessToken) {
    return (
      <GoogleConnectCard
        serviceName="Gmail"
        description="Read your latest inbox emails right inside the study monitor—strictly read-only and with permission from your Google account."
        onConnect={onConnect}
        isConnecting={isConnecting}
        error={authError || error}
      />
    );
  }

  if (selected) {
    return (
      <div className="flex h-full min-h-[360px] flex-col gap-3">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Inbox</span>
          </button>
          <a
            href={`https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(selected.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/18 shrink-0"
          >
            <span>Open Full View</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-white/12 bg-black/35 p-4 space-y-3 holo-scrollbar">
          <div className="space-y-1 border-b border-white/10 pb-3">
            <h3 className="text-base font-bold text-white leading-snug">{selected.subject}</h3>
            <p className="text-xs text-slate-300">{selected.from}</p>
            {selected.date && (
              <p className="font-mono text-[10px] text-slate-300">{selected.date}</p>
            )}
          </div>
          <p className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-slate-200">
            {selected.bodyText || selected.snippet || "No plain-text preview available."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col gap-3">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Mail className="h-4 w-4 text-rose-300" />
          <span>Recent Inbox</span>
        </div>
        <div className="flex items-center gap-2">
          <ActionTooltip label={loading ? "Refreshing inbox…" : "Refresh Gmail inbox"}>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              aria-label="Refresh Gmail inbox"
              title={loading ? "Refreshing inbox…" : "Refresh Gmail inbox"}
              onClick={() => void loadInbox()}
              className="h-8 border-white/15 bg-white/5 text-white hover:bg-white/15 cursor-pointer"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            </Button>
          </ActionTooltip>
          <a
            href="https://mail.google.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-3 text-xs font-semibold text-white hover:bg-white/18 shrink-0"
          >
            <span>Full Gmail</span>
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
              onClick={() => void loadInbox()}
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

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 holo-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-rose-300" />
            <span>Loading your inbox…</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-300">Your inbox is empty.</div>
        ) : (
          messages.map((msg) => (
            <button
              key={msg.id}
              type="button"
              onClick={() => setSelected(msg)}
              className={cn(
                "w-full text-left rounded-xl border p-3 transition-all cursor-pointer",
                msg.unread
                  ? "border-rose-400/40 bg-rose-500/[0.08] hover:bg-rose-500/[0.14]"
                  : "border-white/10 bg-white/[0.03] hover:bg-white/[0.08]",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-bold text-white flex items-center gap-1.5">
                  {msg.unread && <span className="h-1.5 w-1.5 rounded-full bg-rose-400 shrink-0" />}
                  <span className="truncate">{msg.subject}</span>
                </p>
                {msg.date && (
                  <span className="font-mono text-[9.5px] text-slate-300 shrink-0">
                    {new Date(msg.date).toLocaleDateString()}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-200 mt-0.5">{msg.from}</p>
              <p className="line-clamp-1 text-[11px] text-slate-300 mt-0.5">{msg.snippet}</p>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
