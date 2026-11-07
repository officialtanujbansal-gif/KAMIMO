import { useState, useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useAllMaterials, useSubjects, useUpdateMaterial, type Material } from "@/lib/atheneum";
import { parseYouTubeUrl } from "@/lib/youtube";
import { toast } from "sonner";
import {
  Play,
  CheckCircle2,
  Circle,
  Video,
  ListVideo,
  ArrowLeft,
  Search,
  BookOpen,
  Plus,
  Maximize2,
  FileEdit,
  ExternalLink,
} from "lucide-react";

type PlaylistSearch = {
  subjectId?: string;
  materialId?: string;
  v?: string;
  list?: string;
  title?: string;
};

export const Route = createFileRoute("/_authenticated/playlist")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): PlaylistSearch => ({
    subjectId: typeof search["subjectId"] === "string" ? search["subjectId"] : undefined,
    materialId: typeof search["materialId"] === "string" ? search["materialId"] : undefined,
    v: typeof search["v"] === "string" ? search["v"] : undefined,
    list: typeof search["list"] === "string" ? search["list"] : undefined,
    title: typeof search["title"] === "string" ? search["title"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Lecture Theater — Atheneum" },
      {
        name: "description",
        content: "Watch lecture videos and playlists with real-time notes and syllabus tracking.",
      },
    ],
  }),
  component: PlaylistPage,
});

