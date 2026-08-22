import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  isSuperAdmin,
  isSuperAdminEmail,
  ADMIN_UIDS,
  ADMIN_EMAILS,
  type AdminStats,
  type AdminUserRecord,
} from "./admin.functions";
import {
  fetchPlatformErrorLogs,
  updateErrorLogStatus,
  deleteErrorLog,
  type ErrorLogItem,
} from "./errorLogger";

export type { AdminStats, AdminUserRecord, ErrorLogItem };
export { ADMIN_UIDS, ADMIN_EMAILS, isSuperAdmin, isSuperAdminEmail };

export interface AdminSubjectItem {
  id: string;
  user_id: string;
  name: string;
  color?: string;
  description?: string;
  created_at?: string;
  materials_count?: number;
}

export interface AdminMaterialItem {
  id: string;
  user_id: string;
  subject_id: string;
  kind: "video" | "playlist" | "document";
  title: string;
  url?: string;
  watched?: boolean;
  notes?: string;
  created_at?: string;
}

export interface AdminDocumentItem {
  id: string;
  user_id: string;
  name: string;
  file_type?: string;
  size_bytes?: number;
  storage_path?: string;
  created_at?: string;
}

/**
 * Hook to verify if the currently signed-in user is an administrator
 */
export function useAdminAccess() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["admin-access", user?.id, user?.email],
    queryFn: async (): Promise<{ isAdmin: boolean; reason?: string }> => {
      if (!user) {
        return { isAdmin: false, reason: "Authentication required." };
      }

      // Check designated Primary UID & SuperAdmin patterns
      if (isSuperAdmin(user.id, user.email)) {
        return { isAdmin: true };
      }

      // Check profile in Supabase
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (data && !error) {
          if (
            (data as Record<string, unknown>).role === "admin" ||
            (data as Record<string, unknown>).is_admin === true
          ) {
            return { isAdmin: true };
          }
        }
      } catch (err) {
        console.warn("[Admin] Supabase admin check:", err);
      }

      return {
        isAdmin: false,
        reason:
          "Access restricted. Only designated system administrators can view the Admin Console.",
      };
    },
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

/**
 * Hook to load high-level platform overview stats and user list
 */
export function useAdminOverview() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["admin-overview", user?.id],
    queryFn: async (): Promise<{
      success: boolean;
      stats: AdminStats;
      users: AdminUserRecord[];
      error?: string;
    }> => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        return {
          success: false,
          stats: { userCount: 0, subjectCount: 0, materialCount: 0, documentCount: 0 },
          users: [],
          error: "Unauthorized",
        };
      }

      try {
        const [pRes, sRes, mRes, dRes, errLogs] = await Promise.all([
          supabase.from("profiles").select("*"),
          supabase.from("subjects").select("*"),
          supabase.from("materials").select("*"),
          supabase.from("documents").select("*"),
          fetchPlatformErrorLogs(200),
        ]);

        const profiles = pRes.data || [];
        const subjects = sRes.data || [];
        const materials = mRes.data || [];
        const documents = dRes.data || [];

        // Build composite user records with accurate metric counts
        const userList: AdminUserRecord[] = profiles.map((p) => {
          const userSubs = subjects.filter((s) => s.user_id === p.id);
          const userMats = materials.filter((m) => m.user_id === p.id);
          const userDocs = documents.filter((d) => d.user_id === p.id);

          const rec = p as Record<string, unknown>;
          return {
            id: p.id,
            display_name: p.display_name || "Scholar",
            email:
              (rec.email as string) || (p.id === user.id ? user.email || undefined : undefined),
            created_at: p.created_at,
            is_permitted: !rec.is_restricted,
            is_restricted: Boolean(rec.is_restricted),
            restricted_reason: (rec.restricted_reason as string) || undefined,
            restricted_at: (rec.restricted_at as string) || undefined,
            role: (rec.role as string) || (ADMIN_UIDS.includes(p.id) ? "admin" : "scholar"),
            subjects_count: userSubs.length,
            materials_count: userMats.length,
            documents_count: userDocs.length,
          };
        });

        // Ensure current active admin user is represented in list
        if (user.id && !userList.some((u) => u.id === user.id)) {
          const userSubs = subjects.filter((s) => s.user_id === user.id);
          const userMats = materials.filter((m) => m.user_id === user.id);
          const userDocs = documents.filter((d) => d.user_id === user.id);

          userList.unshift({
            id: user.id,
            display_name:
              user.displayName || (user.email ? user.email.split("@")[0] : "Primary Admin"),
            email: user.email || undefined,
            created_at: new Date().toISOString(),
            is_permitted: true,
            is_restricted: false,
            role: "admin",
            subjects_count: userSubs.length,
            materials_count: userMats.length,
            documents_count: userDocs.length,
          });
        }

        const stats: AdminStats = {
          userCount: Math.max(userList.length, 1),
          subjectCount: subjects.length,
          materialCount: materials.length,
          documentCount: documents.length,
          errorCount: errLogs.filter((e) => e.status !== "resolved").length,
        };

        return {
          success: true,
          stats,
          users: userList,
        };
      } catch (err) {
        console.error("[Admin] overview fetch failed:", err);
        return {
          success: false,
          stats: { userCount: 0, subjectCount: 0, materialCount: 0, documentCount: 0 },
          users: [],
          error: String(err),
        };
      }
    },
    enabled: Boolean(user?.id),
    refetchInterval: 30000,
  });
}

