import { setActiveUserId } from "@/lib/userPrivateState";
import { resetAllDriveRuntimeState } from "@/lib/google-drive";
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  firebaseSignOut,
  updateProfile,
  type User as FirebaseUser,
} from "@/lib/firebase";
import { syncUserProfileToFirestore } from "@/lib/firestoreStore";
import firebaseConfig from "../../firebase-applet-config.json";

export interface ScholarAccount {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  passwordHash?: string;
  isAnonymous?: boolean;
  emailVerified?: boolean;
  provider?: "email" | "google" | "local" | "guest";
  created_at: string;
  last_sign_in_at: string;
}

export const LOCAL_SCHOLAR_SESSION_KEY = "atheneum_scholar_session";
export const LOCAL_SCHOLAR_ACCOUNTS_KEY = "atheneum_scholar_accounts";
export const GUEST_SESSION_KEY = "atheneum_guest_session";
export const SIGNED_OUT_KEY = "atheneum_signed_out";
export const AUTH_STATE_CHANGE_EVENT = "atheneum:auth:state-change";

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig?.apiKey && firebaseConfig?.projectId);
}

export function firebaseUserToScholarAccount(
  fbUser: FirebaseUser,
  providerOverride?: ScholarAccount["provider"],
): ScholarAccount {
  const email = fbUser.email || "";
  const fallbackName = email
    ? email
        .split("@")[0]!
        .replace(/[._-]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "Scholar";

  const isGoogle = fbUser.providerData?.some((p) => p.providerId === "google.com");

  return {
    id: fbUser.uid,
    email,
    displayName: fbUser.displayName || fallbackName,
    photoURL: fbUser.photoURL ?? null,
    isAnonymous: fbUser.isAnonymous,
    emailVerified: fbUser.emailVerified,
    provider: providerOverride ?? (isGoogle ? "google" : fbUser.isAnonymous ? "guest" : "email"),
    created_at: fbUser.metadata?.creationTime
      ? new Date(fbUser.metadata.creationTime).toISOString()
      : new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };
}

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
      msg.includes("network-request-failed") ||
      msg.includes("load failed") ||
      msg.includes("enotfound") ||
      msg.includes("connection refused")
    );
  }
  return false;
}

export function formatFirebaseAuthError(err: unknown): string {
  if (!err || typeof err !== "object") {
    return "Authentication could not be completed. Please try again.";
  }
  const code = String((err as { code?: string }).code || "");
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password. Please check your credentials and try again.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please sign in instead.";
    case "auth/weak-password":
      return "Please choose a stronger password (at least 6 characters).";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Please wait a moment and try again.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Google sign-in window was closed before completing.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Allow popups or use Email / Local PC Vault below.";
    case "auth/unauthorized-domain":
      return "Google sign-in is not authorized for this preview domain yet. Use Email sign-in or Continue Locally on This PC.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled. Use Email sign-in or Continue Locally on This PC.";
    default:
      return err instanceof Error ? err.message : "Authentication error. Please try again.";
  }
}

