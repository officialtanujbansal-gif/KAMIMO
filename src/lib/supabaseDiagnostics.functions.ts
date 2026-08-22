import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface ServerSupabaseDiagnosticResult {
  hasServerUrl: boolean;
  hasServiceRoleKey: boolean;
  isPlaceholderUrl: boolean;
  isPlaceholderKey: boolean;
  urlHost: string;
  reachable: boolean;
  latencyMs: number;
  statusCode?: number;
  authEndpointStatus?: string;
  errorMessage?: string;
  timestamp: string;
}

export const checkServerSupabaseHealth = createServerFn({ method: "POST" }).handler(
  async (): Promise<ServerSupabaseDiagnosticResult> => {
    const start = performance.now();
    const SUPABASE_URL = process.env["SUPABASE_URL"] || process.env["VITE_SUPABASE_URL"] || "";
    const SUPABASE_SERVICE_ROLE_KEY =
      process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
      process.env["SUPABASE_PUBLISHABLE_KEY"] ||
      process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
      "";

    const isPlaceholderUrl =
      !SUPABASE_URL ||
      SUPABASE_URL.includes("placeholder.supabase.co") ||
      SUPABASE_URL.includes("example.com");

    const isPlaceholderKey =
      !SUPABASE_SERVICE_ROLE_KEY ||
      SUPABASE_SERVICE_ROLE_KEY.includes("placeholder") ||
      SUPABASE_SERVICE_ROLE_KEY.length < 20;

    let urlHost = "Not configured";
    try {
      if (SUPABASE_URL && !isPlaceholderUrl) {
        urlHost = new URL(SUPABASE_URL).host;
      } else if (isPlaceholderUrl) {
        urlHost = "placeholder.supabase.co (Fallback Mock)";
      }
    } catch {
      urlHost = SUPABASE_URL.slice(0, 30);
    }

    if (isPlaceholderUrl || isPlaceholderKey) {
      return {
        hasServerUrl: Boolean(SUPABASE_URL),
        hasServiceRoleKey: Boolean(SUPABASE_SERVICE_ROLE_KEY),
        isPlaceholderUrl,
        isPlaceholderKey,
        urlHost,
        reachable: false,
        latencyMs: 0,
        errorMessage: isPlaceholderUrl
          ? "SUPABASE_URL is using the fallback placeholder address."
          : "SUPABASE_SERVICE_ROLE_KEY is using a placeholder key.",
        timestamp: new Date().toISOString(),
      };
    }

    try {
      // Test server-side HTTP reachability to Supabase Auth health endpoint or root REST
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const healthRes = await fetch(`${SUPABASE_URL}/auth/v1/health`, {
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        signal: controller.signal,
      }).catch(async () => {
        // Fallback probe to rest root
        return fetch(`${SUPABASE_URL}/rest/v1/`, {
          headers: {
            apikey: SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          },
          signal: controller.signal,
        });
      });

      clearTimeout(timeoutId);
      const latencyMs = Math.round(performance.now() - start);

      if (healthRes.ok || healthRes.status === 200 || healthRes.status === 401) {
        return {
          hasServerUrl: true,
          hasServiceRoleKey: true,
          isPlaceholderUrl: false,
          isPlaceholderKey: false,
          urlHost,
          reachable: true,
          latencyMs,
          statusCode: healthRes.status,
          authEndpointStatus: healthRes.statusText || "OK",
          timestamp: new Date().toISOString(),
        };
      }

      return {
        hasServerUrl: true,
        hasServiceRoleKey: true,
        isPlaceholderUrl: false,
        isPlaceholderKey: false,
        urlHost,
        reachable: false,
        latencyMs,
        statusCode: healthRes.status,
        errorMessage: `HTTP response ${healthRes.status}: ${healthRes.statusText}`,
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      const latencyMs = Math.round(performance.now() - start);
      return {
        hasServerUrl: true,
        hasServiceRoleKey: true,
        isPlaceholderUrl: false,
        isPlaceholderKey: false,
        urlHost,
        reachable: false,
        latencyMs,
        errorMessage:
          err instanceof Error ? err.message : "Network timeout connecting to Supabase instance",
        timestamp: new Date().toISOString(),
      };
    }
  },
);
