import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getActiveUserId, savePrivateMaterialState } from "@/lib/userPrivateState";
import { auth } from "@/lib/firebase";
import {
  fetchUserSubjectsFromFirestore,
  upsertSubjectInFirestore,
  deleteSubjectInFirestore,
  fetchUserMaterialsFromFirestore,
  upsertMaterialInFirestore,
  upsertUserMaterialStateInFirestore,
} from "@/lib/firestoreStore";
import { syncVaultSnapshotToPcFolder } from "@/lib/pcStorage";

export type Subject = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  icon?: string;
  exam_date?: string;
  target_hours?: number;
  created_at: string;
  updated_at?: string;
};

export type SubjectSortMode = "recent" | "exam" | "alphabetical";

export type MaterialKind = "video" | "playlist" | "document";

export type BookChapter = {
  id: string;
  kind: "document" | "video" | "playlist" | "link";
  title: string;
  url: string;
  youtube_id?: string | null;
  playlist_id?: string | null;
  notes?: string;
  completed: boolean;
  created_at: string;
};

export type Material = {
  id: string;
  user_id: string;
  subject_id: string;
  kind: MaterialKind;
  title: string;
  url: string;
  youtube_id: string | null;
  playlist_id: string | null;
  playlist_index?: number;
  playlist_video_id?: string | null;
  watched: boolean;
  progress_seconds: number;
  duration_seconds: number;
  notes: string;
  position?: number;
  chapters?: BookChapter[];
  created_at: string;
  updated_at?: string;
};

export const SUBJECT_COLORS = [
  "#2563EB", // Atelier Cobalt Blue
  "#DC2626", // Atelier Crimson Red
  "#EAB308", // Atelier Ochre Yellow
  "#1D4ED8", // Deep Sapphire
  "#B91C1C", // Cardinal Red
  "#CA8A04", // Warm Mustard
  "#334155", // Charcoal Slate
  "#0F766E", // Studio Verdigris
];

export const subjectsKey = ["subjects"] as const;
export const materialsKey = (subjectId: string) => ["materials", subjectId] as const;
export const allMaterialsKey = ["materials", "all"] as const;

const STORAGE_EVENT = "atheneum_store_updated";

function notifyChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT));
  }
}

const LEGACY_SUBJECT_IDS = new Set([
  "sub-cs-foundations",
  "sub-math-analysis",
  "sub-physics-quantum",
  "sub-neurobiology",
]);

const LEGACY_MATERIAL_IDS = new Set([
  "mat-cs-1",
  "mat-cs-2",
  "mat-cs-3",
  "mat-math-1",
  "mat-math-2",
  "mat-math-3",
  "mat-phys-1",
  "mat-phys-2",
  "mat-neuro-1",
]);

export const INITIAL_SUBJECTS: Subject[] = [];

export const INITIAL_MATERIALS: Material[] = [];

export function sortSubjects(subjects: Subject[], mode: SubjectSortMode = "recent"): Subject[] {
  return [...subjects].sort((a, b) => {
    if (mode === "alphabetical") {
      return (a.name || "").localeCompare(b.name || "");
    }
    if (mode === "exam") {
      const exA = a.exam_date ? new Date(a.exam_date).getTime() : Number.MAX_SAFE_INTEGER;
      const exB = b.exam_date ? new Date(b.exam_date).getTime() : Number.MAX_SAFE_INTEGER;
      if (exA !== exB) return exA - exB;
    }
    const tA = new Date(a.updated_at || a.created_at || 0).getTime();
    const tB = new Date(b.updated_at || b.created_at || 0).getTime();
    if (tB !== tA) return tB - tA;
    return (a.name || "").localeCompare(b.name || "");
  });
}

export function sortMaterials(materials: Material[]): Material[] {
  const kindOrder: Record<MaterialKind, number> = { document: 0, video: 1, playlist: 2 };
  return [...materials].sort((a, b) => {
    const posA =
      a.position !== undefined && a.position !== null ? a.position : Number.MAX_SAFE_INTEGER;
    const posB =
      b.position !== undefined && b.position !== null ? b.position : Number.MAX_SAFE_INTEGER;
    if (posA !== posB) return posA - posB;
    const kA = kindOrder[a.kind] ?? 3;
    const kB = kindOrder[b.kind] ?? 3;
    if (kA !== kB) return kA - kB;
    const timeA = new Date(a.created_at || 0).getTime();
    const timeB = new Date(b.created_at || 0).getTime();
    return timeA - timeB;
  });
}

