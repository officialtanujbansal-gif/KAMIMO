import { supabase } from "@/integrations/supabase/client";
import { getActiveUserId } from "@/lib/userPrivateState";
import {
  checkServerSupabaseHealth,
  type ServerSupabaseDiagnosticResult,
} from "@/lib/supabaseDiagnostics.functions";

export type DiagnosticStatus = "healthy" | "degraded" | "disconnected" | "placeholder" | "pending";

export interface DiagnosticCheckItem {
  id: string;
  name: string;
  category: "config" | "auth" | "database" | "network" | "server";
  status: "success" | "warning" | "error" | "pending";
  message: string;
  latencyMs?: number | undefined;
  details?: Record<string, unknown> | string | ServerSupabaseDiagnosticResult | undefined;
}

export interface TableProbeResult {
  name: string;
  status: "accessible" | "empty" | "permission_denied" | "missing_table" | "error";
  rowCount?: number | undefined;
  latencyMs: number;
  error?: string | undefined;
}

export interface SupabaseFullDiagnosticReport {
  timestamp: string;
  overallStatus: DiagnosticStatus;
  headline: string;
  summary: string;
  averageLatencyMs: number;
  config: {
    url: string;
    urlMasked: string;
    isPlaceholderUrl: boolean;
    publishableKeyMasked: string;
    isPlaceholderKey: boolean;
    keyType: "opaque_publishable" | "jwt_anon" | "placeholder" | "missing";
  };
  auth: {
    hasActiveSession: boolean;
    userId: string | null;
    email: string | null;
    role?: string | undefined;
    provider?: string | undefined;
    tokenExpiry?: string | null | undefined;
    isolatedClientId: string;
  };
  checks: DiagnosticCheckItem[];
  tables: TableProbeResult[];
  serverHealth?: ServerSupabaseDiagnosticResult | undefined;
}

function getEnv(key: string): string | undefined {
  if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key];
  }
  if (typeof process !== "undefined" && process.env && process.env[key]) {
    return process.env[key];
  }
  return undefined;
}

/**
 * Mask sensitive URL / keys for safe display in diagnostics
 */
export function maskUrl(url: string): string {
  if (!url) return "Not configured";
  try {
    const parsed = new URL(url);
    const parts = parsed.hostname.split(".");
    if (parts.length > 2 && parts[0]) {
      return `https://${parts[0].slice(0, 4)}***.${parts.slice(1).join(".")}`;
    }
    return `https://${parsed.hostname}`;
  } catch {
    return url.slice(0, 8) + "***";
  }
}

export function maskKey(key: string): string {
  if (!key) return "Not provided";
  if (key.startsWith("sb_publishable_")) {
    return `sb_publishable_***${key.slice(-6)}`;
  }
  if (key.startsWith("sb_secret_")) {
    return `sb_secret_***${key.slice(-6)}`;
  }
  if (key.length > 15) {
    return `${key.slice(0, 10)}...${key.slice(-6)}`;
  }
  return "***";
}

/**
 * Fast lightweight connectivity check for header/footer status indicators.
 */
export async function checkSupabaseQuickStatus(): Promise<{
  status: DiagnosticStatus;
  latencyMs: number;
  message: string;
}> {
  const url = getEnv("VITE_SUPABASE_URL") || getEnv("SUPABASE_URL") || "";
  const key = getEnv("VITE_SUPABASE_PUBLISHABLE_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY") || "";

  const isPlaceholder =
    !url ||
    url.includes("placeholder.supabase.co") ||
    !key ||
    key.includes("placeholder") ||
    key.length < 20;

  if (isPlaceholder) {
    return {
      status: "placeholder",
      latencyMs: 0,
      message: "Using local mock configuration. Connect Supabase credentials in Settings.",
    };
  }

  const start = performance.now();
  try {
    const { error } = await supabase.auth.getSession();
    const latency = Math.round(performance.now() - start);

    if (error) {
      return {
        status: "degraded",
        latencyMs: latency,
        message: `Auth handshake response: ${error.message}`,
      };
    }

    return {
      status: latency > 1200 ? "degraded" : "healthy",
      latencyMs: latency,
      message: `Connected (${latency}ms roundtrip)`,
    };
  } catch (err: unknown) {
    const latency = Math.round(performance.now() - start);
    return {
      status: "disconnected",
      latencyMs: latency,
      message: err instanceof Error ? err.message : "Failed to reach Supabase endpoint",
    };
  }
}

