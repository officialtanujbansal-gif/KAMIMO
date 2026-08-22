import { supabase } from "@/integrations/supabase/client";
import { setActiveUserId } from "@/lib/userPrivateState";

export interface ScholarAccount {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  passwordHash?: string;
  isAnonymous?: boolean;
  provider?: "email" | "google" | "guest";
  created_at: string;
  last_sign_in_at: string;
}

export const LOCAL_SCHOLAR_SESSION_KEY = "atheneum_scholar_session";
export const LOCAL_SCHOLAR_ACCOUNTS_KEY = "atheneum_scholar_accounts";
export const GUEST_SESSION_KEY = "atheneum_guest_session";

export const AUTH_STATE_CHANGE_EVENT = "atheneum:auth:state-change";

function getEnvVar(key: string): string | undefined {
  if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env[key]) {
    return import.meta.env[key];
  }
  if (typeof process !== "undefined" && process.env && process.env[key]) {
    return process.env[key];
  }
  return undefined;
}

/**
 * Determines whether the current environment has a real, reachable Supabase endpoint
 * or is using local placeholder credentials.
 */
export function isSupabaseConfigured(): boolean {
  const url = getEnvVar("VITE_SUPABASE_URL") || getEnvVar("SUPABASE_URL") || "";
  const key =
    getEnvVar("VITE_SUPABASE_PUBLISHABLE_KEY") || getEnvVar("SUPABASE_PUBLISHABLE_KEY") || "";

  if (!url || url.includes("placeholder.supabase.co") || url.includes("example.com")) {
    return false;
  }
  if (!key || key.includes("placeholder") || key.length < 20) {
    return false;
  }
  return true;
}

/**
 * Check if an error was caused by a network fetch failure (e.g. DNS failure, CORS, offline, or invalid URL)
 */
export function isFetchNetworkError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof TypeError && err.message.toLowerCase().includes("failed to fetch")) {
    return true;
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("failed to fetch") ||
      msg.includes("network error") ||
      msg.includes("networkrequestfailed") ||
      msg.includes("load failed") ||
      msg.includes("enotfound") ||
      msg.includes("connection refused")
    );
  }
  return false;
}

/**
 * Read all stored local scholar accounts
 */
export function getLocalScholarAccounts(): Record<string, ScholarAccount> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(LOCAL_SCHOLAR_ACCOUNTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ScholarAccount>;
  } catch {
    return {};
  }
}

/**
 * Save or update a local scholar account
 */