function clearLegacyDefaultsOnce(userId: string) {
  if (typeof window === "undefined") return;
  const flagKey = `atheneum_cleared_defaults_v1_${userId}`;
  try {
    if (localStorage.getItem(flagKey)) return;
    localStorage.setItem(flagKey, "1");

    const rawSubjects = localStorage.getItem(`atheneum_subjects_${userId}`);
    if (rawSubjects) {
      const parsed = JSON.parse(rawSubjects);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((s: Subject) => !LEGACY_SUBJECT_IDS.has(s?.id));
        if (filtered.length !== parsed.length) {
          localStorage.setItem(`atheneum_subjects_${userId}`, JSON.stringify(filtered));
        }
      }
    }

    const rawMaterials = localStorage.getItem(`atheneum_materials_${userId}`);
    if (rawMaterials) {
      const parsed = JSON.parse(rawMaterials);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter(
          (m: Material) =>
            !LEGACY_MATERIAL_IDS.has(m?.id) && !LEGACY_SUBJECT_IDS.has(m?.subject_id),
        );
        if (filtered.length !== parsed.length) {
          localStorage.setItem(`atheneum_materials_${userId}`, JSON.stringify(filtered));
        }
      }
    }
  } catch {
    // ignore storage access issues
  }
}

export function getStoredSubjects(userId: string): Subject[] {
  if (typeof window === "undefined") return [];
  clearLegacyDefaultsOnce(userId);
  try {
    const raw = localStorage.getItem(`atheneum_subjects_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return sortSubjects(parsed);
    }
  } catch (err) {
    console.warn("[StudyStore] error reading subjects", err);
  }
  return [];
}

export function setStoredSubjects(userId: string, subjects: Subject[]) {
  if (typeof window === "undefined") return;
  try {
    const sorted = sortSubjects(subjects);
    localStorage.setItem(`atheneum_subjects_${userId}`, JSON.stringify(sorted));
    void syncVaultSnapshotToPcFolder(userId);
    notifyChange();
  } catch (err) {
    console.warn("[StudyStore] error saving subjects", err);
  }
}

export function getStoredMaterials(userId: string): Material[] {
  if (typeof window === "undefined") return [];
  clearLegacyDefaultsOnce(userId);
  try {
    const raw = localStorage.getItem(`atheneum_materials_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return sortMaterials(parsed);
    }
  } catch (err) {
    console.warn("[StudyStore] error reading materials", err);
  }
  return [];
}

export function setStoredMaterials(userId: string, materials: Material[]) {
  if (typeof window === "undefined") return;
  try {
    const sorted = sortMaterials(materials);
    localStorage.setItem(`atheneum_materials_${userId}`, JSON.stringify(sorted));
    void syncVaultSnapshotToPcFolder(userId);
    notifyChange();
  } catch (err) {
    console.warn("[StudyStore] error saving materials", err);
  }
}

export type SaveProgressResult = {
  success: boolean;
  error?: Error | null;
};

function isFirebaseSyncActive(userId: string): boolean {
  const u = auth.currentUser;
  return Boolean(
    typeof window !== "undefined" && u && u.uid === userId && u.emailVerified && !u.isAnonymous,
  );
}