/**
 * Comprehensive full-suite diagnostic probe
 */
export async function runSupabaseFullDiagnostics(): Promise<SupabaseFullDiagnosticReport> {
  const checks: DiagnosticCheckItem[] = [];
  const tableResults: TableProbeResult[] = [];
  const latencies: number[] = [];

  const rawUrl = getEnv("VITE_SUPABASE_URL") || getEnv("SUPABASE_URL") || "";
  const rawKey =
    getEnv("VITE_SUPABASE_PUBLISHABLE_KEY") || getEnv("SUPABASE_PUBLISHABLE_KEY") || "";

  const isPlaceholderUrl =
    !rawUrl || rawUrl.includes("placeholder.supabase.co") || rawUrl.includes("example.com");
  const isPlaceholderKey = !rawKey || rawKey.includes("placeholder") || rawKey.length < 20;

  let keyType: "opaque_publishable" | "jwt_anon" | "placeholder" | "missing" = "missing";
  if (!rawKey) keyType = "missing";
  else if (isPlaceholderKey) keyType = "placeholder";
  else if (rawKey.startsWith("sb_publishable_")) keyType = "opaque_publishable";
  else keyType = "jwt_anon";

  // Check 1: Environment Configuration
  if (!rawUrl || isPlaceholderUrl) {
    checks.push({
      id: "config-url",
      name: "Supabase Project URL",
      category: "config",
      status: isPlaceholderUrl ? "warning" : "error",
      message: isPlaceholderUrl
        ? "Configured with default local placeholder (https://placeholder.supabase.co)."
        : "Missing SUPABASE_URL environment variable.",
      details: "Set VITE_SUPABASE_URL in your app settings to link your live Supabase project.",
    });
  } else {
    checks.push({
      id: "config-url",
      name: "Supabase Project URL",
      category: "config",
      status: "success",
      message: `Configured: ${maskUrl(rawUrl)}`,
      details: rawUrl,
    });
  }

  // Check 2: API Keys
  if (!rawKey || isPlaceholderKey) {
    checks.push({
      id: "config-key",
      name: "Publishable / Anon API Key",
      category: "config",
      status: isPlaceholderKey ? "warning" : "error",
      message: isPlaceholderKey
        ? "Using placeholder API key. Cloud sync will operate in safe local fallback mode."
        : "Missing SUPABASE_PUBLISHABLE_KEY.",
      details: "Set VITE_SUPABASE_PUBLISHABLE_KEY in Settings to enable live synchronization.",
    });
  } else {
    checks.push({
      id: "config-key",
      name: "Publishable / Anon API Key",
      category: "config",
      status: "success",
      message: `Valid format (${keyType === "opaque_publishable" ? "Modern Publishable Key" : "Standard JWT Anon Key"}): ${maskKey(rawKey)}`,
    });
  }

  // Check 3: Auth API Reachability
  let authData: SupabaseFullDiagnosticReport["auth"] = {
    hasActiveSession: false,
    userId: null,
    email: null,
    tokenExpiry: null,
    isolatedClientId: getActiveUserId(),
  };

  const authStart = performance.now();
  try {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const authLatency = Math.round(performance.now() - authStart);
    latencies.push(authLatency);

    if (sessionErr) {
      checks.push({
        id: "auth-session",
        name: "Supabase Auth Subsystem",
        category: "auth",
        status: isPlaceholderUrl ? "warning" : "error",
        message: `Auth verification returned: ${sessionErr.message}`,
        latencyMs: authLatency,
      });
    } else {
      const session = sessionData?.session;
      const user = session?.user;
      authData = {
        hasActiveSession: Boolean(session && user),
        userId: user?.id || null,
        email: user?.email || null,
        role: user?.role || (user?.app_metadata?.["role"] as string) || "authenticated",
        provider: (user?.app_metadata?.["provider"] as string) || "email",
        tokenExpiry: session?.expires_at
          ? new Date(session.expires_at * 1000).toLocaleTimeString()
          : null,
        isolatedClientId: getActiveUserId(),
      };

      checks.push({
        id: "auth-session",
        name: "Supabase Auth Subsystem",
        category: "auth",
        status: "success",
        message: session
          ? `Authenticated as ${user?.email || user?.id?.slice(0, 8)} (${authLatency}ms)`
          : `Auth gateway responsive; guest session active (${authLatency}ms)`,
        latencyMs: authLatency,
      });
    }
  } catch (err: unknown) {
    const authLatency = Math.round(performance.now() - authStart);
    checks.push({
      id: "auth-session",
      name: "Supabase Auth Subsystem",
      category: "auth",
      status: isPlaceholderUrl ? "warning" : "error",
      message: err instanceof Error ? err.message : "Failed to reach Auth gateway",
      latencyMs: authLatency,
    });
  }

  // Check 4: Probe Core Database Tables (PostgREST)
  const coreTables = [
    "profiles",
    "subjects",
    "materials",
    "documents",
    "notifications",
    "shared_subjects",
  ] as const;

  type TableProbeClient = {
    from: (t: string) => {
      select: (
        columns: string,
        options: { count: "exact"; head: boolean },
      ) => Promise<{
        data: unknown;
        error: { code?: string; message?: string } | null;
        count: number | null;
      }>;
    };
  };

  for (const table of coreTables) {
    const tStart = performance.now();
    try {
      const { data, error, count } = await (supabase as unknown as TableProbeClient)
        .from(table)
        .select("*", { count: "exact", head: true });

      const tLatency = Math.round(performance.now() - tStart);
      latencies.push(tLatency);

      if (error) {
        let status: TableProbeResult["status"] = "error";
        if (error.code === "42P01" || error.message?.includes("does not exist")) {
          status = "missing_table";
        } else if (error.code === "42501" || error.message?.includes("row-level security")) {
          status = "permission_denied";
        }

        tableResults.push({
          name: table,
          status,
          latencyMs: tLatency,
          error: error.message,
        });

        checks.push({
          id: `table-${table}`,
          name: `Table: ${table}`,
          category: "database",
          status: isPlaceholderUrl ? "warning" : "error",
          message: `PostgREST error: ${error.message}`,
          latencyMs: tLatency,
        });
      } else {
        tableResults.push({
          name: table,
          status: "accessible",
          rowCount: count ?? 0,
          latencyMs: tLatency,
        });

        checks.push({
          id: `table-${table}`,
          name: `Table: ${table}`,
          category: "database",
          status: "success",
          message: `Accessible (${count !== null ? `${count} rows, ` : ""}${tLatency}ms)`,
          latencyMs: tLatency,
        });
      }
    } catch (err: unknown) {
      const tLatency = Math.round(performance.now() - tStart);
      tableResults.push({
        name: table,
        status: "error",
        latencyMs: tLatency,
        error: err instanceof Error ? err.message : "Network probe failed",
      });

      checks.push({
        id: `table-${table}`,
        name: `Table: ${table}`,
        category: "database",
        status: isPlaceholderUrl ? "warning" : "error",
        message: err instanceof Error ? err.message : "Network probe failed",
        latencyMs: tLatency,
      });
    }
  }

  // Check 5: Server-Side Health & Service Role
  let serverHealth: ServerSupabaseDiagnosticResult | undefined;
  try {
    serverHealth = await checkServerSupabaseHealth();
    if (serverHealth) {
      checks.push({
        id: "server-health",
        name: "Server-Side Supabase Service",
        category: "server",
        status: serverHealth.reachable
          ? "success"
          : serverHealth.isPlaceholderUrl
            ? "warning"
            : "error",
        message: serverHealth.reachable
          ? `Server backend connected (${serverHealth.latencyMs}ms, Host: ${serverHealth.urlHost})`
          : serverHealth.errorMessage || "Server-side Supabase client could not reach endpoint",
        latencyMs: serverHealth.latencyMs,
        details: serverHealth,
      });
    }
  } catch (err: unknown) {
    checks.push({
      id: "server-health",
      name: "Server-Side Supabase Service",
      category: "server",
      status: "warning",
      message:
        err instanceof Error
          ? `Server check note: ${err.message}`
          : "Server-side check bypassed in client-only mode",
    });
  }

  // Calculate Average Latency
  const validLatencies = latencies.filter((l) => l > 0);
  const averageLatencyMs =
    validLatencies.length > 0
      ? Math.round(validLatencies.reduce((a, b) => a + b, 0) / validLatencies.length)
      : 0;

  // Determine Overall Status
  let overallStatus: DiagnosticStatus = "healthy";
  let headline = "Supabase Database Connected & Operational";
  let summary = `All database tables, authentication endpoints, and API gateways are responsive (average latency: ${averageLatencyMs}ms).`;

  if (isPlaceholderUrl || isPlaceholderKey) {
    overallStatus = "placeholder";
    headline = "Operating with Local Fallback Mock";
    summary =
      "The app is currently using safe local storage fallbacks because live Supabase project credentials are not yet configured. All features remain operational.";
  } else {
    const errorCount = checks.filter((c) => c.status === "error").length;
    const warningCount = checks.filter((c) => c.status === "warning").length;

    if (errorCount > 0) {
      overallStatus = "disconnected";
      headline = "Supabase Connection Disrupted";
      summary = `${errorCount} diagnostic probe(s) failed. Check your Supabase project status, API keys, or network connectivity.`;
    } else if (warningCount > 0 || averageLatencyMs > 1200) {
      overallStatus = "degraded";
      headline = "Supabase Connected with Degraded Performance";
      summary =
        averageLatencyMs > 1200
          ? `Higher than usual latency detected (${averageLatencyMs}ms). Requests are completing slowly.`
          : "Some non-critical checks returned warnings. Core database functionality is accessible.";
    }
  }

  return {
    timestamp: new Date().toISOString(),
    overallStatus,
    headline,
    summary,
    averageLatencyMs,
    config: {
      url: rawUrl,
      urlMasked: maskUrl(rawUrl),
      isPlaceholderUrl,
      publishableKeyMasked: maskKey(rawKey),
      isPlaceholderKey,
      keyType,
    },
    auth: authData,
    checks,
    tables: tableResults,
    serverHealth,
  };
}

