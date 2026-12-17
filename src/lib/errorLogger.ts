import { getActiveUserId } from "@/lib/userPrivateState";

export interface ErrorLogItem {
  id: string;
  user_id?: string | null;
  user_email?: string | null;
  user_name?: string | null;
  error_message: string;
  error_code?: string | null;
  error_stack?: string | null;
  severity: "critical" | "error" | "warning" | "info";
  component_or_url?: string | null;
  status: "unresolved" | "investigating" | "resolved";
  created_at: string;
  resolved_at?: string | null;
  resolved_by?: string | null;
}

const ERROR_STORAGE_KEY = "atheneum_error_logs_buffer";

function getStoredErrorLogs(): ErrorLogItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ERROR_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ErrorLogItem[]) : [];
  } catch {
    return [];
  }
}

function saveStoredErrorLogs(logs: ErrorLogItem[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ERROR_STORAGE_KEY, JSON.stringify(logs.slice(0, 100)));
  } catch {
    // ignore
  }
}

let localErrorLogBuffer: ErrorLogItem[] = getStoredErrorLogs();

export function sanitizeErrorPayload(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/(["']?notes?["']?\s*[:=]\s*["'])(?:(?=(\\?))\2.)*?(["'])/gi, "$1[REDACTED_NOTE]$3")
    .replace(
      /(["']?content["']?\s*[:=]\s*["'])(?:(?=(\\?))\2.)*?(["'])/gi,
      "$1[REDACTED_CONTENT]$3",
    )
    .replace(
      /(["']?(?:password|refresh_?token|access_?token|client_?secret|service_?role_?key)["']?\s*[:=]\s*["'])(?:(?=(\\?))\2.)*?(["'])/gi,
      "$1[REDACTED_SECRET]$3",
    )
    .replace(/ya29\.[A-Za-z0-9\-_]+/g, "[REDACTED_GOOGLE_TOKEN]")
    .replace(/1\/\/[A-Za-z0-9\-_]+/g, "[REDACTED_GOOGLE_REFRESH]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_API_KEY]")
    .replace(/sk-[A-Za-z0-9\-_]{16,}/g, "[REDACTED_SECRET_KEY]")
    .replace(/eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g, "[REDACTED_JWT]")
    .replace(/(bearer\s+)[A-Za-z0-9._~+/=-]+/gi, "$1[REDACTED_TOKEN]");
}

export async function logUserError(params: {
  message: string;
  code?: string | null;
  stack?: string | null;
  severity?: "critical" | "error" | "warning" | "info";
  componentOrUrl?: string | null;
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
}): Promise<string> {
  const errorId = `err_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const currentUserId = params.userId ?? getActiveUserId();
  const currentUrl = typeof window !== "undefined" ? `${window.location.pathname}` : undefined;

  const errorEntry: ErrorLogItem = {
    id: errorId,
    user_id: currentUserId,
    user_email: null,
    user_name: null,
    error_message: sanitizeErrorPayload(params.message || "Unknown error").slice(0, 4990),
    error_code: params.code ? String(params.code).slice(0, 95) : null,
    error_stack: sanitizeErrorPayload(params.stack ? String(params.stack) : null).slice(0, 9990),
    severity: params.severity || "error",
    component_or_url:
      sanitizeErrorPayload(params.componentOrUrl || currentUrl || "").slice(0, 490) || null,
    status: "unresolved",
    created_at: new Date().toISOString(),
  };

  localErrorLogBuffer.unshift(errorEntry);
  if (localErrorLogBuffer.length > 200) {
    localErrorLogBuffer.pop();
  }
  saveStoredErrorLogs(localErrorLogBuffer);

  return errorId;
}

export async function fetchPlatformErrorLogs(maxCount = 100): Promise<ErrorLogItem[]> {
  const stored = getStoredErrorLogs();
  if (stored.length > 0) {
    localErrorLogBuffer = stored;
  }
  return [...localErrorLogBuffer].slice(0, maxCount);
}

export async function updateErrorLogStatus(
  errorId: string,
  status: "unresolved" | "investigating" | "resolved",
  adminUserId?: string,
): Promise<void> {
  const resolved_at = status === "resolved" ? new Date().toISOString() : null;
  const idx = localErrorLogBuffer.findIndex((e) => e.id === errorId);
  const existingItem = localErrorLogBuffer[idx];
  if (idx >= 0 && existingItem) {
    localErrorLogBuffer[idx] = {
      ...existingItem,
      status,
      resolved_at,
      resolved_by: adminUserId,
    };
    saveStoredErrorLogs(localErrorLogBuffer);
  }
}

export async function deleteErrorLog(errorId: string): Promise<void> {
  const idx = localErrorLogBuffer.findIndex((e) => e.id === errorId);
  if (idx >= 0) {
    localErrorLogBuffer.splice(idx, 1);
    saveStoredErrorLogs(localErrorLogBuffer);
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    if (
      event.filename &&
      (event.filename.includes("chrome-extension") || event.filename.includes("moz-extension"))
    ) {
      return;
    }
    void logUserError({
      message: event.message || "Unhandled Window Error",
      stack: event.error?.stack || `${event.filename}:${event.lineno}:${event.colno}`,
      severity: "error",
      componentOrUrl: window.location.pathname,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === "string"
          ? reason
          : "Unhandled Promise Rejection";

    if (msg.includes("websocket") || msg.includes("Failed to fetch dynamically imported module")) {
      return;
    }

    void logUserError({
      message: msg,
      stack: reason instanceof Error ? reason.stack : null,
      severity: "error",
      componentOrUrl: window.location.pathname,
    });
  });
}