export async function saveProgress(
  materialId: string,
  progressSeconds: number,
  durationSeconds?: number,
  playlistData?: { playlist_index?: number; playlist_video_id?: string | null },
): Promise<SaveProgressResult> {
  try {
    const userId = getActiveUserId();
    const current = getStoredMaterials(userId);
    const updated = current.map((m) => {
      if (m.id !== materialId) return m;
      return {
        ...m,
        progress_seconds: Math.floor(progressSeconds),
        duration_seconds:
          durationSeconds && durationSeconds > 0 ? Math.floor(durationSeconds) : m.duration_seconds,
        ...(playlistData?.playlist_index !== undefined
          ? { playlist_index: playlistData.playlist_index }
          : {}),
        ...(playlistData?.playlist_video_id !== undefined
          ? { playlist_video_id: playlistData.playlist_video_id }
          : {}),
        updated_at: new Date().toISOString(),
      };
    });
    setStoredMaterials(userId, updated);

    savePrivateMaterialState(materialId, {
      progress_seconds: Math.floor(progressSeconds),
      ...(playlistData?.playlist_index !== undefined
        ? { playlist_index: playlistData.playlist_index }
        : {}),
    });

    if (isFirebaseSyncActive(userId)) {
      const mat = updated.find((m) => m.id === materialId);
      if (mat) {
        await upsertUserMaterialStateInFirestore(userId, materialId, {
          watched: mat.watched,
          progressSeconds: mat.progress_seconds,
          playlistIndex: mat.playlist_index,
          notes: mat.notes,
        });
        if (durationSeconds && durationSeconds > 0) {
          await upsertMaterialInFirestore(mat);
        }
      }
    }

    return { success: true, error: null };
  } catch (err) {
    const errObj = err instanceof Error ? err : new Error(String(err));
    return { success: false, error: errObj };
  }
}

function mergeSubjectsPreservingLocal(remote: Subject[], local: Subject[]): Subject[] {
  const byId = new Map<string, Subject>();
  for (const s of local) byId.set(s.id, s);
  for (const r of remote) {
    const existing = byId.get(r.id);
    if (!existing) {
      byId.set(r.id, r);
    } else {
      const localTime = new Date(existing.updated_at || existing.created_at || 0).getTime();
      const remoteTime = new Date(r.updated_at || r.created_at || 0).getTime();
      byId.set(r.id, localTime > remoteTime ? { ...r, ...existing } : { ...existing, ...r });
    }
  }
  return Array.from(byId.values());
}

function mergeMaterialsPreservingLocal(remote: Material[], local: Material[]): Material[] {
  const byId = new Map<string, Material>();
  for (const m of local) byId.set(m.id, m);
  for (const r of remote) {
    const existing = byId.get(r.id);
    if (!existing) {
      byId.set(r.id, r);
    } else {
      const localTime = new Date(existing.updated_at || existing.created_at || 0).getTime();
      const remoteTime = new Date(r.updated_at || r.created_at || 0).getTime();
      const base = localTime > remoteTime ? { ...r, ...existing } : { ...existing, ...r };
      // Always preserve PC-local book chapters (Firestore schema does not store nested chapters)
      const chapters =
        existing.chapters && existing.chapters.length > 0 ? existing.chapters : r.chapters;
      byId.set(r.id, chapters ? { ...base, chapters } : base);
    }
  }
  return Array.from(byId.values());
}

const attemptedSubjectBackfill = new Set<string>();
const attemptedMaterialBackfill = new Set<string>();

export function useSubjects(sortMode: SubjectSortMode = "recent") {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", userId],
    queryFn: async () => {
      const local = getStoredSubjects(userId);
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserSubjectsFromFirestore(userId);
          const cleanedRemote = remote.filter((s) => !LEGACY_SUBJECT_IDS.has(s.id));
          if (cleanedRemote.length > 0) {
            const merged = mergeSubjectsPreservingLocal(cleanedRemote, local);
            setStoredSubjects(userId, merged);
            return merged;
          }
          if (local.length > 0 && !attemptedSubjectBackfill.has(userId)) {
            attemptedSubjectBackfill.add(userId);
            await Promise.all(local.map((s) => upsertSubjectInFirestore(s)));
          }
        } catch {
          // fall back cleanly to PC storage
        }
      }
      return local;
    },
    select: (data) => sortSubjects(data, sortMode),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });
}

export function useSubject(subjectId: string) {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", userId, "single", subjectId],
    queryFn: async () => {
      const local = getStoredSubjects(userId);
      const foundLocal = local.find((s) => s.id === subjectId);
      if (foundLocal) return foundLocal;
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserSubjectsFromFirestore(userId);
          if (remote.length > 0) {
            const merged = mergeSubjectsPreservingLocal(
              remote.filter((s) => !LEGACY_SUBJECT_IDS.has(s.id)),
              local,
            );
            setStoredSubjects(userId, merged);
            return merged.find((s) => s.id === subjectId) || null;
          }
        } catch {
          // ignore
        }
      }
      return null;
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}

