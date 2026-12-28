import { useEffect, useState, useCallback, useMemo } from "react";
import { setActiveUserId } from "@/lib/userPrivateState";
import { resetAllDriveRuntimeState } from "@/lib/google-drive";
import { auth, onAuthStateChanged, updateProfile } from "@/lib/firebase";
import { syncUserProfileToFirestore } from "@/lib/firestoreStore";
import {
  authenticateWithEmail,
  registerWithEmail,
  authenticateWithGoogle,
  authenticateAsGuest,
  requestPasswordReset,
  terminateScholarSession,
  getActiveLocalSession,
  firebaseUserToScholarAccount,
  setActiveLocalSession,
  AUTH_STATE_CHANGE_EVENT,
  SIGNED_OUT_KEY,
  type ScholarAccount,
} from "@/lib/authVault";

export interface AtheneumUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string;
  photoURL: string | null;
  isAnonymous: boolean;
  provider?: "email" | "google" | "local" | "guest";
  emailVerified?: boolean;
  studyGoalMinutes?: number;
  streakDays?: number;
}

const SCHOLAR_USER_KEY = "atheneum_scholar_profile";
const syncedProfileKeys = new Set<string>();

function isSameAtheneumUser(a: AtheneumUser | null, b: AtheneumUser | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.uid === b.uid &&
    (a.email ?? null) === (b.email ?? null) &&
    a.displayName === b.displayName &&
    (a.photoURL ?? null) === (b.photoURL ?? null) &&
    a.isAnonymous === b.isAnonymous &&
    a.provider === b.provider &&
    Boolean(a.emailVerified) === Boolean(b.emailVerified) &&
    a.studyGoalMinutes === b.studyGoalMinutes &&
    a.streakDays === b.streakDays
  );
}

type AuthListener = (nextUser: AtheneumUser | null) => void;
const authListeners = new Set<AuthListener>();
let sharedAuthUnsubscribe: (() => void) | null = null;
let sharedLastUser: AtheneumUser | null | undefined = undefined;

function notifyAuthListeners(nextUser: AtheneumUser | null) {
  sharedLastUser = nextUser;
  for (const listener of authListeners) {
    listener(nextUser);
  }
}

function handleFirebaseUserUpdate(
  fbUser: Parameters<typeof firebaseUserToScholarAccount>[0] | null,
) {
  if (fbUser) {
    if (safeGetItem(SIGNED_OUT_KEY) === "true") {
      setActiveUserId(null);
      notifyAuthListeners(null);
      return;
    }
    const account = firebaseUserToScholarAccount(fbUser);
    const atheneumUser = accountToAtheneumUser(account);
    setActiveUserId(atheneumUser.id);
    setActiveLocalSession(account);
    try {
      const nextRaw = JSON.stringify(atheneumUser);
      if (localStorage.getItem(SCHOLAR_USER_KEY) !== nextRaw) {
        localStorage.setItem(SCHOLAR_USER_KEY, nextRaw);
      }
    } catch {
      // ignore
    }
    if (!fbUser.isAnonymous) {
      const syncKey = `${fbUser.uid}:${atheneumUser.displayName}:${atheneumUser.photoURL ?? ""}`;
      if (!syncedProfileKeys.has(syncKey)) {
        syncedProfileKeys.add(syncKey);
        void syncUserProfileToFirestore({
          uid: fbUser.uid,
          displayName: atheneumUser.displayName,
          email: atheneumUser.email,
          photoURL: atheneumUser.photoURL,
          studyGoalMinutes: atheneumUser.studyGoalMinutes,
          streakDays: atheneumUser.streakDays,
        }).catch(() => {
          syncedProfileKeys.delete(syncKey);
        });
      }
    }
    notifyAuthListeners(atheneumUser);
  } else {
    // Keep local-PC / guest sessions intact if explicitly chosen, otherwise clear session cleanly
    const localSession = getActiveLocalSession();
    if (
      localSession &&
      (localSession.provider === "local" || localSession.provider === "guest") &&
      safeGetItem(SIGNED_OUT_KEY) !== "true"
    ) {
      const u = accountToAtheneumUser(localSession);
      setActiveUserId(u.id);
      notifyAuthListeners(u);
    } else {
      setActiveUserId(null);
      try {
        localStorage.removeItem(SCHOLAR_USER_KEY);
      } catch {
        // ignore
      }
      notifyAuthListeners(null);
    }
  }
}

