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

export const INITIAL_SUBJECTS: Subject[] = [
  {
    id: "sub-cs-foundations",
    user_id: "default",
    name: "Computer Science & Algorithms",
    description:
      "Core algorithms, data structures, computational complexity, and systems programming.",
    color: "#2563EB",
    icon: "Code2",
    exam_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 18).toISOString().split("T")[0],
    target_hours: 45,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
  },
  {
    id: "sub-math-analysis",
    user_id: "default",
    name: "Linear Algebra & Calculus",
    description:
      "Vector spaces, eigen-decomposition, matrix calculus, and multidimensional optimization.",
    color: "#DC2626",
    icon: "Binary",
    exam_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 28).toISOString().split("T")[0],
    target_hours: 35,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 6).toISOString(),
  },
  {
    id: "sub-physics-quantum",
    user_id: "default",
    name: "Quantum Mechanics & Physics",
    description: "Wave mechanics, Schrödinger equations, operator algebra, and atomic models.",
    color: "#EAB308",
    icon: "Atom",
    exam_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 42).toISOString().split("T")[0],
    target_hours: 40,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
  },
  {
    id: "sub-neurobiology",
    user_id: "default",
    name: "Cognitive Science & Neuroscience",
    description:
      "Neural network representations, synaptic plasticity, memory encoding, and perception.",
    color: "#2F5D50",
    icon: "Brain",
    exam_date: new Date(Date.now() + 1000 * 60 * 60 * 24 * 35).toISOString().split("T")[0],
    target_hours: 30,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
  },
];

export const INITIAL_MATERIALS: Material[] = [
  {
    id: "mat-cs-1",
    user_id: "default",
    subject_id: "sub-cs-foundations",
    kind: "video",
    title: "Introduction to Dynamic Programming & Memoization",
    url: "https://www.youtube.com/watch?v=oBt53YbR9Kk",
    youtube_id: "oBt53YbR9Kk",
    playlist_id: null,
    watched: true,
    progress_seconds: 3600,
    duration_seconds: 3600,
    notes:
      "### Key Takeaways:\n- Overlapping subproblems vs optimal substructure\n- Top-down recursion with memo table\n- Bottom-up iterative tabulation reduces call-stack overhead",
    position: 0,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
  {
    id: "mat-cs-2",
    user_id: "default",
    subject_id: "sub-cs-foundations",
    kind: "video",
    title: "Graph Traversal: BFS, DFS & Dijkstra Shortest Path",
    url: "https://www.youtube.com/watch?v=tWVWeAqZ0WU",
    youtube_id: "tWVWeAqZ0WU",
    playlist_id: null,
    watched: false,
    progress_seconds: 940,
    duration_seconds: 2800,
    notes:
      "Review priority queue implementation of Dijkstra. Remember edge weights must be non-negative.",
    position: 1,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
  {
    id: "mat-cs-3",
    user_id: "default",
    subject_id: "sub-cs-foundations",
    kind: "document",
    title: "Asymptotic Notation & Complexity Cheat Sheet",
    url: "#doc-cs-complexity",
    youtube_id: null,
    playlist_id: null,
    watched: true,
    progress_seconds: 100,
    duration_seconds: 100,
    notes:
      "# Big-O Complexity Summary\n- O(1): Constant\n- O(log n): Binary Search\n- O(n): Linear Scan\n- O(n log n): MergeSort / HeapSort\n- O(n^2): Nested loops\n- O(2^n): Recursive branching without memoization",
    position: 2,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
  },
  {
    id: "mat-math-1",
    user_id: "default",
    subject_id: "sub-math-analysis",
    kind: "video",
    title: "Essence of Linear Algebra: Vectors, Span & Bases",
    url: "https://www.youtube.com/watch?v=fNk_zzaMoSs",
    youtube_id: "fNk_zzaMoSs",
    playlist_id: null,
    watched: true,
    progress_seconds: 1200,
    duration_seconds: 1200,
    notes:
      "Linear combinations define vector spaces. Basis vectors must be linearly independent and span the space.",
    position: 0,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
  },
  {
    id: "mat-math-2",
    user_id: "default",
    subject_id: "sub-math-analysis",
    kind: "video",
    title: "Eigenvectors and Eigenvalues Explained Geometrically",
    url: "https://www.youtube.com/watch?v=PFDu9oVAE-g",
    youtube_id: "PFDu9oVAE-g",
    playlist_id: null,
    watched: false,
    progress_seconds: 450,
    duration_seconds: 1800,
    notes:
      "Eigenvectors do not change direction during linear transformation; they only scale by factor lambda.",
    position: 1,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
  {
    id: "mat-math-3",
    user_id: "default",
    subject_id: "sub-math-analysis",
    kind: "document",
    title: "Matrix Inversion & Determinant Reference Guide",
    url: "#doc-matrix-inversion",
    youtube_id: null,
    playlist_id: null,
    watched: false,
    progress_seconds: 0,
    duration_seconds: 100,
    notes:
      "A matrix is invertible if and only if det(A) != 0. Singular values represent stretch factors of the unit ball.",
    position: 2,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 1).toISOString(),
  },
  {
    id: "mat-phys-1",
    user_id: "default",
    subject_id: "sub-physics-quantum",
    kind: "video",
    title: "The Wave Function & Double-slit Experiment",
    url: "https://www.youtube.com/watch?v=p7bzE1E5PMY",
    youtube_id: "p7bzE1E5PMY",
    playlist_id: null,
    watched: true,
    progress_seconds: 1540,
    duration_seconds: 1540,
    notes: "Born rule: Probability density equals square modulus of the wave function.",
    position: 0,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
  },
  {
    id: "mat-phys-2",
    user_id: "default",
    subject_id: "sub-physics-quantum",
    kind: "document",
    title: "Fundamental Postulates of Quantum Mechanics",
    url: "#doc-quantum-postulates",
    youtube_id: null,
    playlist_id: null,
    watched: false,
    progress_seconds: 30,
    duration_seconds: 100,
    notes:
      "1. State space is a complex Hilbert space.\n2. Observables are self-adjoint operators.\n3. Measurement yields eigenvalues with probabilities given by projection theorem.",
    position: 1,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
  {
    id: "mat-neuro-1",
    user_id: "default",
    subject_id: "sub-neurobiology",
    kind: "video",
    title: "Action Potentials and Synaptic Transmission",
    url: "https://www.youtube.com/watch?v=FEHNIELPb0s",
    youtube_id: "FEHNIELPb0s",
    playlist_id: null,
    watched: false,
    progress_seconds: 620,
    duration_seconds: 2100,
    notes:
      "Voltage-gated sodium channels initiate depolarization. Potassium channels mediate repolarization.",
    position: 0,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
];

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

export function getStoredSubjects(userId: string): Subject[] {
  if (typeof window === "undefined") return sortSubjects(INITIAL_SUBJECTS);
  try {
    const raw = localStorage.getItem(`atheneum_subjects_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return sortSubjects(parsed);
    }
  } catch (err) {
    console.warn("[StudyStore] error reading subjects", err);
  }
  const seeded = INITIAL_SUBJECTS.map((s) => ({ ...s, user_id: userId }));
  setStoredSubjects(userId, seeded);
  return sortSubjects(seeded);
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
  if (typeof window === "undefined") return sortMaterials(INITIAL_MATERIALS);
  try {
    const raw = localStorage.getItem(`atheneum_materials_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return sortMaterials(parsed);
    }
  } catch (err) {
    console.warn("[StudyStore] error reading materials", err);
  }
  const seeded = INITIAL_MATERIALS.map((m) => ({ ...m, user_id: userId }));
  setStoredMaterials(userId, seeded);
  return sortMaterials(seeded);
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

export function useSubjects(sortMode: SubjectSortMode = "recent") {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", userId, sortMode],
    queryFn: async () => {
      const local = getStoredSubjects(userId);
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserSubjectsFromFirestore(userId);
          if (remote.length > 0) {
            const sortedRemote = sortSubjects(remote, sortMode);
            setStoredSubjects(userId, sortedRemote);
            return sortedRemote;
          }
          await Promise.all(local.map((s) => upsertSubjectInFirestore(s)));
        } catch {
          // fall back cleanly to PC storage
        }
      }
      return sortSubjects(local, sortMode);
    },
    staleTime: 1000 * 30,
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
            setStoredSubjects(userId, remote);
            return remote.find((s) => s.id === subjectId) || null;
          }
        } catch {
          // ignore
        }
      }
      return null;
    },
  });
}

