import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { PlaylistViewer } from "@/components/PlaylistViewer";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseYouTubeUrl } from "@/lib/youtube";
import { toast } from "sonner";

type PlaylistSearch = { list: string | undefined; title: string | undefined };

export const Route = createFileRoute("/_authenticated/playlist")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): PlaylistSearch => ({
    list: typeof search["list"] === "string" ? search["list"] : undefined,
    title: typeof search["title"] === "string" ? search["title"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Playlist Viewer — Atheneum" },
      {
        name: "description",
        content:
          "Watch a lecture playlist with a scrollable episode list and highlighted current video.",
      },
      { property: "og:title", content: "Playlist Viewer — Atheneum" },
      {
        property: "og:description",
        content: "A two-pane playlist viewer: player on one side, lecture list on the other.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlaylistPage,
});

function PlaylistPage() {
  const { list, title } = Route.useSearch();
  const navigate = useNavigate();
  const [link, setLink] = useState("");

  function load(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseYouTubeUrl(link);
    if (!parsed?.playlistId) {
      toast.error("Paste a YouTube link that contains a playlist (a “list=” parameter).");
      return;
    }
    void navigate({
      to: "/playlist",
      search: { list: parsed.playlistId, title: undefined },
    });
    setLink("");
  }

  return (
    <AppShell>
      <BackButton label="Back" />

      <section className="mt-4 mb-8 border-b pb-6">
        <p className="eyebrow">The lecture hall</p>
        <h1 className="mt-2 font-serif text-4xl">Playlist viewer</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Paste any YouTube playlist link to watch it here, or open a playlist saved against one of
          your subjects.
        </p>
        <form
          onSubmit={load}
          className="mt-5 flex max-w-xl flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-2">
            <Label htmlFor="playlist-link">Playlist link</Label>
            <Input
              id="playlist-link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://www.youtube.com/playlist?list=…"
            />
          </div>
          <Button type="submit">Load playlist</Button>
        </form>
      </section>

      {list ? (
        <PlaylistViewer playlistId={list} title={title ?? "Saved playlist"} />
      ) : (
        <PlaylistViewer title="Sample course playlist" />
      )}
    </AppShell>
  );
}
