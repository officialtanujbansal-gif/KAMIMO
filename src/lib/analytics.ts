// Privacy-Friendly Analytics
// Tracks only anonymous page views and high-level product milestone events.
// STRICT PRIVACY GUARANTEE: Never logs note text, document content, or personal identifiers.

export type AnalyticsConsentState = "granted" | "denied" | "undecided";

const CONSENT_STORAGE_KEY = "atheneum_analytics_consent";
const EVENTS_STORAGE_KEY = "atheneum_anon_events";

export function getAnalyticsConsent(): AnalyticsConsentState {
  if (typeof window === "undefined") return "undecided";
  try {
    const val = localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === "granted" || val === "denied") return val;
    return "undecided";
  } catch {
    return "undecided";
  }
}

export function setAnalyticsConsent(consent: "granted" | "denied"): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, consent);
    window.dispatchEvent(new CustomEvent("atheneum_consent_changed", { detail: consent }));
  } catch {
    // ignore local storage errors
  }
}

export type SafeEventName =
  | "page_view"
  | "user_signup"
  | "user_signin"
  | "create_subject"
  | "add_material"
  | "resume_video"
  | "mark_watched"
  | "ask_ai_tutor"
  | "export_data"
  | "theme_change";

export interface SafeEventPayload {
  route?: string;
  subject_count?: number;
  material_kind?: string;
  duration_bucket?: string;
  theme?: string;
  source?: string;
}

export function trackEvent(name: SafeEventName, payload?: SafeEventPayload): void {
  if (typeof window === "undefined") return;

  const consent = getAnalyticsConsent();
  if (consent !== "granted") {
    // Analytics disabled or undecided; do not record
    return;
  }

  try {
    const sanitizedPayload: SafeEventPayload = {};
    if (payload?.route) sanitizedPayload.route = payload.route.slice(0, 100);
    if (payload?.material_kind) sanitizedPayload.material_kind = payload.material_kind;
    if (payload?.duration_bucket) sanitizedPayload.duration_bucket = payload.duration_bucket;
    if (payload?.theme) sanitizedPayload.theme = payload.theme;
    if (payload?.source) sanitizedPayload.source = payload.source;

    const eventRecord = {
      event: name,
      timestamp: new Date().toISOString(),
      properties: sanitizedPayload,
    };

    // Store recent local anonymized telemetry for diagnostic review
    const raw = localStorage.getItem(EVENTS_STORAGE_KEY);
    const existing = raw ? JSON.parse(raw) : [];
    existing.push(eventRecord);
    // Keep at most 100 events
    if (existing.length > 100) existing.shift();
    localStorage.setItem(EVENTS_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // silent failure for analytics
  }
}

export function trackPageView(path: string): void {
  trackEvent("page_view", { route: path });
}