function PlaylistPage() {
  const { subjectId, materialId, v: searchV, list: searchList } = Route.useSearch();
  const { data: allMaterials = [] } = useAllMaterials();
  const { data: subjects = [] } = useSubjects();
  const updateMaterialMutation = useUpdateMaterial();

  // Filter video materials
  const videoMaterials = useMemo(() => {
    return allMaterials.filter(
      (m) => (m.kind === "video" || m.kind === "playlist") && (m.youtube_id || m.playlist_id),
    );
  }, [allMaterials]);

  // Selected video
  const initialActive = useMemo(() => {
    if (materialId) {
      const match = videoMaterials.find((m) => m.id === materialId);
      if (match) return match;
    }
    if (searchV) {
      const match = videoMaterials.find((m) => m.youtube_id === searchV);
      if (match) return match;
    }
    return videoMaterials[0] || null;
  }, [materialId, searchV, videoMaterials]);

  const [activeMaterial, setActiveMaterial] = useState<Material | null>(initialActive);
  const [customUrl, setCustomUrl] = useState("");
  const [lectureNotes, setLectureNotes] = useState(activeMaterial?.notes || "");
  const [searchQuery, setSearchQuery] = useState("");

  // Keep notes synchronized with active material
  const handleSelectMaterial = (m: Material) => {
    setActiveMaterial(m);
    setLectureNotes(m.notes || "");
  };

  const currentYoutubeId = activeMaterial?.youtube_id || searchV || "oBt53YbR9Kk";
  const currentPlaylistId = activeMaterial?.playlist_id || searchList;

  const handleToggleWatched = async () => {
    if (!activeMaterial) return;
    try {
      await updateMaterialMutation.mutateAsync({
        id: activeMaterial.id,
        watched: !activeMaterial.watched,
      });
      setActiveMaterial({ ...activeMaterial, watched: !activeMaterial.watched });
      toast.success(activeMaterial.watched ? "Marked as uncompleted" : "Lecture completed!");
    } catch {
      toast.error("Failed to update status");
    }
  };

  const handleSaveNotes = async () => {
    if (!activeMaterial) return;
    try {
      await updateMaterialMutation.mutateAsync({
        id: activeMaterial.id,
        notes: lectureNotes,
      });
      toast.success("Lecture notes saved");
    } catch {
      toast.error("Failed to save notes");
    }
  };

  const handleLoadCustomUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(customUrl.trim());
    if (!parsed || (!parsed.videoId && !parsed.playlistId)) {
      toast.error("Please enter a valid YouTube video or playlist URL");
      return;
    }

    const tempMaterial: Material = {
      id: `custom-${Date.now()}`,
      user_id: "default",
      subject_id: subjectId || subjects[0]?.id || "sub-custom",
      kind: parsed.kind,
      title: "Custom YouTube Lecture",
      url: customUrl.trim(),
      youtube_id: parsed.videoId,
      playlist_id: parsed.playlistId,
      watched: false,
      progress_seconds: 0,
      duration_seconds: 1800,
      notes: "",
      created_at: new Date().toISOString(),
    };

    setActiveMaterial(tempMaterial);
    setLectureNotes("");
    setCustomUrl("");
    toast.success("Loaded lecture stream");
  };

  // Filtered queue
  const filteredQueue = useMemo(() => {
    if (!searchQuery.trim()) return videoMaterials;
    const q = searchQuery.toLowerCase();
    return videoMaterials.filter((m) => m.title.toLowerCase().includes(q));
  }, [videoMaterials, searchQuery]);

  // Embed src url
  const embedSrc = useMemo(() => {
    if (currentPlaylistId) {
      return `https://www.youtube-nocookie.com/embed/videoseries?list=${currentPlaylistId}&autoplay=0&rel=0`;
    }
    return `https://www.youtube-nocookie.com/embed/${currentYoutubeId}?autoplay=0&rel=0`;
  }, [currentYoutubeId, currentPlaylistId]);

  const activeSubject = subjects.find((s) => s.id === activeMaterial?.subject_id);

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-3 sm:px-6 py-5 space-y-4">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>

          <form onSubmit={handleLoadCustomUrl} className="flex items-center gap-2 max-w-md w-full">
            <Input
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="Paste YouTube lecture or playlist link..."
              className="text-xs h-8"
            />
            <Button type="submit" size="sm" variant="secondary" className="text-xs h-8 shrink-0">
              <Play className="h-3 w-3 mr-1" />
              <span>Load</span>
            </Button>
          </form>
        </div>

        {/* Theater Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left/Main Column: Video Screen & Lecture Details */}
          <div className="lg:col-span-8 space-y-3.5">
            {/* 16:9 Video Player Box */}
            <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black shadow-lg border border-border">
              <iframe
                src={embedSrc}
                title={activeMaterial?.title || "Educational Lecture"}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            {/* Video Metadata & Controls */}
            <div className="p-4 rounded-xl border border-border bg-card shadow-2xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeSubject && (
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0 px-2 font-medium"
                        style={{
                          borderColor: activeSubject.color,
                          color: activeSubject.color,
                        }}
                      >
                        {activeSubject.name}
                      </Badge>
                    )}
                    <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                      {currentPlaylistId ? "Playlist Mode" : "Lecture Video"}
                    </Badge>
                  </div>
                  <h1 className="text-base sm:text-lg font-bold text-foreground mt-1 truncate">
                    {activeMaterial?.title || "Lecture Stream"}
                  </h1>
                </div>

                {activeMaterial && (
                  <Button
                    size="sm"
                    variant={activeMaterial.watched ? "outline" : "default"}
                    onClick={handleToggleWatched}
                    className="gap-1.5 text-xs h-8.5 shrink-0 self-start sm:self-center"
                  >
                    {activeMaterial.watched ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        <span>Completed</span>
                      </>
                    ) : (
                      <>
                        <Circle className="h-4 w-4" />
                        <span>Mark Completed</span>
                      </>
                    )}
                  </Button>
                )}
              </div>

              {/* Lecture Notes inside Player Column */}
              <div className="pt-3 border-t border-border/60 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <FileEdit className="h-3.5 w-3.5 text-primary" />
                    <span>Lecture Notes & Key Takeaways</span>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleSaveNotes}
                    className="h-7 text-xs text-primary hover:text-primary gap-1"
                  >
                    Save Notes
                  </Button>
                </div>
                <Textarea
                  value={lectureNotes}
                  onChange={(e) => setLectureNotes(e.target.value)}
                  placeholder="Timestamp notes (e.g. 12:40 - Proof of Lemma 1)..."
                  rows={4}
                  className="text-xs font-mono resize-none leading-relaxed"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Lecture Queue & Course Playlist */}
          <div className="lg:col-span-4 rounded-xl border border-border bg-card p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListVideo className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">Lecture Playlist</h2>
              </div>
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                {filteredQueue.length} items
              </Badge>
            </div>

            {/* Search Queue */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter lectures..."
                className="pl-8 text-xs h-8"
              />
            </div>

            {/* Scrollable Lecture List */}
            <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
              {filteredQueue.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  No video lectures in queue.
                </div>
              ) : (
                filteredQueue.map((m, idx) => {
                  const isCurrent = activeMaterial?.id === m.id;
                  const itemSubject = subjects.find((s) => s.id === m.subject_id);

                  return (
                    <div
                      key={m.id}
                      onClick={() => handleSelectMaterial(m)}
                      className={`flex items-start gap-2.5 p-2.5 rounded-lg border transition-all cursor-pointer text-xs ${
                        isCurrent
                          ? "bg-primary/10 border-primary/40 shadow-xs"
                          : "bg-muted/30 border-transparent hover:bg-muted/70 hover:border-border"
                      }`}
                    >
                      <span className="font-mono text-[10px] text-muted-foreground mt-0.5 w-4 shrink-0">
                        {idx + 1}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`font-semibold line-clamp-2 ${
                            isCurrent ? "text-primary" : "text-foreground"
                          }`}
                        >
                          {m.title}
                        </p>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                          {itemSubject && <span>{itemSubject.name}</span>}
                          {m.watched && (
                            <span className="text-emerald-500 font-medium">✓ Watched</span>
                          )}
                        </div>
                      </div>

                      {isCurrent && (
                        <Play className="h-3.5 w-3.5 text-primary fill-primary shrink-0 mt-1" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
