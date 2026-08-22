import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  applyPrivateUserStateToMaterials,
  savePrivateMaterialState,
  getActiveUserId,
} from "@/lib/userPrivateState";

export type Subject = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  created_at: string;
  updated_at?: string;
};

export type MaterialKind = "video" | "playlist" | "document";

export type Material = {
  id: string;
  user_id: string;
  subject_id: string;
  kind: MaterialKind;
  title: string;
  url: string;
  youtube_id: string | null;
  playlist_id: string | null;
  watched: boolean;
  progress_seconds: number;
  duration_seconds: number;
  notes: string;
  created_at: string;
  updated_at?: string;
};

export const SUBJECT_COLORS = [
  "#7c2d2d",
  "#8a5a2b",
  "#4b5e3a",
  "#2f4858",
  "#5b4b8a",
  "#7a3b5e",
  "#3f6b64",
  "#6b6b2f",
];

export const subjectsKey = ["subjects"] as const;
export const materialsKey = (subjectId: string) => ["materials", subjectId] as const;

// Local storage caching helpers for offline-first resilience
function getLocalSubjects(userId: string): Subject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_subjects_${userId}`);
    return raw ? (JSON.parse(raw) as Subject[]) : [];
  } catch {
    return [];
  }
}

function saveLocalSubjects(userId: string, subjects: Subject[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_subjects_${userId}`, JSON.stringify(subjects));
  } catch {
    // ignore
  }
}

function getLocalMaterials(userId: string): Material[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(`atheneum_materials_${userId}`);
    return raw ? (JSON.parse(raw) as Material[]) : [];
  } catch {
    return [];
  }
}