/**
 * Format report into a markdown string for sharing/copying
 */
export function generateDiagnosticMarkdown(report: SupabaseFullDiagnosticReport): string {
  const lines: string[] = [
    `# Atheneum Supabase Diagnostic Report`,
    `**Timestamp:** ${report.timestamp}`,
    `**Overall Status:** ${report.overallStatus.toUpperCase()}`,
    `**Headline:** ${report.headline}`,
    `**Average Latency:** ${report.averageLatencyMs} ms`,
    ``,
    `## Configuration`,
    `- **Supabase URL:** ${report.config.urlMasked} ${report.config.isPlaceholderUrl ? "(Placeholder)" : "(Configured)"}`,
    `- **API Key Type:** ${report.config.keyType}`,
    `- **API Key:** ${report.config.publishableKeyMasked}`,
    ``,
    `## Auth & User Scope`,
    `- **Active Session:** ${report.auth.hasActiveSession ? "Yes" : "No (Guest/Anonymous)"}`,
    `- **User ID:** \`${report.auth.userId || "None"}\``,
    `- **Email:** ${report.auth.email || "N/A"}`,
    `- **Isolated Client Scope:** \`${report.auth.isolatedClientId}\``,
    ``,
    `## Database Tables Probe`,
    ...report.tables.map(
      (t) =>
        `- **${t.name}**: ${t.status.toUpperCase()} (${t.latencyMs}ms)${t.rowCount !== undefined ? ` - ${t.rowCount} rows` : ""}${t.error ? ` [Error: ${t.error}]` : ""}`,
    ),
    ``,
    `## Diagnostic Probes`,
    ...report.checks.map(
      (c) =>
        `- [${c.status.toUpperCase()}] **${c.name}** (${c.category}): ${c.message}${c.latencyMs ? ` (${c.latencyMs}ms)` : ""}`,
    ),
  ];

  return lines.join("\n");
}
