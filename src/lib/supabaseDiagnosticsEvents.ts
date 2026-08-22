export const OPEN_SUPABASE_DIAGNOSTICS_EVENT = "atheneum:open-supabase-diagnostics";

/**
 * Global helper to trigger the Supabase Diagnostic Dialog from anywhere in the application.
 */
export function openSupabaseDiagnostics() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_SUPABASE_DIAGNOSTICS_EVENT));
  }
}
