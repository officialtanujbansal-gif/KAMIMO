import { useEffect, useState, useCallback } from "react";
import { setActiveUserId } from "@/lib/userPrivateState";
import {
  authenticateWithEmail,
  registerWithEmail,
  authenticateWithGoogle,
  authenticateAsGuest,
  requestPasswordReset,
  terminateScholarSession,
  getActiveLocalSession,
  AUTH_STATE_CHANGE_EVENT,
  type ScholarAccount,
} from "@/lib/authVault";

export interface AtheneumUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string;
  photoURL: string | null;
  isAnonymous: boolean;
  studyGoalMinutes?: number;
  streakDays?: number;
}

const SCHOLAR_USER_KEY = "atheneum_scholar_profile";
const SIGNED_OUT_KEY = "atheneum_signed_out";

function accountToAtheneumUser(account: ScholarAccount): AtheneumUser {
  return {
    id: account.id,
    uid: account.id,
    email: account.email || null,
    displayName:
      account.displayName ||
      (account.email ? account.email.split("@")[0]!.replace(/[._-]/g, " ") : "Scholar"),
    photoURL: account.photoURL || null,
    isAnonymous: Boolean(account.isAnonymous),
    studyGoalMinutes: 120,
    streakDays: 5,
  };
}

function getLocalProfile(): AtheneumUser | null {
  if (typeof window === "undefined") {
    return {
      id: "scholar-primary",
      uid: "scholar-primary",
      email: "scholar@atheneum.edu",
      displayName: "Alex Mercer",
      photoURL: null,
      isAnonymous: false,
      studyGoalMinutes: 120,
      streakDays: 5,
    };
  }

  // 1. Check if user explicitly signed out
  if (localStorage.getItem(SIGNED_OUT_KEY) === "true") {
    return null;
  }

  // 2. Check active session in AuthVault
  const session = getActiveLocalSession();
  if (session && session.id) {
    return accountToAtheneumUser(session);
  }

  // 3. Check cached scholar profile
  try {
    const raw = localStorage.getItem(SCHOLAR_USER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.id) return parsed;
    }
  } catch (err) {
    console.warn("Error reading scholar profile", err);
  }

  // 4. Default scholar profile for first-time / demo workspace
  const defaultUser: AtheneumUser = {
    id: "scholar-primary",
    uid: "scholar-primary",
    email: "scholar@atheneum.edu",
    displayName: "Alex Mercer",
    photoURL: null,
    isAnonymous: false,
    studyGoalMinutes: 120,
    streakDays: 5,
  };
  localStorage.setItem(SCHOLAR_USER_KEY, JSON.stringify(defaultUser));
  return defaultUser;
}

export function useAuth() {
  const [user, setUser] = useState<AtheneumUser | null>(() => getLocalProfile());
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    setActiveUserId(user?.id ?? null);
  }, [user?.id]);

  // Synchronize state when auth state changes elsewhere in the app
  useEffect(() => {
    const handleAuthChange = (e: Event) => {
      const custom = e as CustomEvent<{ session: ScholarAccount | null }>;
      if (custom.detail?.session) {
        const u = accountToAtheneumUser(custom.detail.session);
        setUser(u);
        setActiveUserId(u.id);
      } else if (localStorage.getItem(SIGNED_OUT_KEY) === "true") {
        setUser(null);
        setActiveUserId(null);
      }
    };
    window.addEventListener(AUTH_STATE_CHANGE_EVENT, handleAuthChange);
    return () => window.removeEventListener(AUTH_STATE_CHANGE_EVENT, handleAuthChange);
  }, []);

  const saveUser = useCallback((updated: AtheneumUser | null) => {
    setUser(updated);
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

  const signInWithGoogle = useCallback(
    async (redirectPath = "/dashboard") => {
      setLoading(true);
      try {
        const res = await authenticateWithGoogle(redirectPath);
        if (!res.requiresRedirect) {
          const atheneumUser = accountToAtheneumUser(res.user);
          saveUser(atheneumUser);
          return {
            user: atheneumUser,
            isLocalFallback: res.isLocalFallback,
            requiresRedirect: false,
          };
        }
        return {
          user: {} as AtheneumUser,
          isLocalFallback: res.isLocalFallback,
          requiresRedirect: true,
        };
      } finally {
        setLoading(false);
      }
    },
    [saveUser],
  );

  const signInGuest = useCallback(async () => {
    setLoading(true);
    try {
      const guestAcc = authenticateAsGuest();
      const atheneumUser = accountToAtheneumUser(guestAcc);
      saveUser(atheneumUser);
      return { user: atheneumUser, isLocalFallback: true };
    } finally {
      setLoading(false);
    }
  }, [saveUser]);

  const resetPassword = useCallback(async (email: string) => {
    return requestPasswordReset(email);
  }, []);

  const signOut = useCallback(async () => {
    setLoading(true);
    try {
      await terminateScholarSession();
      saveUser(null);
    } finally {
      setLoading(false);
    }
  }, [saveUser]);

  const updateDisplayName = useCallback(
    async (displayName: string) => {
      if (!user) return;
      saveUser({
        ...user,
        displayName: displayName.trim(),
      });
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
    },
    [user, saveUser],
  );

  return {
    user,
    session: user ? { user } : null,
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