export function saveLocalScholarAccount(account: ScholarAccount): void {
  if (typeof window === "undefined") return;
  try {
    const accounts = getLocalScholarAccounts();
    accounts[account.email.toLowerCase()] = account;
    localStorage.setItem(LOCAL_SCHOLAR_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.warn("[AuthVault] Failed to save local scholar account:", err);
  }
}

/**
 * Read the active local scholar session
 */
export function getActiveLocalSession(): ScholarAccount | null {
  if (typeof window === "undefined") return null;
  try {
    // 1. Check primary scholar session
    const scholarRaw = localStorage.getItem(LOCAL_SCHOLAR_SESSION_KEY);
    if (scholarRaw) {
      const parsed = JSON.parse(scholarRaw) as ScholarAccount;
      if (parsed?.id) return parsed;
    }

    // 2. Check guest session
    const guestRaw = localStorage.getItem(GUEST_SESSION_KEY);
    if (guestRaw) {
      const parsed = JSON.parse(guestRaw) as ScholarAccount;
      if (parsed?.id) return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Set the active local scholar session and notify the system
 */
export function setActiveLocalSession(account: ScholarAccount | null): void {
  if (typeof window === "undefined") return;
  try {
    if (account) {
      localStorage.setItem(LOCAL_SCHOLAR_SESSION_KEY, JSON.stringify(account));
      localStorage.removeItem(GUEST_SESSION_KEY);
      setActiveUserId(account.id);
    } else {
      localStorage.removeItem(LOCAL_SCHOLAR_SESSION_KEY);
      localStorage.removeItem(GUEST_SESSION_KEY);
      setActiveUserId(null);
    }
  } catch (err) {
    console.warn("[AuthVault] Session update note:", err);
  }

  // Dispatch auth state change event
  window.dispatchEvent(
    new CustomEvent(AUTH_STATE_CHANGE_EVENT, {
      detail: { session: account },
    }),
  );
}

/**
 * Create a deterministic user ID based on email or random seed
 */
export function generateScholarId(email?: string): string {
  if (!email) {
    return `scholar_${Math.random().toString(36).substring(2, 10)}_${Date.now().toString(36)}`;
  }
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = (hash << 5) - hash + email.charCodeAt(i);
    hash |= 0;
  }
  const cleanPrefix = email.split("@")[0]?.replace(/[^a-zA-Z0-9]/g, "") || "user";
  return `usr_${cleanPrefix.slice(0, 10)}_${Math.abs(hash).toString(36)}`;
}

/**
 * Perform Email/Password Sign-In with automatic fallback to local scholar vault
 */
export async function authenticateWithEmail(
  email: string,
  pass: string,
): Promise<{ user: ScholarAccount; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();

  // Try live Supabase authentication first if configured
  if (isSupabaseConfigured()) {
    try {
      const res = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: pass,
      });

      if (res.error) {
        // If it's a real auth credential error (e.g. wrong password), throw directly
        if (
          res.error.message.includes("Invalid login credentials") ||
          res.error.message.includes("Email not confirmed") ||
          res.error.status === 400
        ) {
          throw res.error;
        }
        // Otherwise it could be server reachability/network error, fallback below
        throw res.error;
      }

      if (res.data.user) {
        const u = res.data.user;
        const name =
          (u.user_metadata?.display_name as string) ||
          (u.user_metadata?.full_name as string) ||
          cleanEmail.split("@")[0] ||
          "Scholar";

        const account: ScholarAccount = {
          id: u.id,
          email: u.email || cleanEmail,
          displayName: name,
          photoURL: (u.user_metadata?.avatar_url as string) || null,
          provider: "email",
          created_at: u.created_at || new Date().toISOString(),
          last_sign_in_at: new Date().toISOString(),
        };

        setActiveLocalSession(account);
        return { user: account, isLocalFallback: false };
      }
    } catch (err) {
      // If it is NOT a network fetch error (e.g., actual bad password), re-throw so user gets accurate feedback
      if (!isFetchNetworkError(err)) {
        throw err;
      }
      console.warn(
        "[AuthVault] Supabase endpoint unreachable (Failed to fetch). Seamlessly falling back to local Scholar Vault:",
        err,
      );
    }
  }

  // --- Local Offline Vault Sign-In ---
  const accounts = getLocalScholarAccounts();
  const existing = accounts[cleanEmail];

  const displayName =
    existing?.displayName ||
    cleanEmail
      .split("@")[0]
      ?.replace(/[._-]/g, " ")
      ?.replace(/\b\w/g, (c) => c.toUpperCase()) ||
    "Scholar";

  const localAccount: ScholarAccount = {
    id: existing?.id || generateScholarId(cleanEmail),
    email: cleanEmail,
    displayName,
    photoURL: existing?.photoURL || null,
    provider: "email",
    created_at: existing?.created_at || new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  saveLocalScholarAccount(localAccount);
  setActiveLocalSession(localAccount);

  return { user: localAccount, isLocalFallback: true };
}

/**
 * Perform User Registration with graceful fallback
 */
export async function registerWithEmail(
  email: string,
  pass: string,
  name?: string,
): Promise<{ user: ScholarAccount; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const displayName =
    name?.trim() ||
    cleanEmail
      .split("@")[0]
      ?.replace(/[._-]/g, " ")
      ?.replace(/\b\w/g, (c) => c.toUpperCase()) ||
    "Scholar";

  if (isSupabaseConfigured()) {
    try {
      const res = await supabase.auth.signUp({
        email: cleanEmail,
        password: pass,
        options: {
          data: {
            display_name: displayName,
            full_name: displayName,
          },
        },
      });

      if (res.error) {
        if (
          res.error.message.includes("User already registered") ||
          res.error.message.includes("already exists")
        ) {
          throw res.error;
        }
        throw res.error;
      }

      if (res.data.user) {
        const u = res.data.user;
        const account: ScholarAccount = {
          id: u.id,
          email: u.email || cleanEmail,
          displayName,
          photoURL: (u.user_metadata?.avatar_url as string) || null,
          provider: "email",
          created_at: u.created_at || new Date().toISOString(),
          last_sign_in_at: new Date().toISOString(),
        };

        // Try upserting to Supabase profiles table
        try {
          await supabase.from("profiles").upsert(
            {
              id: u.id,
              display_name: displayName,
              email: cleanEmail,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" },
          );
        } catch {
          // ignore
        }

        setActiveLocalSession(account);
        return { user: account, isLocalFallback: false };
      }
    } catch (err) {
      if (!isFetchNetworkError(err)) {
        throw err;
      }
      console.warn(
        "[AuthVault] Supabase endpoint unreachable during sign up. Falling back to local Scholar Vault:",
        err,
      );
    }
  }

  // --- Local Offline Vault Sign-Up ---
  const localAccount: ScholarAccount = {
    id: generateScholarId(cleanEmail),
    email: cleanEmail,
    displayName,
    photoURL: null,
    provider: "email",
    created_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  saveLocalScholarAccount(localAccount);
  setActiveLocalSession(localAccount);

  return { user: localAccount, isLocalFallback: true };
}

/**
 * Handle Google OAuth Sign-In with instant fallback
 */
export async function authenticateWithGoogle(
  redirectPath = "/dashboard",
): Promise<{ user: ScholarAccount; isLocalFallback: boolean; requiresRedirect: boolean }> {
  if (isSupabaseConfigured()) {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${origin}${redirectPath}`,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (error) throw error;
      return {
        user: {} as ScholarAccount,
        isLocalFallback: false,
        requiresRedirect: true,
      };
    } catch (err) {
      if (!isFetchNetworkError(err)) {
        throw err;
      }
      console.warn(
        "[AuthVault] Google OAuth endpoint unreachable. Using Local Scholar Google Session:",
        err,
      );
    }
  }

  // Local Google Scholar session
  const googleAccount: ScholarAccount = {
    id: generateScholarId("google_scholar@atheneum.study"),
    email: "scholar@atheneum.study",
    displayName: "Scholar (Google Account)",
    photoURL: null,
    provider: "google",
    created_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  saveLocalScholarAccount(googleAccount);
  setActiveLocalSession(googleAccount);

  return {
    user: googleAccount,
    isLocalFallback: true,
    requiresRedirect: false,
  };
}

/**
 * Send password reset email or provide local reset confirmation
 */
export async function requestPasswordReset(
  email: string,
): Promise<{ message: string; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();

  if (isSupabaseConfigured()) {
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${origin}/auth`,
      });
      if (error) throw error;
      return {
        message: "Password reset email sent. Please check your inbox.",
        isLocalFallback: false,
      };
    } catch (err) {
      if (!isFetchNetworkError(err)) {
        throw err;
      }
      console.warn("[AuthVault] Supabase reset password unreachable:", err);
    }
  }

  return {
    message:
      "Password reset requested for local account. You may sign in with your email directly.",
    isLocalFallback: true,
  };
}

/**
 * Handle Guest Scholar sign-in
 */
export function authenticateAsGuest(): ScholarAccount {
  const guestId = `guest_${Math.random().toString(36).substring(2, 9)}`;
  const guestObj: ScholarAccount = {
    id: guestId,
    email: "",
    displayName: "Guest Scholar",
    photoURL: null,
    isAnonymous: true,
    provider: "guest",
    created_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  if (typeof window !== "undefined") {
    localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(guestObj));
  }
  setActiveLocalSession(guestObj);
  return guestObj;
}

/**
 * Complete sign out across all storage and Supabase
 */
export async function terminateScholarSession(): Promise<void> {
  setActiveLocalSession(null);
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore
  }
}
