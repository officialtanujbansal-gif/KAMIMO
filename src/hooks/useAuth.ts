import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { User as SupabaseUser, Session } from "@supabase/supabase-js";
import { setActiveUserId } from "@/lib/userPrivateState";
import {
  getActiveLocalSession,
  setActiveLocalSession,
  authenticateWithEmail,
  registerWithEmail,
  authenticateWithGoogle,
  requestPasswordReset,
  authenticateAsGuest,
  terminateScholarSession,
  AUTH_STATE_CHANGE_EVENT,
  type ScholarAccount,
} from "@/lib/authVault";

export interface AtheneumUser {
  id: string;
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAnonymous?: boolean;
  user_metadata?: {
    full_name?: string;
    display_name?: string;
    avatar_url?: string;
    [key: string]: unknown;
  };
}

function mapSupabaseUser(rawUser: SupabaseUser | null): AtheneumUser | null {
  if (!rawUser) return null;
  const metadata = rawUser.user_metadata || {};
  const name =
    (metadata.full_name as string) ||
    (metadata.display_name as string) ||
    (metadata.name as string) ||
    rawUser.email?.split("@")[0] ||
    "Scholar";
  const avatar = (metadata.avatar_url as string) || (metadata.picture as string) || null;

  return {
    id: rawUser.id,
    uid: rawUser.id,
    email: rawUser.email || null,
    displayName: name,
    photoURL: avatar,
    isAnonymous: rawUser.is_anonymous || false,
    user_metadata: {
      ...metadata,
      full_name: name,
      display_name: name,
      avatar_url: avatar || undefined,
    },
  };
}

function mapScholarAccountToUser(account: ScholarAccount | null): AtheneumUser | null {
  if (!account) return null;
  return {
    id: account.id,
    uid: account.id,
    email: account.email || null,
    displayName: account.displayName || "Scholar",
    photoURL: account.photoURL || null,
    isAnonymous: account.isAnonymous || false,
    user_metadata: {
      full_name: account.displayName || "Scholar",
      display_name: account.displayName || "Scholar",
      avatar_url: account.photoURL || undefined,
    },
  };
}

export function useAuth() {
  const [rawUser, setRawUser] = useState<SupabaseUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [localAccount, setLocalAccount] = useState<ScholarAccount | null>(() => {
    return getActiveLocalSession();
  });
  const [loading, setLoading] = useState(true);

  // Sync active user ID to private storage whenever localAccount or rawUser changes
  useEffect(() => {
    if (rawUser?.id) {
      setActiveUserId(rawUser.id);
    } else if (localAccount?.id) {
      setActiveUserId(localAccount.id);
    }
  }, [rawUser, localAccount]);

  useEffect(() => {
    // 1. Initial Supabase session load
    supabase.auth
      .getSession()
      .then(({ data: { session: initialSession } }) => {
        setSession(initialSession);
        setRawUser(initialSession?.user ?? null);
        if (initialSession?.user?.id) {
          setActiveUserId(initialSession.user.id);
        }
      })
      .catch((err) => {
        console.warn("[Auth] getSession notice:", err);
      })
      .finally(() => {
        setLoading(false);
      });

    // 2. Auth state subscription for live Supabase changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setRawUser(newSession?.user ?? null);
      if (newSession?.user?.id) {
        setActiveUserId(newSession.user.id);
      }
      setLoading(false);
    });

    // 3. Listen to local Scholar Vault auth events
    const handleLocalAuthChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ session: ScholarAccount | null }>;
      const updatedSession = customEvent.detail?.session ?? getActiveLocalSession();
      setLocalAccount(updatedSession);
      if (updatedSession?.id) {
        setActiveUserId(updatedSession.id);
      }
    };

    window.addEventListener(AUTH_STATE_CHANGE_EVENT, handleLocalAuthChange);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener(AUTH_STATE_CHANGE_EVENT, handleLocalAuthChange);
    };
  }, []);

  const user = mapSupabaseUser(rawUser) || mapScholarAccountToUser(localAccount);

  const signInWithGoogle = useCallback(async (redirectPath = "/dashboard") => {
    return authenticateWithGoogle(redirectPath);
  }, []);

  const signInEmail = useCallback(async (email: string, pass: string) => {
    const result = await authenticateWithEmail(email, pass);
    setLocalAccount(result.user);
    return result;
  }, []);

  const signUpEmail = useCallback(async (email: string, pass: string, name?: string) => {
    const result = await registerWithEmail(email, pass, name);
    setLocalAccount(result.user);
    return result;
  }, []);

  const signInGuest = useCallback(async () => {
    const guest = authenticateAsGuest();
    setLocalAccount(guest);
    return guest;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    return requestPasswordReset(email);
  }, []);

  const signOut = useCallback(async () => {
    setLocalAccount(null);
    setRawUser(null);
    setSession(null);
    await terminateScholarSession();
  }, []);

  return {
    user,
    rawUser,
    session,
    loading,
    isAuthenticated: Boolean(user),
    signInWithGoogle,
    signInEmail,
    signUpEmail,
    signInGuest,
    resetPassword,
    signOut,
  };
}