async function hashLocalPassword(email: string, password: string): Promise<string> {
  const input = `${email.trim().toLowerCase()}::atheneum-pc-vault::${password}`;
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv_${(h >>> 0).toString(16)}`;
}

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

export function saveLocalScholarAccount(account: ScholarAccount): void {
  if (typeof window === "undefined") return;
  try {
    const accounts = getLocalScholarAccounts();
    const key = account.email ? account.email.toLowerCase() : account.id;
    accounts[key] = account;
    localStorage.setItem(LOCAL_SCHOLAR_ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch (err) {
    console.warn("[AuthVault] Failed to save local scholar account:", err);
  }
}

export function getActiveLocalSession(): ScholarAccount | null {
  if (typeof window === "undefined") return null;
  try {
    if (localStorage.getItem(SIGNED_OUT_KEY) === "true") {
      return null;
    }
    const scholarRaw = localStorage.getItem(LOCAL_SCHOLAR_SESSION_KEY);
    if (scholarRaw) {
      const parsed = JSON.parse(scholarRaw) as ScholarAccount;
      if (parsed?.id) return parsed;
    }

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

function isSameScholarAccount(a: ScholarAccount | null, b: ScholarAccount | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    (a.email || "") === (b.email || "") &&
    (a.displayName || "") === (b.displayName || "") &&
    (a.photoURL || null) === (b.photoURL || null) &&
    Boolean(a.isAnonymous) === Boolean(b.isAnonymous) &&
    Boolean(a.emailVerified) === Boolean(b.emailVerified) &&
    a.provider === b.provider
  );
}

export function setActiveLocalSession(account: ScholarAccount | null): void {
  if (typeof window === "undefined") return;
  try {
    const isSignedOut = localStorage.getItem(SIGNED_OUT_KEY) === "true";
    const scholarRaw = localStorage.getItem(LOCAL_SCHOLAR_SESSION_KEY);
    const guestRaw = localStorage.getItem(GUEST_SESSION_KEY);
    let existing: ScholarAccount | null = null;
    if (scholarRaw) {
      try {
        existing = JSON.parse(scholarRaw) as ScholarAccount;
      } catch {
        existing = null;
      }
    }

    if (account) {
      const wantsGuestKey = account.provider === "guest" || account.provider === "local";
      const guestKeyMatches = wantsGuestKey ? Boolean(guestRaw) : !guestRaw;
      if (!isSignedOut && guestKeyMatches && isSameScholarAccount(existing, account)) {
        setActiveUserId(account.id);
        return;
      }
      localStorage.removeItem(SIGNED_OUT_KEY);
      localStorage.setItem(LOCAL_SCHOLAR_SESSION_KEY, JSON.stringify(account));
      if (wantsGuestKey) {
        localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(account));
      } else {
        localStorage.removeItem(GUEST_SESSION_KEY);
      }
      setActiveUserId(account.id);
    } else {
      if (isSignedOut && !scholarRaw && !guestRaw) {
        setActiveUserId(null);
        return;
      }
      localStorage.setItem(SIGNED_OUT_KEY, "true");
      localStorage.removeItem(LOCAL_SCHOLAR_SESSION_KEY);
      localStorage.removeItem(GUEST_SESSION_KEY);
      setActiveUserId(null);
    }
  } catch (err) {
    console.warn("[AuthVault] Session update note:", err);
  }

  window.dispatchEvent(
    new CustomEvent(AUTH_STATE_CHANGE_EVENT, {
      detail: { session: account },
    }),
  );
}

export function generateScholarId(email?: string): string {
  if (!email) {
    return `pc_scholar_${Date.now().toString(36)}`;
  }
  let hash = 0;
  for (let i = 0; i < email.length; i++) {
    hash = (hash << 5) - hash + email.charCodeAt(i);
    hash |= 0;
  }
  const cleanPrefix = email.split("@")[0]?.replace(/[^a-zA-Z0-9]/g, "") || "user";
  return `usr_${cleanPrefix.slice(0, 10)}_${Math.abs(hash).toString(36)}`;
}

export async function authenticateWithEmail(
  email: string,
  pass: string,
): Promise<{ user: ScholarAccount; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error("Please enter your email address.");
  if (!pass) throw new Error("Please enter your password.");

  if (isFirebaseConfigured()) {
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      const account = firebaseUserToScholarAccount(cred.user, "email");
      saveLocalScholarAccount(account);
      setActiveLocalSession(account);
      if (!cred.user.isAnonymous) {
        void syncUserProfileToFirestore({
          uid: cred.user.uid,
          displayName: account.displayName,
          email: account.email || null,
          photoURL: account.photoURL,
        }).catch(() => undefined);
      }
      return { user: account, isLocalFallback: false };
    } catch (err) {
      // Only fall back to local PC vault on actual network disconnection;
      // credential errors and Firebase policy errors must fail clearly.
      if (!isFetchNetworkError(err)) {
        throw new Error(formatFirebaseAuthError(err));
      }
    }
  }

  // Offline / Local PC Vault email sign-in
  const accounts = getLocalScholarAccounts();
  const existing = accounts[cleanEmail];
  const candidateHash = await hashLocalPassword(cleanEmail, pass);

  if (existing?.passwordHash && existing.passwordHash !== candidateHash) {
    throw new Error("Incorrect password for this Local PC Vault account.");
  }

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
    passwordHash: existing?.passwordHash || candidateHash,
    provider: "local",
    created_at: existing?.created_at || new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  saveLocalScholarAccount(localAccount);
  setActiveLocalSession(localAccount);

  return { user: localAccount, isLocalFallback: true };
}

export async function registerWithEmail(
  email: string,
  pass: string,
  name?: string,
): Promise<{ user: ScholarAccount; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error("Please enter a valid email address.");
  if (pass.length < 6) throw new Error("Password must be at least 6 characters.");

  const displayName =
    name?.trim() ||
    cleanEmail
      .split("@")[0]
      ?.replace(/[._-]/g, " ")
      ?.replace(/\b\w/g, (c) => c.toUpperCase()) ||
    "Scholar";

  if (isFirebaseConfigured()) {
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      if (displayName) {
        await updateProfile(cred.user, { displayName }).catch(() => undefined);
      }
      const account = {
        ...firebaseUserToScholarAccount(cred.user, "email"),
        displayName,
      };
      saveLocalScholarAccount(account);
      setActiveLocalSession(account);
      void syncUserProfileToFirestore({
        uid: cred.user.uid,
        displayName: account.displayName,
        email: account.email || null,
        photoURL: account.photoURL,
      }).catch(() => undefined);
      return { user: account, isLocalFallback: false };
    } catch (err) {
      if (!isFetchNetworkError(err)) {
        throw new Error(formatFirebaseAuthError(err));
      }
    }
  }

  // Offline / Local PC Vault Registration
  const accounts = getLocalScholarAccounts();
  if (accounts[cleanEmail]) {
    throw new Error("A local account with this email already exists. Please sign in instead.");
  }

  const passwordHash = await hashLocalPassword(cleanEmail, pass);
  const localAccount: ScholarAccount = {
    id: generateScholarId(cleanEmail),
    email: cleanEmail,
    displayName,
    photoURL: null,
    passwordHash,
    provider: "local",
    created_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  saveLocalScholarAccount(localAccount);
  setActiveLocalSession(localAccount);

  return { user: localAccount, isLocalFallback: true };
}

export async function authenticateWithGoogle(): Promise<{
  user: ScholarAccount;
  isLocalFallback: boolean;
  requiresRedirect: boolean;
}> {
  if (!isFirebaseConfigured()) {
    throw new Error("Google sign-in is not configured in this build. Use Email or Local PC Vault.");
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const account = firebaseUserToScholarAccount(cred.user, "google");
    saveLocalScholarAccount(account);
    setActiveLocalSession(account);
    await syncUserProfileToFirestore({
      uid: cred.user.uid,
      displayName: account.displayName,
      email: account.email || null,
      photoURL: account.photoURL,
    }).catch(() => undefined);
    return {
      user: account,
      isLocalFallback: false,
      requiresRedirect: false,
    };
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function requestPasswordReset(
  email: string,
): Promise<{ message: string; isLocalFallback: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error("Please enter your email address.");

  if (isFirebaseConfigured()) {
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return {
        message: "Password reset link sent. Please check your inbox.",
        isLocalFallback: false,
      };
    } catch (err) {
      if (!isFetchNetworkError(err)) {
        throw new Error(formatFirebaseAuthError(err));
      }
    }
  }

  return {
    message:
      "You appear offline. Local PC Vault accounts do not require remote reset—sign in or create a new local profile.",
    isLocalFallback: true,
  };
}

/**
 * Continue locally on this PC with a stable persistent local vault ID so subjects,
 * PDFs, notes, and reading progress stay intact on your device across sessions.
 */
export function authenticateAsGuest(preferredName?: string): ScholarAccount {
  const PERSISTENT_PC_VAULT_ID_KEY = "atheneum_pc_vault_scholar_id";
  let vaultId = "pc_vault_scholar";
  if (typeof window !== "undefined") {
    try {
      const existingId = localStorage.getItem(PERSISTENT_PC_VAULT_ID_KEY);
      if (existingId) {
        vaultId = existingId;
      } else {
        vaultId = `pc_scholar_${Math.random().toString(36).substring(2, 8)}`;
        localStorage.setItem(PERSISTENT_PC_VAULT_ID_KEY, vaultId);
      }
    } catch {
      vaultId = `pc_scholar_${Math.random().toString(36).substring(2, 8)}`;
    }
  }

  const localObj: ScholarAccount = {
    id: vaultId,
    email: "",
    displayName: preferredName?.trim() || "Local Scholar",
    photoURL: null,
    isAnonymous: true,
    provider: "local",
    created_at: new Date().toISOString(),
    last_sign_in_at: new Date().toISOString(),
  };

  setActiveLocalSession(localObj);
  return localObj;
}

export async function terminateScholarSession(): Promise<void> {
  resetAllDriveRuntimeState();
  setActiveLocalSession(null);
  try {
    await firebaseSignOut(auth);
  } catch {
    // ignore
  }
}
