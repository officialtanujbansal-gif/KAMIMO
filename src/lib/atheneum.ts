import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getActiveUserId } from "@/lib/userPrivateState";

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
  "#3b82f6", // Blue
  "#10b981", // Emerald
  "#8b5cf6", // Purple
  "#f59e0b", // Amber
  "#ef4444", // Rose
  "#06b6d4", // Cyan
  "#ec4899", // Pink
  "#6366f1", // Indigo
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

// Initial high-yield study subjects for new scholars
export const INITIAL_SUBJECTS: Subject[] = [
  {
    id: "sub-cs-foundations",
    user_id: "default",
    name: "Computer Science & Algorithms",
    description:
      "Core algorithms, data structures, computational complexity, and systems programming.",
    color: "#3b82f6",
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
    color: "#8b5cf6",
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
    color: "#06b6d4",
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
    color: "#10b981",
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
      "A matrix is invertible if and only if det(A) ≠ 0. Singular values represent stretch factors of the unit ball.",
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
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
  },
];

// Local storage management functions
export function getStoredSubjects(userId: string): Subject[] {
  if (typeof window === "undefined") return INITIAL_SUBJECTS;
  try {
    const raw = localStorage.getItem(`atheneum_subjects_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    // Check fallback legacy global key
    const globalRaw = localStorage.getItem("atheneum_subjects");
    if (globalRaw) {
      const parsed = JSON.parse(globalRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn("[StudyStore] error reading subjects", err);
  }
  // Initialize with initial defaults if clean install
  setStoredSubjects(userId, INITIAL_SUBJECTS);
  return INITIAL_SUBJECTS;
}

export function setStoredSubjects(userId: string, subjects: Subject[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_subjects_${userId}`, JSON.stringify(subjects));
    localStorage.setItem("atheneum_subjects", JSON.stringify(subjects));
    notifyChange();
  } catch (err) {
    console.warn("[StudyStore] error saving subjects", err);
  }
}

export function getStoredMaterials(userId: string): Material[] {
  if (typeof window === "undefined") return INITIAL_MATERIALS;
  try {
    const raw = localStorage.getItem(`atheneum_materials_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
    const globalRaw = localStorage.getItem("atheneum_materials");
    if (globalRaw) {
      const parsed = JSON.parse(globalRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.warn("[StudyStore] error reading materials", err);
  }
  setStoredMaterials(userId, INITIAL_MATERIALS);
  return INITIAL_MATERIALS;
}

export function setStoredMaterials(userId: string, materials: Material[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_materials_${userId}`, JSON.stringify(materials));
    localStorage.setItem("atheneum_materials", JSON.stringify(materials));
    notifyChange();
  } catch (err) {
    console.warn("[StudyStore] error saving materials", err);
  }
}

export function saveProgress(
  materialId: string,
  progressSeconds: number,
  durationSeconds?: number,
) {
  const userId = getActiveUserId();
  const current = getStoredMaterials(userId);
  const updated = current.map((m) => {
    if (m.id !== materialId) return m;
    return {
      ...m,
      progress_seconds: Math.floor(progressSeconds),
      duration_seconds:
        durationSeconds && durationSeconds > 0 ? Math.floor(durationSeconds) : m.duration_seconds,
      updated_at: new Date().toISOString(),
    };
  });
  setStoredMaterials(userId, updated);
}

// React Query Hooks
export function useSubjects() {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", userId],
    queryFn: () => getStoredSubjects(userId),
    staleTime: 1000 * 30,
  });
}

export function useSubject(subjectId: string) {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["subjects", userId, subjectId],
    queryFn: () => {
      const subs = getStoredSubjects(userId);
      return subs.find((s) => s.id === subjectId) || null;
    },
  });
}

export function useMaterials(subjectId: string) {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["materials", userId, subjectId],
    queryFn: () => {
      const all = getStoredMaterials(userId);
      return all.filter((m) => m.subject_id === subjectId);
    },
    staleTime: 1000 * 30,
  });
}

export function useAllMaterials() {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: ["materials", "all", userId],
    queryFn: () => getStoredMaterials(userId),
    staleTime: 1000 * 30,
  });
}

// Mutations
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
      return newSubject;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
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
      return updated.find((s) => s.id === input.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
    },
  });
}

export function useDeleteSubject() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (id: string) => {
      const current = getStoredSubjects(userId);
      const updated = current.filter((s) => s.id !== id);
      setStoredSubjects(userId, updated);

      // Clean up materials
      const materials = getStoredMaterials(userId).filter((m) => m.subject_id !== id);
      setStoredMaterials(userId, materials);
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subjects"] });
      queryClient.invalidateQueries({ queryKey: ["materials"] });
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
    }) => {
      const subjectId = input.subject_id || defaultSubjectId;
      if (!subjectId) throw new Error("subject_id is required");
      const current = getStoredMaterials(userId);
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
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const updated = [newMaterial, ...current];
      setStoredMaterials(userId, updated);
      return newMaterial;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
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
          notes: input.notes !== undefined ? input.notes : m.notes,
          updated_at: new Date().toISOString(),
        };
      });
      setStoredMaterials(userId, updated);
      return updated.find((m) => m.id === input.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

export function useDeleteMaterial() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (id: string) => {
      const current = getStoredMaterials(userId);
      const updated = current.filter((m) => m.id !== id);
      setStoredMaterials(userId, updated);
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["materials"] });
    },
  });
}

// Data Export & Import utilities for student backups
export function exportStudyData(): string {
  const userId = getActiveUserId();
  const data = {
    version: 1,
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
  setStoredSubjects(userId, INITIAL_SUBJECTS);
  setStoredMaterials(userId, INITIAL_MATERIALS);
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

export type ReminderFrequency = "daily" | "weekly";

export type NotificationSettings = {
  new_material_email: boolean;
  watch_reminder_email: boolean;
  reminder_frequency: ReminderFrequency;
  contact_email: string | null;
};

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  new_material_email: true,
  watch_reminder_email: true,
  reminder_frequency: "weekly",
  contact_email: null,
};

export const notificationSettingsKey = ["notification-settings"] as const;

export function getStoredNotificationSettings(userId: string): NotificationSettings {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_SETTINGS;
  try {
    const raw = localStorage.getItem(`atheneum_notifications_${userId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_NOTIFICATION_SETTINGS, ...parsed };
    }
  } catch (err) {
    console.warn("[StudyStore] error reading notification settings", err);
  }
  return DEFAULT_NOTIFICATION_SETTINGS;
}

export function setStoredNotificationSettings(userId: string, settings: NotificationSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`atheneum_notifications_${userId}`, JSON.stringify(settings));
    notifyChange();
  } catch (err) {
    console.warn("[StudyStore] error saving notification settings", err);
  }
}

export function useNotificationSettings() {
  const userId = getActiveUserId();
  return useQuery({
    queryKey: [...notificationSettingsKey, userId],
    queryFn: () => getStoredNotificationSettings(userId),
  });
}

export function useUpdateNotificationSettings() {
  const queryClient = useQueryClient();
  const userId = getActiveUserId();

  return useMutation({
    mutationFn: async (input: Partial<NotificationSettings>) => {
      const current = getStoredNotificationSettings(userId);
      const updated: NotificationSettings = {
        ...current,
        ...input,
      };
      setStoredNotificationSettings(userId, updated);
      return updated;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationSettingsKey });
    },
  });
}