export function useMaterials(subjectId: string) {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["materials", userId, subjectId],
    queryFn: async () => {
      const local = getStoredMaterials(userId);
      if (isFirebaseSyncActive(userId)) {
        try {
          const remote = await fetchUserMaterialsFromFirestore(userId);
          if (remote.length > 0) {
            const sorted = sortMaterials(remote);
            setStoredMaterials(userId, sorted);
            return sorted.filter((m) => m.subject_id === subjectId);
          }
          const parentSubjects = getStoredSubjects(userId);
          await Promise.all(parentSubjects.map((s) => upsertSubjectInFirestore(s)));
          await Promise.all(local.map((m) => upsertMaterialInFirestore(m)));
        } catch {
          // fall back to PC storage
        }
      }
      return sortMaterials(local.filter((m) => m.subject_id === subjectId));
    },
    staleTime: 1000 * 30,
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
          if (remote.length > 0) {
            const sorted = sortMaterials(remote);
            setStoredMaterials(userId, sorted);
            return sorted;
          }
          const parentSubjects = getStoredSubjects(userId);
          await Promise.all(parentSubjects.map((s) => upsertSubjectInFirestore(s)));
          await Promise.all(local.map((m) => upsertMaterialInFirestore(m)));
        } catch {
          // fall back to PC storage
        }
      }
      return local;
    },
    staleTime: 1000 * 30,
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
  setStoredSubjects(
    userId,
    INITIAL_SUBJECTS.map((s) => ({ ...s, user_id: userId })),
  );
  setStoredMaterials(
    userId,
    INITIAL_MATERIALS.map((m) => ({ ...m, user_id: userId })),
  );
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
