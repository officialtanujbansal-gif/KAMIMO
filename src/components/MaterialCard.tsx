import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getPlaylistItems } from "@/lib/playlist.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { YouTubePlayer } from "@/components/YouTubePlayer";
import { PlaylistViewer } from "@/components/PlaylistViewer";
import { InlineEdit } from "@/components/InlineEdit";
import { EditSubjectDialog } from "@/components/EditSubjectDialog";
import { type Material, useDeleteMaterial, useUpdateMaterial } from "@/lib/atheneum";
import { formatDuration, youtubeThumbnail } from "@/lib/youtube";
import { docKind, googleViewerTabUrl, storagePathFromUrl } from "@/lib/viewer";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { SubjectShareDialog } from "@/components/SubjectShareDialog";
import { getPublishedSubjectMeta, recordRecentAccess } from "@/lib/sharedLibrary";

import { toast } from "sonner";
import {
  MoreVertical,
  ExternalLink,
  FileText,
  ListVideo,
  PlayCircle,
  GripVertical,
  BookOpen,
  CheckCircle2,
  FileSpreadsheet,
  Pencil,
  Trash2,
  Share2,
  Shield,
} from "lucide-react";

export function MaterialCard({
  material,
  isDraggable = false,
  readOnly = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: {
  material: Material;
  isDraggable?: boolean;
  readOnly?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [notes, setNotes] = useState(material.notes ?? "");
  const [editingNotes, setEditingNotes] = useState(false);
  const update = useUpdateMaterial();
  const remove = useDeleteMaterial();

  useEffect(() => {
    setNotes(material.notes ?? "");
  }, [material.notes]);

  const kind = material.kind;
  const storedPath = storagePathFromUrl(material.url);
  const fileName = storedPath ? decodeURIComponent(storedPath.split("/").pop() ?? "") : "";
  const subKind = docKind(material.url || fileName || material.title);

  const Icon =
    kind === "document"
      ? subKind === "xlsx" || subKind === "csv"
        ? FileSpreadsheet
        : FileText
      : kind === "playlist"
        ? ListVideo
        : PlayCircle;

  const playlistPreview = useQuery({
    queryKey: ["playlist-items", material.playlist_id],
    queryFn: () => getPlaylistItems(material.playlist_id, false),
    enabled: material.kind === "playlist" && Boolean(material.playlist_id),
    staleTime: 10 * 60 * 1000,
  });
  const playlistThumb = material.youtube_id
    ? youtubeThumbnail(material.youtube_id)
    : playlistPreview.data?.playlist?.thumbnail ||
      playlistPreview.data?.items?.[0]?.thumbnail ||
      `https://i.ytimg.com/vi_webp/${material.playlist_id}/hqdefault.webp`;

  const isDirectWeb =
    material.url &&
    (material.url.startsWith("http://") ||
      material.url.startsWith("https://") ||
      material.url.startsWith("blob:"));

  const viewerSearch = {
    path: storedPath || undefined,
    url: isDirectWeb ? material.url : storedPath ? undefined : material.url,
    name: material.title,
    subjectId: material.subject_id,
  };

  async function setWatched(watched: boolean) {
    await update.mutateAsync({
      id: material.id,
      watched,
      ...(watched ? {} : { progress_seconds: 0 }),
    });
    toast.success(watched ? "Marked as completed" : "Marked as unwatched");
  }

  async function handleCompleted(duration: number) {
    if (material.watched) return;
    await update.mutateAsync({
      id: material.id,
      watched: true,
      duration_seconds: Math.floor(duration),
    });
    toast.success(`“${material.title}” completed`);
  }

  const percent = material.watched
    ? 100
    : material.duration_seconds > 0
      ? Math.min(99, Math.round((material.progress_seconds / material.duration_seconds) * 100))
      : 0;

  return (
    <Card
      draggable={!readOnly && isDraggable}
      onDragStart={!readOnly ? onDragStart : undefined}
      onDragOver={!readOnly ? onDragOver : undefined}
      onDragLeave={!readOnly ? onDragLeave : undefined}
      onDrop={!readOnly ? onDrop : undefined}
      onDragEnd={!readOnly ? onDragEnd : undefined}
      className="lossless-card overflow-hidden border-border/80 bg-card shadow-xs group/card"
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="flex min-w-0 items-start gap-2 sm:gap-3 flex-1">
          {!readOnly && isDraggable && (
            <div
              className="mt-1 cursor-grab text-muted-foreground/50 hover:text-foreground active:cursor-grabbing shrink-0"
              title="Drag to reorder"
            >
              <GripVertical className="h-4 w-4" />
            </div>
          )}
          <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary/80" aria-hidden />
          <div className="min-w-0 flex-1">
            {readOnly ? (
              <h4 className="font-serif text-lg leading-snug font-medium text-foreground truncate block">
                {material.title}
              </h4>
            ) : (
              <InlineEdit
                value={material.title}
                label="Material title"
                className="font-serif text-lg leading-snug font-medium hover:bg-muted/50 px-1 py-0.5 -ml-1 rounded truncate block"
                inputClassName="font-serif text-base"
                onSave={async (nextTitle) => {
                  if (!nextTitle || nextTitle === material.title) return;
                  await update.mutateAsync({ id: material.id, title: nextTitle });
                  toast.success("Title updated");
                }}
              />
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="capitalize text-[11px]">
                {kind === "document" ? subKind.toUpperCase() : kind}
              </Badge>
              {material.watched ? (
                <Badge
                  variant="default"
                  className="bg-emerald-700 hover:bg-emerald-800 text-[11px] gap-1"
                >
                  <CheckCircle2 className="h-3 w-3" /> Completed
                </Badge>
              ) : material.progress_seconds > 0 ? (
                <span className="text-xs text-muted-foreground">
                  {formatDuration(material.progress_seconds)} in
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Material options">
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => void setWatched(!material.watched)}>
              {material.watched ? "Mark as unwatched" : "Mark as completed"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditingNotes((v) => !v)}>
              {editingNotes ? "Hide notes" : "Edit notes"}
            </DropdownMenuItem>
            {material.kind === "playlist" && material.playlist_id && (
              <DropdownMenuItem asChild>
                <Link to="/playlist" search={{ list: material.playlist_id, title: material.title }}>
                  Open in playlist viewer
                </Link>
              </DropdownMenuItem>
            )}
            {material.kind === "document" && (
              <DropdownMenuItem asChild>
                <Link to="/viewer" search={viewerSearch}>
                  Read in Atheneum
                </Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <a
                href={
                  material.url?.startsWith("http://") || material.url?.startsWith("https://")
                    ? material.url
                    : googleViewerTabUrl(
                        storedPath || material.url || material.title,
                        material.title,
                      )
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Open in new tab
              </a>
            </DropdownMenuItem>

            {!readOnly && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={async () => {
                    await remove.mutateAsync(material.id);
                    toast.success("Material deleted");
                  }}
                >
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="space-y-4">
        {material.kind === "playlist" && material.playlist_id && (
          <>
            {expanded ? (
              <PlaylistViewer playlistId={material.playlist_id} title={material.title} />
            ) : (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label={`Expand playlist ${material.title}`}
                className="group relative block aspect-video w-full overflow-hidden rounded-lg border bg-muted"
              >
                {playlistThumb ? (
                  <img
                    src={playlistThumb}
                    alt={`Thumbnail for ${material.title}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    onError={(e) => {
                      if (material.playlist_id) {
                        e.currentTarget.src = `https://i.ytimg.com/vi_webp/${material.playlist_id}/hqdefault.webp`;
                      }
                    }}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <ListVideo className="h-10 w-10 text-muted-foreground" />
                  </div>
                )}
                <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ink/30">
                  <ListVideo className="h-10 w-10 text-primary-foreground drop-shadow" />
                  <span className="text-xs font-medium text-primary-foreground">
                    Tap to expand playlist
                  </span>
                </span>
              </button>
            )}
            <Progress value={percent} className="h-1.5" />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setExpanded((v) => !v)}
              >
                <ListVideo className="mr-1.5 h-3.5 w-3.5" />
                {expanded ? "Collapse playlist" : "Expand playlist"}
              </Button>
              <Button asChild variant="ghost" size="sm" className="h-8 text-xs">
                <Link to="/playlist" search={{ list: material.playlist_id, title: material.title }}>
                  Open full viewer
                </Link>
              </Button>
            </div>
          </>
        )}

        {material.kind === "video" && (
          <>
            {playing ? (
              <YouTubePlayer material={material} onCompleted={(d) => void handleCompleted(d)} />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="group relative block aspect-video w-full overflow-hidden rounded-lg border bg-muted"
              >
                {material.youtube_id ? (
                  <img
                    src={youtubeThumbnail(material.youtube_id)}
                    alt={`Thumbnail for ${material.title}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <PlayCircle className="h-10 w-10 text-muted-foreground" />
                  </div>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-ink/25">
                  <PlayCircle className="h-14 w-14 text-primary-foreground drop-shadow" />
                </span>
              </button>
            )}
            <Progress value={percent} className="h-1.5" />
          </>
        )}

        {material.kind === "document" && (
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="sm" variant="default" className="h-8 text-xs shadow-sm">
              <Link to="/viewer" search={viewerSearch}>
                <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                {storedPath ? "Read in Atheneum" : "Open in Viewer"}
              </Link>
            </Button>
            {!storedPath && (
              <a
                href={material.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                Open original <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
            {fileName && (
              <span className="text-[11px] text-muted-foreground truncate max-w-xs">
                {fileName}
              </span>
            )}
          </div>
        )}

        {/* Notes section */}
        {editingNotes ? (
          <div className="space-y-2 pt-1 border-t">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Personal notes, quotes, key reflections…"
              className="text-xs font-sans"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                className="h-7 text-xs"
                onClick={async () => {
                  await update.mutateAsync({ id: material.id, notes });
                  setEditingNotes(false);
                  toast.success("Notes saved");
                }}
              >
                Save notes
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  setNotes(material.notes ?? "");
                  setEditingNotes(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-1 pt-1 border-t">
            <div className="flex items-center justify-between">
              <p className="eyebrow text-[10px]">Private Notes</p>
              {material.notes && (
                <button
                  type="button"
                  onClick={() => setEditingNotes(true)}
                  className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1"
                >
                  <Pencil className="h-2.5 w-2.5" /> Edit
                </button>
              )}
            </div>
            {material.notes ? (
              <div
                onClick={() => setEditingNotes(true)}
                className="rounded p-1 transition-colors cursor-pointer group/note hover:bg-muted/50"
                title="Click to edit private note"
              >
                <p className="whitespace-pre-wrap text-xs text-muted-foreground line-clamp-3">
                  {material.notes}
                </p>
              </div>
            ) : (
              <button
                type="button"
                className="text-xs text-muted-foreground/80 underline-offset-4 hover:underline hover:text-foreground"
                onClick={() => setEditingNotes(true)}
              >
                + Add a private note
              </button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SubjectCard({
  id,
  name,
  description,
  color,
  done,
  total,
  percent,
  onDelete,
}: {
  id: string;
  name: string;
  description: string | null;
  color: string;
  done: number;
  total: number;
  percent: number;
  onDelete: () => void;
}) {
  const navigate = useNavigate();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  const category = inferSubjectCategory(name, description);
  const CategoryIcon = category.Icon;
  const publishedMeta = getPublishedSubjectMeta(id);

  const handleCardClick = () => {
    recordRecentAccess({
      subjectId: id,
      subjectName: name,
      subjectColor: color,
    });
    navigate({ to: "/subjects/$subjectId", params: { subjectId: id } });
  };

  return (
    <>
      <Card
        role="button"
        tabIndex={0}
        onClick={handleCardClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleCardClick();
          }
        }}
        className="lossless-card group/subcard relative flex flex-col justify-between min-h-[195px] h-full cursor-pointer overflow-hidden border-border/80 bg-card shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none p-0 transition-all hover:shadow-md"
      >
        {/* Color accent strip & top ambient glow */}
        <span
          className="absolute inset-y-0 left-0 w-1.5 transition-all group-hover/subcard:w-2 z-10"
          style={{ backgroundColor: color }}
        />
        <div
          className="absolute top-0 right-0 w-28 h-28 opacity-10 pointer-events-none rounded-bl-full transition-opacity group-hover/subcard:opacity-20"
          style={{ backgroundColor: color }}
        />

        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 pl-6 pr-4 pt-4 pb-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span
                className="h-2 w-2 rounded-full ring-2 ring-background"
                style={{ backgroundColor: color }}
              />
              {/* Category Color Tag & Icon */}
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium border ${category.badgeBg} ${category.badgeBorder} ${category.badgeText}`}
              >
                <CategoryIcon className="h-3 w-3" />
                <span>{category.name}</span>
              </span>

              {/* Shared indicator if shared */}
              {publishedMeta && (
                <span className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded-full font-mono bg-amber-500/10 text-amber-600 border border-amber-500/20">
                  <Share2 className="h-2.5 w-2.5" />
                  <span>SHARED</span>
                </span>
              )}
            </div>

            <h3
              className="font-sans font-bold text-lg tracking-tight text-foreground transition-colors group-hover/subcard:text-primary line-clamp-1"
              title={name}
            >
              {name}
            </h3>
            {description ? (
              <p className="mt-1 line-clamp-2 text-xs text-muted-foreground leading-relaxed">
                {description}
              </p>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground/60 italic">No description</p>
            )}
          </div>

          <div
            className="shrink-0"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground/80 hover:text-foreground hover:bg-muted/80 lossless-press"
                  aria-label={`Options for ${name}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-44"
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setShareDialogOpen(true);
                  }}
                >
                  <Share2 className="mr-2 h-4 w-4 text-amber-500" />
                  <span>Share subject</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditDialogOpen(true);
                  }}
                >
                  <Pencil className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>Edit subject</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCardClick();
                  }}
                >
                  <BookOpen className="mr-2 h-4 w-4 text-muted-foreground" />
                  <span>Open subject</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete();
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  <span>Delete subject</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent className="space-y-2 pl-6 pr-5 pb-4 pt-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="gridscape-coord text-[10px]">
              {done} of {total} nodes completed
            </span>
            <span className="font-semibold text-foreground/90 font-mono text-xs">{percent}%</span>
          </div>
          <Progress value={percent} className="h-1.5" />
        </CardContent>
      </Card>

      <EditSubjectDialog
        id={id}
        initialName={name}
        initialDescription={description}
        initialColor={color}
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
      />

      <SubjectShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        subjectId={id}
        subjectName={name}
      />
    </>
  );
}