function saveLocalMaterials(userId: string, materials: Material[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_materials_${userId}`, JSON.stringify(materials));
  } catch {
    // ignore
  }
}

export function useSubjects() {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", currentUid],
    queryFn: async (): Promise<Subject[]> => {
      const userId = getActiveUserId();
      if (!userId) return [];

      const localCached = getLocalSubjects(userId);

      try {
        const { data, error } = await supabase
          .from("subjects")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true });

        if (error) {
          console.warn("[Subjects] supabase query warning:", error);
          return localCached;
        }

        if (data) {
          const list: Subject[] = data.map((d) => ({
            id: d.id,
            user_id: d.user_id || userId,
            name: d.name || "Untitled Subject",
            description: d.description ?? null,
            color: d.color || "#2f4858",
            created_at: d.created_at || new Date().toISOString(),
            updated_at: d.updated_at || undefined,
          }));

          saveLocalSubjects(userId, list);
          return list;
        }
      } catch (err) {
        console.warn("[Subjects] supabase fetch notice:", err);
      }

      return localCached;
    },
  });
}

export function useSubject(subjectId: string) {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["subject", subjectId, currentUid],
    queryFn: async (): Promise<Subject | null> => {
      if (!subjectId) return null;
      const userId = getActiveUserId();

      try {
        const { data, error } = await supabase
          .from("subjects")
          .select("*")
          .eq("id", subjectId)
          .maybeSingle();

        if (data && !error) {
          return {
            id: data.id,
            user_id: data.user_id || userId,
            name: data.name || "Untitled Subject",
            description: data.description ?? null,
            color: data.color || "#2f4858",
            created_at: data.created_at || new Date().toISOString(),
            updated_at: data.updated_at || undefined,
          };
        }
      } catch (err) {
        console.warn("[Subject] single fetch note:", err);
      }

      const localCached = getLocalSubjects(userId);
      return localCached.find((s) => s.id === subjectId) || null;
    },
    enabled: Boolean(subjectId),
  });
}

export function useAllMaterials(options?: { enabled?: boolean }) {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["materials", "all", currentUid],
    queryFn: async (): Promise<Material[]> => {
      const userId = getActiveUserId();
      if (!userId) return [];

      const localCached = getLocalMaterials(userId);

      try {
        const { data, error } = await supabase
          .from("materials")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true });

        if (error) {
          console.warn("[Materials] supabase query warning:", error);
          return applyPrivateUserStateToMaterials(localCached, userId);
        }

        if (data) {
          const list: Material[] = data.map((d) => ({
            id: d.id,
            user_id: d.user_id || userId,
            subject_id: d.subject_id || "",
            kind: (d.kind as MaterialKind) || "video",
            title: d.title || "Untitled Material",
            url: d.url || "",
            youtube_id: d.youtube_id ?? null,
            playlist_id: d.playlist_id ?? null,
            watched: Boolean(d.watched),
            progress_seconds: Number(d.progress_seconds || 0),
            duration_seconds: Number(d.duration_seconds || 0),
            notes: d.notes || "",
            created_at: d.created_at || new Date().toISOString(),
            updated_at: d.updated_at || undefined,
          }));

          saveLocalMaterials(userId, list);
          return applyPrivateUserStateToMaterials(list, userId);
        }
      } catch (err) {
        console.warn("[Materials] all fetch note:", err);
      }

      return applyPrivateUserStateToMaterials(localCached, userId);
    },
    enabled: options?.enabled ?? true,
  });
}

export function useMaterials(subjectId: string) {
  const currentUid = getActiveUserId();
  return useQuery({
    queryKey: ["materials", "subject", subjectId, currentUid],
    queryFn: async (): Promise<Material[]> => {
      if (!subjectId) return [];
      const userId = getActiveUserId();

      const localAll = getLocalMaterials(userId);
      const localForSubject = localAll.filter((m) => m.subject_id === subjectId);

      try {
        const { data, error } = await supabase
          .from("materials")
          .select("*")
          .eq("subject_id", subjectId)
          .order("created_at", { ascending: true });

        if (error) {
          console.warn("[Materials] subject query warning:", error);
          return applyPrivateUserStateToMaterials(localForSubject, userId);
        }

        if (data) {
          const subjectMats: Material[] = data.map((d) => ({
            id: d.id,
            user_id: d.user_id || userId,
            subject_id: d.subject_id || subjectId,
            kind: (d.kind as MaterialKind) || "video",
            title: d.title || "Untitled Material",
            url: d.url || "",
            youtube_id: d.youtube_id ?? null,
            playlist_id: d.playlist_id ?? null,
            watched: Boolean(d.watched),
            progress_seconds: Number(d.progress_seconds || 0),
            duration_seconds: Number(d.duration_seconds || 0),
            notes: d.notes || "",
            created_at: d.created_at || new Date().toISOString(),
            updated_at: d.updated_at || undefined,
          }));

          const otherMats = localAll.filter((m) => m.subject_id !== subjectId);
          saveLocalMaterials(userId, [...otherMats, ...subjectMats]);
          return applyPrivateUserStateToMaterials(subjectMats, userId);
        }
      } catch (err) {
        console.warn("[Materials] subject network note:", err);
      }

      return applyPrivateUserStateToMaterials(localForSubject, userId);
    },
    enabled: Boolean(subjectId),
  });
}

export function subjectProgress(materials: Material[]) {
  const total = materials.length;
  const done = materials.filter((m) => m.watched).length;
  return { total, done, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}

export function useCreateSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; description: string; color: string }) => {
      const userId = getActiveUserId();
      if (!userId) throw new Error("Not signed in to Atheneum");

      const id = `subj_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newSubject: Subject = {
        id,
        user_id: userId,
        name: input.name.trim(),
        description: input.description.trim() || null,
        color: input.color || "#2f4858",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Update local storage cache immediately
      const cached = getLocalSubjects(userId);
      saveLocalSubjects(userId, [...cached, newSubject]);

      try {
        await supabase.from("subjects").insert({
          id,
          user_id: userId,
          name: newSubject.name,
          description: newSubject.description,
          color: newSubject.color,
          created_at: newSubject.created_at,
          updated_at: newSubject.updated_at,
        });
      } catch (err) {
        console.warn("[Subjects] create supabase notice:", err);
      }
      return newSubject;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: subjectsKey }),
  });
}

