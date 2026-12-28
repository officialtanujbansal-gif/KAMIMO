import { useEffect, useRef } from "react";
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
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const materialsQuery = useAllMaterials();
  const prefetchedRef = useRef<{ userId: string | null; ids: Set<string> }>({
    userId: null,
    ids: new Set(),
  });

  useEffect(() => {
    if (!userId) {
      prefetchedRef.current = { userId: null, ids: new Set() };
      return;
    }

    if (prefetchedRef.current.userId !== userId) {
      prefetchedRef.current = { userId, ids: new Set() };
    }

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

    // Cap background prefetch to avoid bursting playlist API rate limits
    const idsToPrefetch = Array.from(playlistIds)
      .filter((id) => !prefetchedRef.current.ids.has(id))
      .slice(0, 5);

    for (const playlistId of idsToPrefetch) {
      prefetchedRef.current.ids.add(playlistId);
      void queryClient.prefetchQuery({
        queryKey: ["playlist-items", playlistId],
        queryFn: () => getPlaylistItems(playlistId, true),
        staleTime: 60 * 60 * 1000,
      });
    }
  }, [userId, materialsQuery.data, queryClient]);

  return null;
}
