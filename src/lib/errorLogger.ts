import { supabase } from "@/integrations/supabase/client";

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

// In-memory fallback buffer for logs
let localErrorLogBuffer: ErrorLogItem[] = getStoredErrorLogs();

/**
 * Centrally log any user-facing or background errors into storage buffer
 */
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

  let currentUserId: string | null = null;
  let currentUserEmail: string | null = null;
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      currentUserId = data.session.user.id;
      currentUserEmail = data.session.user.email ?? null;
    }
  } catch {
    // ignore
  }

  const currentUrl =
    typeof window !== "undefined"
      ? `${window.location.pathname}${window.location.search}`
      : undefined;

  const errorEntry: ErrorLogItem = {
    id: errorId,
    user_id: params.userId ?? currentUserId,
    user_email: params.userEmail ?? currentUserEmail,
    user_name: params.userName ?? null,
    error_message: (params.message || "Unknown error").slice(0, 4990),
    error_code: params.code ? String(params.code).slice(0, 95) : null,
    error_stack: params.stack ? String(params.stack).slice(0, 9990) : null,
    severity: params.severity || "error",
    component_or_url: (params.componentOrUrl || currentUrl || null)?.slice(0, 490) ?? null,
    status: "unresolved",
    created_at: new Date().toISOString(),
  };

  // Push to local buffer
  localErrorLogBuffer.unshift(errorEntry);
  if (localErrorLogBuffer.length > 200) {
    localErrorLogBuffer.pop();
  }
  saveStoredErrorLogs(localErrorLogBuffer);

  return errorId;
}

/**
 * Fetch error logs for Administrator Console
 */
export async function fetchPlatformErrorLogs(maxCount = 100): Promise<ErrorLogItem[]> {
  const stored = getStoredErrorLogs();
  if (stored.length > 0) {
    localErrorLogBuffer = stored;
  }
  return [...localErrorLogBuffer].slice(0, maxCount);
}

/**
 * Update error log resolution status
 */
export async function updateErrorLogStatus(
  errorId: string,
  status: "unresolved" | "investigating" | "resolved",
  adminUserId?: string,
): Promise<void> {
  const resolved_at = status === "resolved" ? new Date().toISOString() : null;

  // Update local buffer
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

/**
 * Delete an individual error log
 */
export async function deleteErrorLog(errorId: string): Promise<void> {
  const idx = localErrorLogBuffer.findIndex((e) => e.id === errorId);
  if (idx >= 0) {
    localErrorLogBuffer.splice(idx, 1);
    saveStoredErrorLogs(localErrorLogBuffer);
  }
}

// Global browser window exception listener setup
if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    // Avoid noisy browser extension errors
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

    // Filter benign websocket notices in dev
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