export function useUpdateSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Subject> & { id: string }) => {
      const userId = getActiveUserId();

      // Update local storage cache
      const cached = getLocalSubjects(userId);
      const updated = cached.map((s) =>
        s.id === id
          ? {
              ...s,
              ...patch,
              updated_at: new Date().toISOString(),
            }
          : s,
      );
      saveLocalSubjects(userId, updated);

      const updatePayload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (patch.name !== undefined) updatePayload.name = patch.name;
      if (patch.description !== undefined) updatePayload.description = patch.description;
      if (patch.color !== undefined) updatePayload.color = patch.color;

      try {
        await supabase.from("subjects").update(updatePayload).eq("id", id);
      } catch (err) {
        console.warn("[Subjects] update supabase notice:", err);
      }
    },
    onSuccess: (_d, vars) => {
      void qc.invalidateQueries({ queryKey: subjectsKey });
      void qc.invalidateQueries({ queryKey: ["subject", vars.id] });
    },
  });
}

export function useDeleteSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();

      // Update local storage cache
      const cachedSubjects = getLocalSubjects(userId);
      saveLocalSubjects(
        userId,
        cachedSubjects.filter((s) => s.id !== id),
      );

      const cachedMaterials = getLocalMaterials(userId);
      saveLocalMaterials(
        userId,
        cachedMaterials.filter((m) => m.subject_id !== id),
      );

      try {
        await supabase.from("materials").delete().eq("subject_id", id);
        await supabase.from("subjects").delete().eq("id", id);
      } catch (err) {
        console.warn("[Subjects] delete supabase notice:", err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: subjectsKey });
      void qc.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useCreateMaterial(subjectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      kind: MaterialKind;
      title: string;
      url: string;
      youtube_id: string | null;
      playlist_id: string | null;
    }) => {
      const userId = getActiveUserId();
      if (!userId) throw new Error("Not signed in to Atheneum");

      const id = `mat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newMaterial: Material = {
        id,
        user_id: userId,
        subject_id: subjectId,
        kind: input.kind,
        title: input.title.trim(),
        url: input.url.trim(),
        youtube_id: input.youtube_id || null,
        playlist_id: input.playlist_id || null,
        watched: false,
        progress_seconds: 0,
        duration_seconds: 0,
        notes: "",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      // Update local storage cache
      const cached = getLocalMaterials(userId);
      saveLocalMaterials(userId, [...cached, newMaterial]);

      try {
        await supabase.from("materials").insert({
          id,
          user_id: userId,
          subject_id: subjectId,
          kind: newMaterial.kind,
          title: newMaterial.title,
          url: newMaterial.url,
          youtube_id: newMaterial.youtube_id,
          playlist_id: newMaterial.playlist_id,
          watched: newMaterial.watched,
          progress_seconds: newMaterial.progress_seconds,
          duration_seconds: newMaterial.duration_seconds,
          notes: newMaterial.notes,
          created_at: newMaterial.created_at,
          updated_at: newMaterial.updated_at,
        });
      } catch (err) {
        console.warn("[Materials] create supabase notice:", err);
      }
      return newMaterial;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["materials"] });
      void qc.invalidateQueries({ queryKey: subjectsKey });
    },
  });
}

export function useUpdateMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Material> & { id: string }) => {
      const userId = getActiveUserId();

      // 1. Save to user's isolated private state cache
      savePrivateMaterialState(id, {
        watched: patch.watched,
        progress_seconds: patch.progress_seconds,
        duration_seconds: patch.duration_seconds,
        notes: patch.notes,
      });

      // 2. Update local storage cache
      const cached = getLocalMaterials(userId);
      const updated = cached.map((m) =>
        m.id === id
          ? {
              ...m,
              ...patch,
              updated_at: new Date().toISOString(),
            }
          : m,
      );
      saveLocalMaterials(userId, updated);

      // 3. Update the material record in Supabase
      const updatePayload: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (patch.title !== undefined) updatePayload.title = patch.title;
      if (patch.url !== undefined) updatePayload.url = patch.url;
      if (patch.kind !== undefined) updatePayload.kind = patch.kind;
      if (patch.youtube_id !== undefined) updatePayload.youtube_id = patch.youtube_id;
      if (patch.playlist_id !== undefined) updatePayload.playlist_id = patch.playlist_id;
      if (patch.watched !== undefined) updatePayload.watched = patch.watched;
      if (patch.progress_seconds !== undefined)
        updatePayload.progress_seconds = patch.progress_seconds;
      if (patch.duration_seconds !== undefined)
        updatePayload.duration_seconds = patch.duration_seconds;
      if (patch.notes !== undefined) updatePayload.notes = patch.notes;

      try {
        await supabase.from("materials").update(updatePayload).eq("id", id);
      } catch (err) {
        console.warn("[Materials] update supabase notice:", err);
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["materials"] }),
  });
}

export function useDeleteMaterial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();

      // Update local storage cache
      const cached = getLocalMaterials(userId);
      saveLocalMaterials(
        userId,
        cached.filter((m) => m.id !== id),
      );

      try {
        await supabase.from("materials").delete().eq("id", id);
      } catch (err) {
        console.warn("[Materials] delete supabase notice:", err);
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["materials"] }),
  });
}

/** Fire-and-forget progress save isolated to active user's private store */
export async function saveProgress(
  id: string,
  progress: number,
  duration: number,
  userId?: string,
) {
  const p = Math.floor(progress);
  const d = Math.floor(duration);
  const targetUid = userId || getActiveUserId();

  savePrivateMaterialState(id, { progress_seconds: p, duration_seconds: d }, targetUid);

  try {
    await supabase
      .from("materials")
      .update({
        progress_seconds: p,
        duration_seconds: d,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
  } catch {
    // Non-critical; private user state is already safely stored
  }
}

/* ---------------------------------------------------------------- *
 * Notification preferences
 * ---------------------------------------------------------------- */

export type ReminderFrequency = "daily" | "weekly";

export type NotificationSettings = {
  user_id: string;
  new_material_email: boolean;
  watch_reminder_email: boolean;
  reminder_frequency: ReminderFrequency;
  contact_email: string | null;
  updated_at: string;
};

export const notificationSettingsKey = ["notification-settings"] as const;

export function useNotificationSettings() {
  return useQuery({
    queryKey: notificationSettingsKey,
    queryFn: async (): Promise<NotificationSettings | null> => {
      const userId = getActiveUserId();
      if (!userId) return null;

      try {
        const { data, error } = await supabase
          .from("notification_settings")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();

        if (data && !error) {
          return {
            user_id: userId,
            new_material_email: data.new_material_email ?? true,
            watch_reminder_email: data.watch_reminder_email ?? true,
            reminder_frequency: (data.reminder_frequency as ReminderFrequency) || "weekly",
            contact_email: data.contact_email || null,
            updated_at: data.updated_at || new Date().toISOString(),
          };
        }

        const defaultSettings: NotificationSettings = {
          user_id: userId,
          new_material_email: true,
          watch_reminder_email: true,
          reminder_frequency: "weekly",
          contact_email: null,
          updated_at: new Date().toISOString(),
        };
        return defaultSettings;
      } catch (err) {
        console.warn("[Notifications] note:", err);
        return {
          user_id: userId,
          new_material_email: true,
          watch_reminder_email: true,
          reminder_frequency: "weekly",
          contact_email: null,
          updated_at: new Date().toISOString(),
        };
      }
    },
  });
}

export function useUpdateNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Omit<NotificationSettings, "user_id" | "updated_at">>) => {
      const userId = getActiveUserId();
      if (!userId) throw new Error("You need to be signed in to Atheneum.");

      try {
        await supabase.from("notification_settings").upsert(
          {
            user_id: userId,
            ...patch,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      } catch (err) {
        console.warn("[Notifications update] note:", err);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationSettingsKey }),
  });
}
