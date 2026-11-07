import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
  const { user, session, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const documentsQuery = useDocuments();
  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();

  const profileQuery = useQuery({
    queryKey: userProfileKey(user?.id),
    queryFn: async (): Promise<ProfileData | null> => {
      if (!user?.id) return null;
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        if (data && !error) {
          return {
            id: user.id,
            display_name: data.display_name || user.displayName || "Scholar",
            email: user.email || undefined,
            created_at: data.created_at || undefined,
          };
        }

        const fallbackData: ProfileData = {
          id: user.id,
          email: user.email || undefined,
          display_name: user.displayName || user.email?.split("@")[0] || "Scholar",
          created_at: new Date().toISOString(),
        };

        // Try upserting profile to Supabase profiles table
        try {
          await supabase.from("profiles").upsert(
            {
              id: user.id,
              display_name: fallbackData.display_name,
            },
            { onConflict: "id" },
          );
        } catch {
          // ignore
        }

        return fallbackData;
      } catch (err) {
        console.warn("[UserProfile] fetch notice:", err);
        return {
          id: user.id,
          display_name: user.displayName || "Scholar",
          email: user.email || undefined,
        };
      }
    },
    enabled: Boolean(user?.id),
  });

  const emailFallbackName = user?.email
    ? user.email
        .split("@")[0]!
        .replace(/[._-]/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "Scholar";

  const customName =
    profileQuery.data?.display_name ||
    user?.displayName ||
    (user?.user_metadata?.display_name as string | undefined);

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
        throw new Error("Username must be at least 2 characters");
      }

      // Update Supabase Auth user metadata
      try {
        await supabase.auth.updateUser({
          data: {
            display_name: cleaned,
            full_name: cleaned,
          },
        });
      } catch (authError) {
        console.warn("[Auth] user profile update note:", authError);
      }

      if (!user?.id) return cleaned;

      // Update Supabase profiles table
      try {
        await supabase.from("profiles").upsert(
          {
            id: user.id,
            display_name: cleaned,
          },
          { onConflict: "id" },
        );
      } catch (err) {
        console.warn("[Supabase] profile upsert note:", err);
      }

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