function subscribeSharedFirebaseAuth(listener: AuthListener): () => void {
  authListeners.add(listener);
  if (sharedLastUser !== undefined) {
    listener(sharedLastUser);
  }
  if (!sharedAuthUnsubscribe && typeof window !== "undefined") {
    sharedAuthUnsubscribe = onAuthStateChanged(auth, (fbUser) => {
      handleFirebaseUserUpdate(fbUser);
    });
  }
  return () => {
    authListeners.delete(listener);
    if (authListeners.size === 0 && sharedAuthUnsubscribe) {
      sharedAuthUnsubscribe();
      sharedAuthUnsubscribe = null;
    }
  };
}

function accountToAtheneumUser(account: ScholarAccount): AtheneumUser {
  let storedDisplayName = account.displayName;
  if (typeof window !== "undefined") {
    try {
      const override = localStorage.getItem(`atheneum_display_name_${account.id}`);
      if (override?.trim()) storedDisplayName = override.trim();
    } catch {
      // ignore
    }
  }

  return {
    id: account.id,
    uid: account.id,
    email: account.email || null,
    displayName:
      storedDisplayName ||
      (account.email ? account.email.split("@")[0]!.replace(/[._-]/g, " ") : "Local Scholar"),
    photoURL: account.photoURL || null,
    isAnonymous: Boolean(account.isAnonymous),
    provider: account.provider,
    emailVerified: account.emailVerified,
    studyGoalMinutes: 120,
    streakDays: 1,
  };
}

function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function getInitialUser(): AtheneumUser | null {
  if (typeof window === "undefined") return null;
  if (safeGetItem(SIGNED_OUT_KEY) === "true") return null;

  const session = getActiveLocalSession();
  if (session && session.id) {
    return accountToAtheneumUser(session);
  }
  return null;
}