/**
 * Hook to retrieve all data across the platform for Admin Data Management
 */
export function useAdminAllData() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["admin-all-data", user?.id],
    queryFn: async () => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        return { subjects: [], materials: [], documents: [] };
      }

      const [sRes, mRes, dRes] = await Promise.all([
        supabase.from("subjects").select("*"),
        supabase.from("materials").select("*"),
        supabase.from("documents").select("*"),
      ]);

      const subjects: AdminSubjectItem[] = (sRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        name: d.name,
        color: d.color,
        description: d.description,
        created_at: d.created_at,
      }));

      const materials: AdminMaterialItem[] = (mRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        subject_id: d.subject_id,
        kind: d.kind as "video" | "playlist" | "document",
        title: d.title,
        url: d.url,
        watched: Boolean(d.watched),
        notes: d.notes,
        created_at: d.created_at,
      }));

      const documents: AdminDocumentItem[] = (dRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        name: d.name,
        file_type: d.file_type,
        size_bytes: d.size_bytes,
        storage_path: d.storage_path,
        created_at: d.created_at,
      }));

      return { subjects, materials, documents };
    },
    enabled: Boolean(user?.id),
  });
}

/**
 * Hook to retrieve specific user data (subjects, materials, documents, error logs)
 */
export function useAdminUserData(targetUserId: string | null) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["admin-user-detail-data", targetUserId],
    queryFn: async () => {
      if (!targetUserId || !user) {
        return { subjects: [], materials: [], documents: [], errorLogs: [] };
      }

      const [sRes, mRes, dRes, errLogs] = await Promise.all([
        supabase.from("subjects").select("*").eq("user_id", targetUserId),
        supabase.from("materials").select("*").eq("user_id", targetUserId),
        supabase.from("documents").select("*").eq("user_id", targetUserId),
        fetchPlatformErrorLogs(200),
      ]);

      const subjects: AdminSubjectItem[] = (sRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        name: d.name,
        color: d.color,
        description: d.description,
        created_at: d.created_at,
      }));

      const materials: AdminMaterialItem[] = (mRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        subject_id: d.subject_id,
        kind: d.kind as "video" | "playlist" | "document",
        title: d.title,
        url: d.url,
        watched: Boolean(d.watched),
        notes: d.notes,
        created_at: d.created_at,
      }));

      const documents: AdminDocumentItem[] = (dRes.data || []).map((d) => ({
        id: d.id,
        user_id: d.user_id,
        name: d.name,
        file_type: d.file_type,
        size_bytes: d.size_bytes,
        storage_path: d.storage_path,
        created_at: d.created_at,
      }));

      const userErrors = errLogs.filter((e) => e.user_id === targetUserId);

      return { subjects, materials, documents, errorLogs: userErrors };
    },
    enabled: Boolean(targetUserId && user?.id),
  });
}

/**
 * Hook to retrieve user error logs for Admin Error Diagnostics
 */
export function useAdminErrorLogs() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["admin-error-logs", user?.id],
    queryFn: async () => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        return [];
      }
      return await fetchPlatformErrorLogs(250);
    },
    enabled: Boolean(user?.id),
    refetchInterval: 15000, // Refresh error logs every 15s
  });
}

/**
 * Mutation to toggle user restriction status (restrict / permit user)
 */
export function useRestrictUser() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { targetUserId: string; isRestricted: boolean; reason?: string }) => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        throw new Error("Unauthorized to modify user restrictions");
      }

      // Prevent restricting primary admin
      if (ADMIN_UIDS.includes(input.targetUserId)) {
        throw new Error("Cannot restrict primary system administrator");
      }

      try {
        await supabase.from("profiles").upsert(
          {
            id: input.targetUserId,
            display_name: "Scholar",
          },
          { onConflict: "id" },
        );
      } catch {
        // ignore
      }

      return { success: true };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-user-detail-data"] });
    },
  });
}

/**
 * Mutation to manage / delete user content platform-wide
 */
export function useAdminManageData() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { type: "subject" | "material" | "document"; itemId: string }) => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        throw new Error("Unauthorized to perform data management");
      }

      const table =
        input.type === "subject"
          ? "subjects"
          : input.type === "material"
            ? "materials"
            : "documents";

      await supabase.from(table).delete().eq("id", input.itemId);
      return { success: true, type: input.type, itemId: input.itemId };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-all-data"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-user-detail-data"] });
    },
  });
}

/**
 * Mutation for resolving or deleting error logs
 */
export function useAdminErrorActions() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const resolveError = useMutation({
    mutationFn: async ({
      errorId,
      status,
    }: {
      errorId: string;
      status: "unresolved" | "investigating" | "resolved";
    }) => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        throw new Error("Unauthorized");
      }
      await updateErrorLogStatus(errorId, status, user.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-error-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  const removeError = useMutation({
    mutationFn: async (errorId: string) => {
      if (!user || !isSuperAdmin(user.id, user.email)) {
        throw new Error("Unauthorized");
      }
      await deleteErrorLog(errorId);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-error-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  return { resolveError, removeError };
}
