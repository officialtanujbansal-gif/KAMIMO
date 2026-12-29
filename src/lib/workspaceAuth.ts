import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";

/**
 * Combined OAuth scopes matching the applet's configured Google Workspace OAuth client.
 * Preserves existing `drive.file` scope alongside read-only Drive/Docs, Calendar, Gmail,
 * and basic Google profile/email info.
 */
export const WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/userinfo.profile",
  "https://www.googleapis.com/auth/userinfo.email",
] as const;

// In-memory ONLY access token cache (never stored in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let tokenExpiresAt = 0;
let listenerInitialized = false;

export type WorkspaceProfile = {
  displayName: string;
  email: string;
  photoURL: string | null;
};

const tokenSubscribers = new Set<(token: string | null, user: User | null) => void>();

function notifySubscribers(token: string | null, user: User | null) {
  tokenSubscribers.forEach((fn) => fn(token, user));
}

function ensureAuthListener() {
  if (listenerInitialized || typeof window === "undefined") return;
  listenerInitialized = true;
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      tokenExpiresAt = 0;
      notifySubscribers(null, null);
    } else {
      notifySubscribers(getWorkspaceAccessToken(), user);
    }
  });
}

export function subscribeWorkspaceAuth(
  cb: (token: string | null, user: User | null) => void,
): () => void {
  ensureAuthListener();
  tokenSubscribers.add(cb);
  cb(getWorkspaceAccessToken(), auth.currentUser);
  return () => {
    tokenSubscribers.delete(cb);
  };
}

export function getWorkspaceAccessToken(): string | null {
  if (!cachedAccessToken) return null;
  if (tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) {
    cachedAccessToken = null;
    tokenExpiresAt = 0;
    return null;
  }
  return cachedAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  notifySubscribers(null, auth.currentUser);
}

/**
 * Triggers interactive Google Sign-In popup requesting the configured Workspace scopes.
 * Reuses the existing Firebase Auth instance and keeps the access token strictly in memory.
 */
export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  ensureAuthListener();
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: "select_account" });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error("Could not retrieve a Google access token. Please try signing in again.");
  }

  cachedAccessToken = credential.accessToken;
  // Google OAuth access tokens typically live ~55–60 min.
  tokenExpiresAt = Date.now() + 50 * 60 * 1000;
  notifySubscribers(cachedAccessToken, result.user);
  return { user: result.user, accessToken: cachedAccessToken };
}

export function getCurrentGoogleProfile(user: User | null): WorkspaceProfile | null {
  if (!user) return null;
  return {
    displayName: user.displayName || user.email?.split("@")[0] || "Google User",
    email: user.email || "",
    photoURL: user.photoURL || null,
  };
}

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "WorkspaceAuthError";
    this.status = status;
  }
}

const WORKSPACE_FETCH_TIMEOUT_MS = 15_000;

export async function fetchGoogleWorkspaceJson<T>(url: string): Promise<T> {
  const token = getWorkspaceAccessToken();
  if (!token) {
    throw new WorkspaceAuthError("Connect your Google account to load live data.", 401);
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), WORKSPACE_FETCH_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: controller.signal,
    });
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") {
      throw new WorkspaceAuthError("Request timed out while contacting Google. Please retry.", 408);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceAuthError("Your Google session expired. Please reconnect.", 401);
  }

  if (!res.ok) {
    let detail = `Google API error (${res.status})`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) detail = body.error.message;
    } catch {
      // ignore json parse error
    }
    throw new WorkspaceAuthError(detail, res.status);
  }

  return (await res.json()) as T;
}
