import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAllMaterials } from "@/lib/atheneum";
import { getPlaylistItems } from "@/lib/playlist.functions";
import { parseYouTubeUrl } from "@/lib/youtube";
import { useAuth } from "@/hooks/useAuth";

/**
 * Background preloader that executes for authenticated users in the workspace.
 * Identifies all YouTube playlists across subjects and pre-fetches their
 * complete video rosters and metadata directly into TanStack Query cache.
 */
export function SubjectPlaylistPreloader() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const materialsQuery = useAllMaterials({ enabled: Boolean(session) });

  useEffect(() => {
    // Only prefetch when user is authenticated
    if (!session) return;

    const materials = materialsQuery.data ?? [];
    if (!materials.length) return;

    const playlistIds = new Set<string>();

    for (const mat of materials) {
      if (mat.playlist_id) {
        playlistIds.add(mat.playlist_id);
      }
      if (mat.url) {
        const parsed = parseYouTubeUrl(mat.url);
        if (parsed?.playlistId) {
          playlistIds.add(parsed.playlistId);
        }
      }
    }

    // Prefetch all detected playlists into queryClient cache
    for (const playlistId of playlistIds) {
      void queryClient.prefetchQuery({
        queryKey: ["playlist-items", playlistId],
        queryFn: () => getPlaylistItems(playlistId, true),
        staleTime: 10 * 60 * 1000,
      });
    }
  }, [session, materialsQuery.data, queryClient]);

  return null;
}