export function useAuth() {
  const [user, setUser] = useState<AtheneumUser | null>(() => getInitialUser());
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    // If user is already explicitly signed out or has a cached local/guest session, no splash block needed
    if (safeGetItem(SIGNED_OUT_KEY) === "true") return false;
    return !getActiveLocalSession();
  });

  useEffect(() => {
    setActiveUserId(user?.id ?? null);
  }, [user?.id]);

  // Subscribe to a single shared Firebase Auth listener across all mounted hooks
  useEffect(() => {
    if (typeof window === "undefined") return;

    const safetyTimeout = window.setTimeout(() => {
      setLoading(false);
    }, 1500);

    const unsubscribe = subscribeSharedFirebaseAuth((nextUser) => {
      window.clearTimeout(safetyTimeout);
      setUser((prev) => (isSameAtheneumUser(prev, nextUser) ? prev : nextUser));
      setLoading(false);
    });

    return () => {
      window.clearTimeout(safetyTimeout);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const handleAuthChange = (e: Event) => {
      const custom = e as CustomEvent<{ session: ScholarAccount | null }>;
      if (custom.detail?.session) {
        const u = accountToAtheneumUser(custom.detail.session);
        sharedLastUser = u;
        setActiveUserId(u.id);
        setUser((prev) => (isSameAtheneumUser(prev, u) ? prev : u));
      } else {
        sharedLastUser = null;
        setActiveUserId(null);
        setUser((prev) => (prev === null ? prev : null));
      }
    };
    window.addEventListener(AUTH_STATE_CHANGE_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUTH_STATE_CHANGE_EVENT, handleAuthChange);
  }, []);

  const saveUser = useCallback((updated: AtheneumUser | null) => {
    sharedLastUser = updated;
    setUser((prev) => (isSameAtheneumUser(prev, updated) ? prev : updated));
    setActiveUserId(updated?.id ?? null);
    if (typeof window !== "undefined") {
      try {
        if (updated) {
          localStorage.removeItem(SIGNED_OUT_KEY);
          localStorage.setItem(SCHOLAR_USER_KEY, JSON.stringify(updated));
        } else {
          localStorage.setItem(SIGNED_OUT_KEY, "true");
          localStorage.removeItem(SCHOLAR_USER_KEY);
        }
      } catch {
        // ignore
      }
    }
  }, []);

  const signInEmail = useCallback(
    async (email: string, pass: string) => {
      setLoading(true);
      try {
        const res = await authenticateWithEmail(email, pass);
        const atheneumUser = accountToAtheneumUser(res.user);
        saveUser(atheneumUser);
        return { user: atheneumUser, isLocalFallback: res.isLocalFallback };
      } finally {
        setLoading(false);
      }
    },
    [saveUser],
  );

  const signUpEmail = useCallback(
    async (email: string, pass: string, name?: string) => {
      setLoading(true);
      try {
        const res = await registerWithEmail(email, pass, name);
        const atheneumUser = accountToAtheneumUser(res.user);
        saveUser(atheneumUser);
        return { user: atheneumUser, isLocalFallback: res.isLocalFallback };
      } finally {
        setLoading(false);
      }
    },
    [saveUser],
  );

  const signInWithGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authenticateWithGoogle();
      const atheneumUser = accountToAtheneumUser(res.user);
      saveUser(atheneumUser);
      return {
        user: atheneumUser,
        isLocalFallback: res.isLocalFallback,
        requiresRedirect: false,
      };
    } finally {
      setLoading(false);
    }
  }, [saveUser]);

  const signInGuest = useCallback(
    async (preferredName?: string) => {
      setLoading(true);
      try {
        const guestAcc = authenticateAsGuest(preferredName);
        const atheneumUser = accountToAtheneumUser(guestAcc);
        saveUser(atheneumUser);
        return { user: atheneumUser, isLocalFallback: true };
      } finally {
        setLoading(false);
      }
    },
    [saveUser],
  );

  const resetPassword = useCallback(async (email: string) => {
    return requestPasswordReset(email);
  }, []);

  const signOut = useCallback(async () => {
    setLoading(true);
    try {
      resetAllDriveRuntimeState();
      await terminateScholarSession();
      saveUser(null);
    } finally {
      setLoading(false);
    }
  }, [saveUser]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!user) return;
      const trimmed = displayName.trim();
      try {
        localStorage.setItem(`atheneum_display_name_${user.id}`, trimmed);
      } catch {
        // ignore
      }
      saveUser({
        ...user,
        displayName: trimmed,
      });
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: trimmed }).catch(() => undefined);
        if (!auth.currentUser.isAnonymous) {
          await syncUserProfileToFirestore({
            uid: auth.currentUser.uid,
            displayName: trimmed,
            email: auth.currentUser.email,
            photoURL: auth.currentUser.photoURL,
          }).catch(() => undefined);
        }
      }
    },
    [user, saveUser],
  );

  const updateAvatar = useCallback(
    async (photoURL: string) => {
      if (!user) return;
      saveUser({
        ...user,
        photoURL,
      });
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        await syncUserProfileToFirestore({
          uid: auth.currentUser.uid,
          displayName: user.displayName,
          email: auth.currentUser.email,
          photoURL,
        }).catch(() => undefined);
      }
    },
    [user, saveUser],
  );

  const updateStudyGoal = useCallback(
    (minutes: number) => {
      if (!user) return;
      saveUser({
        ...user,
        studyGoalMinutes: minutes,
      });
      if (auth.currentUser && !auth.currentUser.isAnonymous) {
        void syncUserProfileToFirestore({
          uid: auth.currentUser.uid,
          displayName: user.displayName,
          email: auth.currentUser.email,
          photoURL: user.photoURL,
          studyGoalMinutes: minutes,
        }).catch(() => undefined);
      }
    },
    [user, saveUser],
  );

  const session = useMemo(() => (user ? { user } : null), [user]);

  return {
    user,
    session,
    loading,
    signInEmail,
    signInWithEmail: signInEmail,
    signUpEmail,
    signUpWithEmail: signUpEmail,
    signInWithGoogle,
    signInGuest,
    signInAsGuest: signInGuest,
    resetPassword,
    signOut,
    updateDisplayName,
    updateAvatar,
    updateStudyGoal,
  };
}
