import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./useAuth";
import { useDocuments, formatBytes } from "@/lib/documents";
import { useSubjects, useAllMaterials } from "@/lib/atheneum";

export type ProfileData = {
  id: string;
  display_name: string | null;
  email?: string;
  created_at?: string;
  updated_at?: string;
};

export const userProfileKey = (userId?: string) => ["user-profile", userId] as const;

export function useUserProfile() {
  const { user, session, loading: authLoading, updateDisplayName } = useAuth();
  const queryClient = useQueryClient();
  const documentsQuery = useDocuments();
  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();

  const profileQuery = useQuery({
    queryKey: userProfileKey(user?.id),
    queryFn: async (): Promise<ProfileData | null> => {
      if (!user?.id) return null;
      let storedName = user.displayName;
      if (typeof window !== "undefined") {
        try {
          const saved = localStorage.getItem(`atheneum_display_name_${user.id}`);
          if (saved?.trim()) storedName = saved.trim();
        } catch {
          // ignore
        }
      }
      return {
        id: user.id,
        email: user.email || undefined,
        display_name: storedName || user.email?.split("@")[0] || "Local Scholar",
        created_at: new Date().toISOString(),
      };
    },
    enabled: Boolean(user?.id),
  });

  const emailFallbackName = user?.email
    ? user.email
        .split("@")[0]!
        .replace(/[._-]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "Local Scholar";

  const customName = profileQuery.data?.display_name || user?.displayName;
  const displayName = customName?.trim() ? customName.trim() : emailFallbackName;

  const documentList = documentsQuery.data ?? [];
  const totalDocuments = documentList.length;
  const totalStoredBytes = documentList.reduce((sum, doc) => sum + (doc.size_bytes || 0), 0);
  const formattedStoredBytes = formatBytes(totalStoredBytes);

  const totalSubjects = subjectsQuery.data?.length ?? 0;
  const totalMaterials = materialsQuery.data?.length ?? 0;

  const updateUsernameMutation = useMutation({
    mutationFn: async (newUsername: string) => {
      if (!user?.id) throw new Error("User is not signed in");
      const cleaned = newUsername.trim();
      if (!cleaned || cleaned.length < 2) {
        throw new Error("Display name must be at least 2 characters");
      }
      await updateDisplayName(cleaned);
      return cleaned;
    },
    onSuccess: (newUsername) => {
      queryClient.setQueryData(userProfileKey(user?.id), (old: ProfileData | null) => ({
        id: user?.id || "",
        created_at: old?.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
        display_name: newUsername,
      }));
      void queryClient.invalidateQueries({ queryKey: userProfileKey(user?.id) });
    },
  });

  return {
    user,
    session,
    isLoading: authLoading || profileQuery.isLoading,
    userId: user?.id || "",
    email: user?.email || "",
    displayName,
    customName: customName || "",
    totalDocuments,
    totalStoredBytes,
    formattedStoredBytes,
    totalSubjects,
    totalMaterials,
    updateUsername: updateUsernameMutation.mutateAsync,
    isUpdatingUsername: updateUsernameMutation.isPending,
  };
}
