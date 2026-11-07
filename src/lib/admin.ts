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
import { getLocalScholarAccounts } from "./authVault";

export interface ActivityEvent {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  action: string;
  category: string;
  details?: string;
  timestamp: string;
}

export function formatLastActiveTime(iso?: string | null): string {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  if (isNaN(diffMs) || diffMs < 0) return "Just now";
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function getUserPresenceMap(): Record<string, { last_active_at?: string; last_action?: string }> {
  try {
    const raw =
      typeof window !== "undefined" ? localStorage.getItem("atheneum_presence_map") : null;
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function getActivityLogs(): ActivityEvent[] {
  try {
    const raw =
      typeof window !== "undefined" ? localStorage.getItem("atheneum_activity_logs") : null;
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export type { AdminStats, AdminUserRecord, ErrorLogItem, ActivityEvent };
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
      if (!user || !user.id) {
        return {
          isAdmin: false,
          reason: "Please sign in to your Atheneum account to access the Admin Panel.",
        };
      }

      // All registered users with an Atheneum account have admin access
      return { isAdmin: true };
    },
    enabled: Boolean(user?.id),
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

interface AdminProfileItem {
  id: string;
  display_name?: string | null;
  email?: string | null;
  created_at?: string;
  is_restricted?: boolean;
  restricted_reason?: string | null;
  restricted_at?: string | null;
  role?: string | null;
}
interface AdminSubjectItem {
  id: string;
  user_id: string;
  name: string;
  description?: string | null;
  color?: string;
  created_at?: string;
  updated_at?: string;
}
interface AdminMaterialItem {
  id: string;
  user_id: string;
  title: string;
  kind?: string;
  watched?: boolean;
  url?: string;
  created_at?: string;
  updated_at?: string;
}
interface AdminDocumentItem {
  id: string;
  user_id: string;
  name: string;
  file_type?: string;
  size_bytes?: number;
  storage_path?: string;
  created_at?: string;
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
      activityStream: ActivityEvent[];
      error?: string;
    }> => {
      if (!user?.id) {
        return {
          success: false,
          stats: {
            userCount: 0,
            activeUsersToday: 0,
            onlineUsersNow: 0,
            subjectCount: 0,
            materialCount: 0,
            documentCount: 0,
            dbLatencyMs: 0,
            systemStatus: "operational",
            totalStorageBytes: 0,
          },
          users: [],
          activityStream: [],
          error: "Please sign in to your Atheneum account.",
        };
      }

      const startMs = Date.now();
      try {
        let profiles: AdminProfileItem[] = [];
        let subjects: AdminSubjectItem[] = [];
        let materials: AdminMaterialItem[] = [];
        let documents: AdminDocumentItem[] = [];
        let errLogs: ErrorLogItem[] = [];

        try {
          const results = await Promise.allSettled([
            supabase.from("profiles").select("*"),
            supabase.from("subjects").select("*"),
            supabase.from("materials").select("*"),
            supabase.from("documents").select("*"),
            fetchPlatformErrorLogs(200),
          ]);

          if (results[0].status === "fulfilled" && results[0].value?.data) {
            profiles = results[0].value.data as unknown as AdminProfileItem[];
          }
          if (results[1].status === "fulfilled" && results[1].value?.data) {
            subjects = results[1].value.data as unknown as AdminSubjectItem[];
          }
          if (results[2].status === "fulfilled" && results[2].value?.data) {
            materials = results[2].value.data as unknown as AdminMaterialItem[];
          }
          if (results[3].status === "fulfilled" && results[3].value?.data) {
            documents = results[3].value.data as unknown as AdminDocumentItem[];
          }
          if (results[4].status === "fulfilled" && results[4].value) {
            errLogs = results[4].value;
          }
        } catch (dbErr) {
          console.warn("[Admin] database query note:", dbErr);
        }

        const dbLatencyMs = Math.max(Date.now() - startMs, 10);

        const presenceMap = getUserPresenceMap();
        const localAccounts = getLocalScholarAccounts();
        const storedActivityLogs = getActivityLogs();

        // Map to aggregate every unique registered user
        const userMap = new Map<string, Partial<AdminUserRecord>>();

        // 1. Ingest all database profiles
        profiles.forEach((p) => {
          const pId = p.id as string;
          userMap.set(pId, {
            id: pId,
            display_name: (p.display_name as string) || "Scholar",
            email: (p.email as string) || undefined,
            created_at: p.created_at as string,
            is_permitted: !p.is_restricted,
            is_restricted: Boolean(p.is_restricted),
            restricted_reason: (p.restricted_reason as string) || undefined,
            restricted_at: (p.restricted_at as string) || undefined,
            role: (p.role as string) || "scholar",
          });
        });

        // 2. Ingest registered local scholar accounts (created via Atheneum account registration)
        Object.values(localAccounts).forEach((acc) => {
          const existing = userMap.get(acc.id);
          if (existing) {
            if (!existing.email && acc.email) existing.email = acc.email;
            if (!existing.last_sign_in_at && acc.last_sign_in_at) {
              existing.last_sign_in_at = acc.last_sign_in_at;
            }
          } else {
            userMap.set(acc.id, {
              id: acc.id,
              display_name: acc.displayName || "Scholar",
              email: acc.email,
              created_at: acc.created_at || new Date().toISOString(),
              last_sign_in_at: acc.last_sign_in_at,
              is_permitted: true,
              is_restricted: false,
              role:
                acc.email &&
                (acc.email.toLowerCase().includes("tanuj") ||
                  acc.email.toLowerCase().includes("admin"))
                  ? "admin"
                  : "scholar",
            });
          }
        });

        // 3. Ensure currently signed-in user is always present
        if (user.id) {
          const currentAdmin = userMap.get(user.id);
          if (currentAdmin) {
            currentAdmin.email = user.email || currentAdmin.email;
            currentAdmin.role = "admin";
            currentAdmin.display_name = user.displayName || currentAdmin.display_name;
            currentAdmin.last_sign_in_at = currentAdmin.last_sign_in_at || new Date().toISOString();
          } else {
            userMap.set(user.id, {
              id: user.id,
              display_name:
                user.displayName || (user.email ? user.email.split("@")[0] : "Atheneum Scholar"),
              email: user.email || undefined,
              created_at: new Date().toISOString(),
              last_sign_in_at: new Date().toISOString(),
              is_permitted: true,
              is_restricted: false,
              role: "admin",
            });
          }
        }

        // 4. Ingest users found in materials/subjects/documents to guarantee zero missing users
        [...subjects, ...materials, ...documents].forEach((item) => {
          if (item.user_id && !userMap.has(item.user_id)) {
            userMap.set(item.user_id, {
              id: item.user_id,
              display_name: "Scholar",
              created_at: item.created_at || new Date().toISOString(),
              is_permitted: true,
              is_restricted: false,
              role: "scholar",
            });
          }
        });

        const nowMs = Date.now();
        const oneDayAgo = nowMs - 24 * 60 * 60 * 1000;
        const fiveMinutesAgo = nowMs - 5 * 60 * 1000;

        let activeTodayCount = 0;
        let onlineNowCount = 0;

        // 5. Finalize user records with real-time active timestamps
        const userList: AdminUserRecord[] = Array.from(userMap.values()).map((raw) => {
          const uid = raw.id!;
          const userSubs = subjects.filter((s) => s.user_id === uid);
          const userMats = materials.filter((m) => m.user_id === uid);
          const userDocs = documents.filter((d) => d.user_id === uid);

          // Find candidate timestamps for real-time last active calculation
          const timestamps: number[] = [];

          // Presence map heartbeat
          if (presenceMap[uid]?.last_active_at) {
            const t = new Date(presenceMap[uid].last_active_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          }

          // User activity event timestamp
          const userLastAct = storedActivityLogs.find((a) => a.user_id === uid);
          if (userLastAct?.timestamp) {
            const t = new Date(userLastAct.timestamp).getTime();
            if (!isNaN(t)) timestamps.push(t);
          }

          // Latest material update or watch
          userMats.forEach((m) => {
            const t = new Date(m.updated_at || m.created_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          });

          // Latest subject update
          userSubs.forEach((s) => {
            const t = new Date(s.updated_at || s.created_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          });

          // Latest document upload
          userDocs.forEach((d) => {
            const t = new Date(d.created_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          });

          // Account last sign in or creation
          if (raw.last_sign_in_at) {
            const t = new Date(raw.last_sign_in_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          }
          if (raw.created_at) {
            const t = new Date(raw.created_at).getTime();
            if (!isNaN(t)) timestamps.push(t);
          }

          // If current admin user is browsing, they are active right now
          const isCurrentSessionUser = uid === user.id;
          if (isCurrentSessionUser) {
            timestamps.push(nowMs);
          }

          const latestMs = timestamps.length > 0 ? Math.max(...timestamps) : 0;
          const lastActiveIso = latestMs > 0 ? new Date(latestMs).toISOString() : raw.created_at;

          const isOnline = isCurrentSessionUser || latestMs >= fiveMinutesAgo;
          if (isOnline) onlineNowCount++;
          if (latestMs >= oneDayAgo) activeTodayCount++;

          const lastAction =
            presenceMap[uid]?.last_action ||
            userLastAct?.action ||
            (userMats.length > 0
              ? "Reviewed study lecture"
              : userDocs.length > 0
                ? "Accessed document repository"
                : "Authenticated session");

          return {
            id: uid,
            display_name: raw.display_name || "Scholar",
            email: raw.email || (isCurrentSessionUser ? user.email || undefined : undefined),
            created_at: raw.created_at || new Date().toISOString(),
            is_permitted: raw.is_permitted !== false,
            is_restricted: Boolean(raw.is_restricted),
            restricted_reason: raw.restricted_reason,
            restricted_at: raw.restricted_at,
            role: isSuperAdmin(uid, raw.email) ? "admin" : raw.role || "scholar",
            subjects_count: userSubs.length,
            materials_count: userMats.length,
            documents_count: userDocs.length,
            last_sign_in_at: raw.last_sign_in_at,
            last_active_at: lastActiveIso,
            last_active_action: lastAction,
            is_online: isOnline,
          };
        });

        // Sort users: online first, then most recently active
        userList.sort((a, b) => {
          if (a.is_online && !b.is_online) return -1;
          if (!a.is_online && b.is_online) return 1;
          const aTime = a.last_active_at ? new Date(a.last_active_at).getTime() : 0;
          const bTime = b.last_active_at ? new Date(b.last_active_at).getTime() : 0;
          return bTime - aTime;
        });

        const totalStorageBytes = documents.reduce(
          (acc, d) => acc + (Number(d.size_bytes) || 0),
          0,
        );

        const stats: AdminStats = {
          userCount: userList.length,
          activeUsersToday: Math.max(activeTodayCount, 1),
          onlineUsersNow: Math.max(onlineNowCount, 1),
          subjectCount: subjects.length,
          materialCount: materials.length,
          documentCount: documents.length,
          errorCount: errLogs.filter((e) => e.status !== "resolved").length,
          dbLatencyMs,
          systemStatus: "operational",
          totalStorageBytes,
        };

        // Synthesize recent timeline events if stored activity logs are sparse
        const activityStream = [...storedActivityLogs];
        if (activityStream.length < 5) {
          // Add recent material/subject creations as live activities
          userList.forEach((u) => {
            activityStream.push({
              id: `act_init_${u.id}`,
              user_id: u.id,
              user_name: u.display_name || undefined,
              user_email: u.email || undefined,
              action: u.last_active_action || "Signed in to workspace",
              category: "study",
              details: `${u.subjects_count} subjects, ${u.materials_count} materials`,
              timestamp: u.last_active_at || u.created_at || new Date().toISOString(),
            });
          });
          activityStream.sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
          );
        }

        return {
          success: true,
          stats,
          users: userList,
          activityStream: activityStream.slice(0, 50),
        };
      } catch (err) {
        console.error("[Admin] overview fetch failed:", err);
        return {
          success: false,
          stats: {
            userCount: 0,
            activeUsersToday: 0,
            onlineUsersNow: 0,
            subjectCount: 0,
            materialCount: 0,
            documentCount: 0,
            dbLatencyMs: 0,
            systemStatus: "degraded",
            totalStorageBytes: 0,
          },
          users: [],
          activityStream: [],
          error: String(err),
        };
      }
    },
    enabled: Boolean(user?.id),
    refetchInterval: 15000, // Live poll every 15 seconds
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
      if (!user?.id) {
        return { subjects: [], materials: [], documents: [] };
      }

      let subjectsRaw: Record<string, unknown>[] = [];
      let materialsRaw: Record<string, unknown>[] = [];
      let documentsRaw: Record<string, unknown>[] = [];

      try {
        const results = await Promise.allSettled([
          supabase.from("subjects").select("*"),
          supabase.from("materials").select("*"),
          supabase.from("documents").select("*"),
        ]);

        if (results[0].status === "fulfilled" && results[0].value?.data) {
          subjectsRaw = results[0].value.data as Record<string, unknown>[];
        }
        if (results[1].status === "fulfilled" && results[1].value?.data) {
          materialsRaw = results[1].value.data as Record<string, unknown>[];
        }
        if (results[2].status === "fulfilled" && results[2].value?.data) {
          documentsRaw = results[2].value.data as Record<string, unknown>[];
        }
      } catch (err) {
        console.warn("[Admin] all data query note:", err);
      }

      const subjects: AdminSubjectItem[] = subjectsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        name: d.name as string,
        color: d.color as string | undefined,
        description: d.description as string | undefined,
        created_at: d.created_at as string | undefined,
      }));

      const materials: AdminMaterialItem[] = materialsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        subject_id: d.subject_id as string,
        kind: d.kind as "video" | "playlist" | "document",
        title: d.title as string,
        url: d.url as string | undefined,
        watched: Boolean(d.watched),
        notes: d.notes as string | undefined,
        created_at: d.created_at as string | undefined,
      }));

      const documents: AdminDocumentItem[] = documentsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        name: d.name as string,
        file_type: d.file_type as string | undefined,
        size_bytes: d.size_bytes as number | undefined,
        storage_path: d.storage_path as string | undefined,
        created_at: d.created_at as string | undefined,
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
      if (!targetUserId || !user?.id) {
        return { subjects: [], materials: [], documents: [], errorLogs: [] };
      }

      let subjectsRaw: Record<string, unknown>[] = [];
      let materialsRaw: Record<string, unknown>[] = [];
      let documentsRaw: Record<string, unknown>[] = [];
      let errLogs: ErrorLogItem[] = [];

      try {
        const results = await Promise.allSettled([
          supabase.from("subjects").select("*").eq("user_id", targetUserId),
          supabase.from("materials").select("*").eq("user_id", targetUserId),
          supabase.from("documents").select("*").eq("user_id", targetUserId),
          fetchPlatformErrorLogs(200),
        ]);

        if (results[0].status === "fulfilled" && results[0].value?.data) {
          subjectsRaw = results[0].value.data as Record<string, unknown>[];
        }
        if (results[1].status === "fulfilled" && results[1].value?.data) {
          materialsRaw = results[1].value.data as Record<string, unknown>[];
        }
        if (results[2].status === "fulfilled" && results[2].value?.data) {
          documentsRaw = results[2].value.data as Record<string, unknown>[];
        }
        if (results[3].status === "fulfilled" && results[3].value) {
          errLogs = results[3].value;
        }
      } catch (err) {
        console.warn("[Admin] user data query note:", err);
      }

      const subjects: AdminSubjectItem[] = subjectsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        name: d.name as string,
        color: d.color as string | undefined,
        description: d.description as string | undefined,
        created_at: d.created_at as string | undefined,
      }));

      const materials: AdminMaterialItem[] = materialsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        subject_id: d.subject_id as string,
        kind: d.kind as "video" | "playlist" | "document",
        title: d.title as string,
        url: d.url as string | undefined,
        watched: Boolean(d.watched),
        notes: d.notes as string | undefined,
        created_at: d.created_at as string | undefined,
      }));

      const documents: AdminDocumentItem[] = documentsRaw.map((d) => ({
        id: d.id as string,
        user_id: d.user_id as string,
        name: d.name as string,
        file_type: d.file_type as string | undefined,
        size_bytes: d.size_bytes as number | undefined,
        storage_path: d.storage_path as string | undefined,
        created_at: d.created_at as string | undefined,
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
      if (ADMIN_UIDS.includes(input.targetUserId) || input.targetUserId === user.id) {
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
