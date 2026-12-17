import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

export type FeatureFlagKey =
  | "ai_tutor"
  | "quiz_flashcards"
  | "music_player"
  | "google_drive"
  | "shared_library"
  | "email_notifications";

export interface FeatureFlag {
  flag_key: FeatureFlagKey;
  enabled: boolean;
  label: string;
  description: string | null;
  category: string;
  updated_at?: string;
}

export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlagKey, boolean> = {
  ai_tutor: true,
  quiz_flashcards: true,
  music_player: true,
  google_drive: true,
  shared_library: true,
  email_notifications: false,
};

export const FEATURE_METADATA: Record<
  FeatureFlagKey,
  { label: string; description: string; category: string }
> = {
  ai_tutor: {
    label: "AthenAI Study Tutor",
    description: "Personal AI tutor grounded in your study notes and material content.",
    category: "ai",
  },
  quiz_flashcards: {
    label: "AI Quizzes & Flashcards",
    description: "Generate 10-question practice quizzes and spaced-repetition flashcards.",
    category: "ai",
  },
  music_player: {
    label: "Ambient Study Music Player",
    description: "Built-in study soundscapes, lofi beats, and binaural focus audio.",
    category: "audio",
  },
  google_drive: {
    label: "Google Drive Cloud Storage",
    description: "Optional cloud vault backup and file integration alongside PC storage.",
    category: "storage",
  },
  shared_library: {
    label: "Shared Library Links",
    description: "Peer course sharing and collaboration links.",
    category: "community",
  },
  email_notifications: {
    label: "Email Digests",
    description: "Optional email delivery when configured.",
    category: "notifications",
  },
};

const FLAGS_KEY = "atheneum_feature_flags_v1";

function readLocalFlags(): Record<FeatureFlagKey, boolean> {
  if (typeof window === "undefined") return { ...DEFAULT_FEATURE_FLAGS };
  try {
    const raw = localStorage.getItem(FLAGS_KEY);
    if (!raw) return { ...DEFAULT_FEATURE_FLAGS };
    return {
      ...DEFAULT_FEATURE_FLAGS,
      ...(JSON.parse(raw) as Partial<Record<FeatureFlagKey, boolean>>),
    };
  } catch {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

export function useFeatureFlags() {
  const queryClient = useQueryClient();

  const {
    data: flags = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["system-feature-flags"],
    queryFn: async () => {
      const map = readLocalFlags();
      return Object.entries(map).map(([key, enabled]) => ({
        flag_key: key as FeatureFlagKey,
        enabled,
        label: FEATURE_METADATA[key as FeatureFlagKey]?.label || key,
        description: FEATURE_METADATA[key as FeatureFlagKey]?.description || null,
        category: FEATURE_METADATA[key as FeatureFlagKey]?.category || "general",
      })) as FeatureFlag[];
    },
    staleTime: 60_000,
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ flagKey, enabled }: { flagKey: FeatureFlagKey; enabled: boolean }) => {
      const next = { ...readLocalFlags(), [flagKey]: enabled };
      if (typeof window !== "undefined") {
        localStorage.setItem(FLAGS_KEY, JSON.stringify(next));
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["system-feature-flags"] });
    },
  });

  const flagMap = new Map<string, boolean>();
  for (const flag of flags) {
    flagMap.set(flag.flag_key, flag.enabled);
  }

  const isEnabled = (key: FeatureFlagKey): boolean => {
    if (flagMap.has(key)) {
      return Boolean(flagMap.get(key));
    }
    return DEFAULT_FEATURE_FLAGS[key] ?? true;
  };

  return {
    flags,
    isLoading,
    error,
    isEnabled,
    toggleFlag: (flagKey: FeatureFlagKey, enabled: boolean) =>
      toggleMutation.mutateAsync({ flagKey, enabled }),
    isToggling: toggleMutation.isPending,
  };
}