export function useMaterials(subjectId: string) {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["materials", "all", userId],
    queryFn: async () => {
      const local = sortMaterials(getStoredMaterials(userId));
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserMaterialsFromFirestore(userId);
          const cleanedRemote = remote.filter(
            (m) => !LEGACY_MATERIAL_IDS.has(m.id) && !LEGACY_SUBJECT_IDS.has(m.subject_id),
          );
          if (cleanedRemote.length > 0) {
            const merged = sortMaterials(mergeMaterialsPreservingLocal(cleanedRemote, local));
            setStoredMaterials(userId, merged);
            return merged;
          }
          if (local.length > 0 && !attemptedMaterialBackfill.has(userId)) {
            attemptedMaterialBackfill.add(userId);
            const parentSubjects = getStoredSubjects(userId);
            await Promise.all(parentSubjects.map((s) => upsertSubjectInFirestore(s)));
            await Promise.all(local.map((m) => upsertMaterialInFirestore(m)));
          }
        } catch {
          // fall back to PC storage
        }
      }
      return local;
    },
    select: (data) => sortMaterials(data.filter((m) => m.subject_id === subjectId)),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });
}

export function useAllMaterials() {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["materials", "all", userId],
    queryFn: async () => {
      const local = sortMaterials(getStoredMaterials(userId));
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserMaterialsFromFirestore(userId);
          const cleanedRemote = remote.filter(
            (m) => !LEGACY_MATERIAL_IDS.has(m.id) && !LEGACY_SUBJECT_IDS.has(m.subject_id),
          );
          if (cleanedRemote.length > 0) {
            const merged = sortMaterials(mergeMaterialsPreservingLocal(cleanedRemote, local));
            setStoredMaterials(userId, merged);
            return merged;
          }
          if (local.length > 0 && !attemptedMaterialBackfill.has(userId)) {
            attemptedMaterialBackfill.add(userId);
            const parentSubjects = getStoredSubjects(userId);
            await Promise.all(parentSubjects.map((s) => upsertSubjectInFirestore(s)));
            await Promise.all(local.map((m) => upsertMaterialInFirestore(m)));
          }
        } catch {
          // fall back to PC storage
        }
      }
      return local;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 15,
    refetchOnWindowFocus: false,
  });
}

export function useCreateSubject() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      description?: string | null;
      color?: string;
      icon?: string;
      exam_date?: string;
      target_hours?: number;
    }) => {
      const current = getStoredSubjects(userId);
      const newSubject: Subject = {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user_id: userId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        color: input.color || SUBJECT_COLORS[0],
        icon: input.icon || "BookOpen",
        exam_date: input.exam_date || undefined,
        target_hours: input.target_hours || 25,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const updated = [newSubject, ...current];
      setStoredSubjects(userId, updated);
      if (isFirebaseSyncActive(userId)) {
        try {
          await upsertSubjectInFirestore(newSubject);
        } catch {
          // saved safely on PC
        }
      }
      return newSubject;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["subjects"] });
    },
  });
}

export function useUpdateSubject() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      name?: string;
      description?: string | null;
      color?: string;
      icon?: string;
      exam_date?: string;
      target_hours?: number;
    }) => {
      const current = getStoredSubjects(userId);
      const updated = current.map((s) => {
        if (s.id !== input.id) return s;
        return {
          ...s,
          name: input.name !== undefined ? input.name.trim() : s.name,
          description:
            input.description !== undefined ? input.description?.trim() || null : s.description,
          color: input.color || s.color,
          icon: input.icon || s.icon,
          exam_date: input.exam_date !== undefined ? input.exam_date : s.exam_date,
          target_hours: input.target_hours !== undefined ? input.target_hours : s.target_hours,
          updated_at: new Date().toISOString(),
        };
      });
      setStoredSubjects(userId, updated);
      const found = updated.find((s) => s.id === input.id);
      if (found && isFirebaseSyncActive(userId)) {
        try {
          await upsertSubjectInFirestore(found);
        } catch {
          // saved on PC
        }
      }
      return found;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["subjects"] });
    },
  });
}

export function useDeleteSubject() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (id: string) => {
      const current = getStoredSubjects(userId);
      setStoredSubjects(
        userId,
        current.filter((s) => s.id !== id),
      );
      const materials = getStoredMaterials(userId).filter((m) => m.subject_id !== id);
      setStoredMaterials(userId, materials);

      if (isFirebaseSyncActive(userId)) {
        try {
          await deleteSubjectInFirestore(id);
        } catch {
          // ignore
        }
      }
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["subjects"] });
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useCreateMaterial(defaultSubjectId?: string) {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: {
      subject_id?: string;
      kind: MaterialKind;
      title: string;
      url: string;
      youtube_id?: string | null;
      playlist_id?: string | null;
      duration_seconds?: number;
      notes?: string;
      position?: number;
    }) => {
      const subjectId = input.subject_id || defaultSubjectId;
      if (!subjectId) throw new Error("subject_id is required");
      const current = getStoredMaterials(userId);
      const subjectMaterials = current.filter((m) => m.subject_id === subjectId);
      const maxPos = subjectMaterials.reduce((max, m) => Math.max(max, m.position ?? 0), -1);
      const nextPos = input.position !== undefined ? input.position : maxPos + 1;

      const newMaterial: Material = {
        id: `mat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        user_id: userId,
        subject_id: subjectId,
        kind: input.kind,
        title: input.title.trim(),
        url: input.url.trim(),
        youtube_id: input.youtube_id || null,
        playlist_id: input.playlist_id || null,
        watched: false,
        progress_seconds: 0,
        duration_seconds: input.duration_seconds || 1800,
        notes: input.notes?.trim() || "",
        position: nextPos,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const updated = sortMaterials([...current, newMaterial]);
      setStoredMaterials(userId, updated);

      if (isFirebaseSyncActive(userId)) {
        try {
          await upsertMaterialInFirestore(newMaterial);
        } catch {
          // saved on PC
        }
      }

      return newMaterial;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useReorderMaterials() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (orderedList: Array<{ id: string; position: number }>) => {
      const current = getStoredMaterials(userId);
      const posMap = new Map(orderedList.map((item) => [item.id, item.position]));
      const updated = current.map((m) => {
        if (posMap.has(m.id)) {
          return {
            ...m,
            position: posMap.get(m.id)!,
            updated_at: new Date().toISOString(),
          };
        }
        return m;
      });
      const sorted = sortMaterials(updated);
      setStoredMaterials(userId, sorted);
      return sorted;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useUpdateMaterial() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: {
      id: string;
      subject_id?: string;
      title?: string;
      url?: string;
      watched?: boolean;
      progress_seconds?: number;
      duration_seconds?: number;
      playlist_index?: number;
      playlist_video_id?: string | null;
      notes?: string;
    }) => {
      const current = getStoredMaterials(userId);
      const updated = current.map((m) => {
        if (m.id !== input.id) return m;
        return {
          ...m,
          title: input.title !== undefined ? input.title.trim() : m.title,
          url: input.url !== undefined ? input.url.trim() : m.url,
          watched: input.watched !== undefined ? input.watched : m.watched,
          progress_seconds:
            input.progress_seconds !== undefined ? input.progress_seconds : m.progress_seconds,
          duration_seconds:
            input.duration_seconds !== undefined ? input.duration_seconds : m.duration_seconds,
          playlist_index:
            input.playlist_index !== undefined ? input.playlist_index : m.playlist_index,
          playlist_video_id:
            input.playlist_video_id !== undefined ? input.playlist_video_id : m.playlist_video_id,
          notes: input.notes !== undefined ? input.notes : m.notes,
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);

      if (
        input.watched !== undefined ||
        input.progress_seconds !== undefined ||
        input.playlist_index !== undefined ||
        input.notes !== undefined
      ) {
        savePrivateMaterialState(input.id, {
          ...(input.watched !== undefined ? { watched: input.watched } : {}),
          ...(input.progress_seconds !== undefined
            ? { progress_seconds: input.progress_seconds }
            : {}),
          ...(input.playlist_index !== undefined ? { playlist_index: input.playlist_index } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        });
      }

      const savedItem = updated.find((m) => m.id === input.id);

      if (savedItem && isFirebaseSyncActive(userId)) {
        try {
          if (
            input.watched !== undefined ||
            input.progress_seconds !== undefined ||
            input.playlist_index !== undefined ||
            input.notes !== undefined
          ) {
            await upsertUserMaterialStateInFirestore(userId, savedItem.id, {
              watched: savedItem.watched,
              progressSeconds: savedItem.progress_seconds,
              playlistIndex: savedItem.playlist_index,
              notes: savedItem.notes,
            });
          }
          if (
            input.title !== undefined ||
            input.url !== undefined ||
            input.duration_seconds !== undefined
          ) {
            await upsertMaterialInFirestore(savedItem);
          }
        } catch {
          // saved on PC
        }
      }

      return savedItem;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useDeleteMaterial() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (id: string) => {
      const current = getStoredMaterials(userId);
      setStoredMaterials(
        userId,
        current.filter((m) => m.id !== id),
      );
      return id;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useAddBookChapter() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: {
      bookId: string;
      kind: BookChapter["kind"];
      title: string;
      url: string;
      youtube_id?: string | null;
      playlist_id?: string | null;
      notes?: string;
    }) => {
      const current = getStoredMaterials(userId);
      const newChapter: BookChapter = {
        id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: input.kind,
        title: input.title.trim(),
        url: input.url.trim(),
        youtube_id: input.youtube_id || null,
        playlist_id: input.playlist_id || null,
        notes: input.notes?.trim() || "",
        completed: false,
        created_at: new Date().toISOString(),
      };
      const updated = current.map((m) => {
        if (m.id !== input.bookId) return m;
        return {
          ...m,
          chapters: [...(m.chapters ?? []), newChapter],
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);
      return newChapter;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useToggleBookChapter() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: { bookId: string; chapterId: string; completed: boolean }) => {
      const current = getStoredMaterials(userId);
      const updated = current.map((m) => {
        if (m.id !== input.bookId) return m;
        return {
          ...m,
          chapters: (m.chapters ?? []).map((c) =>
            c.id === input.chapterId ? { ...c, completed: input.completed } : c,
          ),
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);
      return input;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useUpdateBookChapterNotes() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: { bookId: string; chapterId: string; notes: string }) => {
      const current = getStoredMaterials(userId);
      const updated = current.map((m) => {
        if (m.id !== input.bookId) return m;
        return {
          ...m,
          chapters: (m.chapters ?? []).map((c) =>
            c.id === input.chapterId ? { ...c, notes: input.notes } : c,
          ),
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);
      return input;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useDeleteBookChapter() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: { bookId: string; chapterId: string }) => {
      const current = getStoredMaterials(userId);
      const updated = current.map((m) => {
        if (m.id !== input.bookId) return m;
        return {
          ...m,
          chapters: (m.chapters ?? []).filter((c) => c.id !== input.chapterId),
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);
      return input;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function exportStudyData(): string {
  const userId = getActiveUserId();
  const data = {
    version: 2,
    exported_at: new Date().toISOString(),
    subjects: getStoredSubjects(userId),
    materials: getStoredMaterials(userId),
  };
  return JSON.stringify(data, null, 2);
}

export function importStudyData(jsonString: string): { success: boolean; message: string } {
  try {
    const parsed = JSON.parse(jsonString);
    if (!parsed || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.materials)) {
      return { success: false, message: "Invalid backup file format." };
    }
    const userId = getActiveUserId();
    setStoredSubjects(userId, parsed.subjects);
    setStoredMaterials(userId, parsed.materials);
    return {
      success: true,
      message: `Successfully imported ${parsed.subjects.length} subjects and ${parsed.materials.length} study items.`,
    };
  } catch (err: unknown) {
    return {
      success: false,
      message: err instanceof Error ? err.message : "Failed to parse JSON file.",
    };
  }
}

export function resetStudyDataToDefaults() {
  const userId = getActiveUserId();
  setStoredSubjects(userId, []);
  setStoredMaterials(userId, []);
}

export function subjectProgress(materials: Material[]) {
  if (!materials.length) return { percent: 0, watched: 0, total: 0 };
  const watched = materials.filter((m) => m.watched).length;
  return {
    percent: Math.round((watched / materials.length) * 100),
    watched,
    total: materials.length,
  };
}
