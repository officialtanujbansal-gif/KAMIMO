import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getPlaylistItems } from "@/lib/playlist.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { type Material, useDeleteMaterial, useUpdateMaterial } from "@/lib/atheneum";
import { formatDuration, youtubeThumbnail } from "@/lib/youtube";
import { docKind, googleViewerTabUrl, storagePathFromUrl } from "@/lib/viewer";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { SubjectShareDialog } from "@/components/SubjectShareDialog";
import { getPublishedSubjectMeta, recordRecentAccess } from "@/lib/sharedLibrary";

import { toast } from "sonner";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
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
  Clock,
  Lightbulb,
  FileQuestion,
  Layers,
  Sparkles,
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
  const [confirmDiscardNotes, setConfirmDiscardNotes] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const update = useUpdateMaterial();
  const remove = useDeleteMaterial();

  const isNotesDirty = editingNotes && notes !== (material.notes ?? "");
  useUnsavedChangesWarning(isNotesDirty, "You have unsaved notes edits.");

  useEffect(() => {
    setNotes(material.notes ?? "");
  }, [material.notes]);

  const kind = material.kind;
  const storedPath = storagePathFromUrl(material.url);
  const fileName = storedPath ? decodeURIComponent(storedPath.split("/").pop() ?? "") : "";
  const subKind = docKind(material.title || fileName || material.url);

  const Icon =
    kind === "document"
      ? subKind === "xlsx" || subKind === "csv"
        ? FileSpreadsheet
        : FileText
      : kind === "playlist"
        ? ListVideo
        : PlayCircle;

  const isPlaylistMaterial = material.kind === "playlist" || Boolean(material.playlist_id);
  const playlistPreview = useQuery({
    queryKey: ["playlist-items", material.playlist_id],
    queryFn: () => getPlaylistItems(material.playlist_id, false),
    enabled: isPlaylistMaterial && Boolean(material.playlist_id),
    staleTime: 60 * 60 * 1000,
  });
  const playlistThumb = material.youtube_id
    ? youtubeThumbnail(material.youtube_id)
    : playlistPreview.data?.playlist?.thumbnail ||
      playlistPreview.data?.items?.[0]?.thumbnail ||
      "";

  const isDirectWeb =
    material.url &&
    (material.url.startsWith("http://") ||
      material.url.startsWith("https://") ||
      material.url.startsWith("blob:"));

  const viewerSearch = {
    path: storedPath || (kind === "document" && !isDirectWeb ? material.url : undefined),
    url: isDirectWeb ? material.url : undefined,
    name: material.title,
    subjectId: material.subject_id,
  };

  async function setWatched(watched: boolean) {
    try {
      await update.mutateAsync({
        id: material.id,
        watched,
        ...(watched ? {} : { progress_seconds: 0, playlist_index: 0, playlist_video_id: null }),
      });
      toast.success(watched ? "Marked as completed" : "Marked as unwatched");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update watch status");
    }
  }

  async function handleCompleted(duration: number) {
    if (material.watched) return;
    try {
      await update.mutateAsync({
        id: material.id,
        watched: true,
        duration_seconds: Math.floor(duration),
      });
      toast.success(`“${material.title}” completed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record completion");
    }
  }

  const playlistItemsCount =
    playlistPreview.data?.items?.length || playlistPreview.data?.playlist?.itemCount || 0;

  const percent = material.watched
    ? 100
    : material.kind === "playlist" && playlistItemsCount > 0
      ? Math.min(
          99,
          Math.round(
            (((material.playlist_index ?? 0) +
              (material.duration_seconds > 0
                ? Math.min(0.99, material.progress_seconds / material.duration_seconds)
                : 0)) /
              playlistItemsCount) *
              100,
          ),
        )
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
            <ActionTooltip label="Drag to reorder">
              <div
                className="mt-1 cursor-grab text-muted-foreground/70 hover:text-foreground active:cursor-grabbing shrink-0"
                aria-label="Drag handle"
              >
                <GripVertical className="h-4 w-4" />
              </div>
            </ActionTooltip>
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
                  try {
                    await update.mutateAsync({ id: material.id, title: nextTitle });
                    toast.success("Title updated");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to update title");
                  }
                }}
              />
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground">
              <span className="uppercase">{kind === "document" ? subKind : kind}</span>
              {material.watched ? (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="h-3 w-3" /> Completed
                  </span>
                </>
              ) : material.kind === "playlist" && playlistItemsCount > 0 ? (
                <>
                  <span>·</span>
                  <span className="tabular-nums">
                    Video {(material.playlist_index ?? 0) + 1} of {playlistItemsCount} ({percent}%)
                  </span>
                </>
              ) : material.progress_seconds > 0 ? (
                <>
                  <span>·</span>
                  <span className="tabular-nums">
                    {formatDuration(material.progress_seconds)} in
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        <DropdownMenu>
          <ActionTooltip label="Material options">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Material options">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
          </ActionTooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => void setWatched(!material.watched)}>
              {material.watched ? "Mark as unwatched" : "Mark as completed"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditingNotes((v) => !v)}>
              {editingNotes ? "Hide notes" : "Edit notes"}
            </DropdownMenuItem>
            {isPlaylistMaterial && material.playlist_id && (
              <DropdownMenuItem asChild>
                <Link to="/playlist" search={{ list: material.playlist_id, title: material.title }}>
                  Open in playlist viewer
                </Link>
              </DropdownMenuItem>
            )}
            {material.kind === "document" && (
              <DropdownMenuItem asChild>
                <Link to="/viewer" search={viewerSearch}>
                  Open in Kamimo Reader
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

            <DropdownMenuSeparator />
            <div className="px-2 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              AI Apps
            </div>
            <DropdownMenuItem
              onClick={() =>
                openAiAssistant({
                  subjectId: material.subject_id,
                  materialId: material.id,
                  subject: material.title,
                  screenText: material.notes || undefined,
                  action: "summarise_notes",
                })
              }
            >
              <Clock className="mr-2 h-4 w-4 text-primary" />
              Summarise my notes
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                openAiAssistant({
                  subjectId: material.subject_id,
                  materialId: material.id,
                  subject: material.title,
                  screenText: material.notes || undefined,
                  action: "make_quiz",
                })
              }
            >
              <FileQuestion className="mr-2 h-4 w-4 text-primary" />
              Make 10 quiz questions
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                openAiAssistant({
                  subjectId: material.subject_id,
                  materialId: material.id,
                  subject: material.title,
                  screenText: material.notes || undefined,
                  action: "make_flashcards",
                })
              }
            >
              <Layers className="mr-2 h-4 w-4 text-primary" />
              Make flashcards
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                openAiAssistant({
                  subjectId: material.subject_id,
                  materialId: material.id,
                  subject: material.title,
                  screenText: material.notes || undefined,
                  action: "explain_simply",
                })
              }
            >
              <Lightbulb className="mr-2 h-4 w-4 text-primary" />
              Explain simply
            </DropdownMenuItem>

            {!readOnly && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                  onSelect={(e) => {
                    e.preventDefault();
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="space-y-4">
        {isPlaylistMaterial && material.playlist_id && (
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
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#1A1A1D]">
                    <ListVideo className="h-10 w-10 text-[#F3F2EE]/50" />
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

        {material.kind === "video" && !isPlaylistMaterial && (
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
            <Button asChild size="sm" variant="default" className="h-8 text-xs">
              <Link to="/viewer" search={viewerSearch}>
                <BookOpen className="mr-1.5 h-3.5 w-3.5" />
                {storedPath ? "Read in Kamimo" : "Open in Viewer"}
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
              onChange={(e) => {
                setNotes(e.target.value);
                if (confirmDiscardNotes) setConfirmDiscardNotes(false);
              }}
              rows={3}
              placeholder="Personal notes, quotes, key reflections…"
              className="text-xs font-sans"
            />
            {confirmDiscardNotes && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200"
                role="alert"
              >
                <span>Discard unsaved note changes?</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setConfirmDiscardNotes(false)}
                  >
                    Keep editing
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      setNotes(material.notes ?? "");
                      setConfirmDiscardNotes(false);
                      setEditingNotes(false);
                    }}
                  >
                    Discard
                  </Button>
                </div>
              </div>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                className="h-7 text-xs"
                disabled={update.isPending}
                title={update.isPending ? "Saving notes…" : undefined}
                onClick={async () => {
                  try {
                    await update.mutateAsync({ id: material.id, notes });
                    setConfirmDiscardNotes(false);
                    setEditingNotes(false);
                    toast.success("Notes saved");
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to save notes");
                  }
                }}
              >
                Save notes
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                onClick={() => {
                  if (isNotesDirty) {
                    setConfirmDiscardNotes(true);
                    return;
                  }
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
                role="button"
                tabIndex={0}
                onClick={() => setEditingNotes(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setEditingNotes(true);
                  }
                }}
                className="rounded p-1 transition-colors cursor-pointer group/note hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                title="Click or press Enter to edit private note"
              >
                <p className="whitespace-pre-wrap text-xs text-muted-foreground line-clamp-3">
                  {material.notes}
                </p>
              </div>
            ) : (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                onClick={() => setEditingNotes(true)}
              >
                + Add a private note
              </button>
            )}
          </div>
        )}

        {/* One-click AI Apps Actions */}
        <div className="pt-2 border-t flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground flex items-center gap-1 font-medium mr-0.5">
            <Sparkles className="h-3 w-3 text-primary" /> AI Apps:
          </span>
          <button
            type="button"
            onClick={() =>
              openAiAssistant({
                subjectId: material.subject_id,
                materialId: material.id,
                subject: material.title,
                screenText: material.notes || undefined,
                action: "summarise_notes",
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-border bg-background hover:bg-primary/5 hover:border-primary/40 hover:text-primary px-2 py-0.5 text-[10.5px] text-muted-foreground transition-colors cursor-pointer"
            title="Summarise notes for this material"
          >
            <Clock className="h-2.5 w-2.5 text-primary" /> Summarise notes
          </button>

          <button
            type="button"
            onClick={() =>
              openAiAssistant({
                subjectId: material.subject_id,
                materialId: material.id,
                subject: material.title,
                screenText: material.notes || undefined,
                action: "make_quiz",
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-border bg-background hover:bg-primary/5 hover:border-primary/40 hover:text-primary px-2 py-0.5 text-[10.5px] text-muted-foreground transition-colors cursor-pointer"
            title="Generate a 10-question practice quiz"
          >
            <FileQuestion className="h-2.5 w-2.5 text-primary" /> 10 Quiz Questions
          </button>

          <button
            type="button"
            onClick={() =>
              openAiAssistant({
                subjectId: material.subject_id,
                materialId: material.id,
                subject: material.title,
                screenText: material.notes || undefined,
                action: "make_flashcards",
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-border bg-background hover:bg-primary/5 hover:border-primary/40 hover:text-primary px-2 py-0.5 text-[10.5px] text-muted-foreground transition-colors cursor-pointer"
            title="Generate spaced-repetition flashcards"
          >
            <Layers className="h-2.5 w-2.5 text-primary" /> Flashcards
          </button>

          <button
            type="button"
            onClick={() =>
              openAiAssistant({
                subjectId: material.subject_id,
                materialId: material.id,
                subject: material.title,
                screenText: material.notes || undefined,
                action: "explain_simply",
              })
            }
            className="inline-flex items-center gap-1 rounded-md border border-border bg-background hover:bg-primary/5 hover:border-primary/40 hover:text-primary px-2 py-0.5 text-[10.5px] text-muted-foreground transition-colors cursor-pointer"
            title="Explain intuitively with the Feynman technique"
          >
            <Lightbulb className="h-2.5 w-2.5 text-primary" /> Explain simply
          </button>
        </div>
      </CardContent>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{material.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this study material? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                try {
                  await remove.mutateAsync(material.id);
                  toast.success("Material deleted");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to delete material");
                }
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const category = inferSubjectCategory(name, description);
  const publishedMeta = getPublishedSubjectMeta(id);

  const handleCardClick = () => {
    recordRecentAccess({
      subjectId: id,
      subjectName: name,
      subjectColor: color,
    });
    void navigate({ to: "/subjects/$subjectId", params: { subjectId: id } });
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
        className="lossless-card group/subcard relative flex flex-col justify-between min-h-[185px] h-full cursor-pointer overflow-hidden border-border/80 bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none p-0 transition-colors hover:border-primary/50"
      >
        <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 px-5 pt-4 pb-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 mb-2 text-[11px] font-mono text-muted-foreground">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <span>{category.name}</span>
              {publishedMeta && (
                <>
                  <span>·</span>
                  <span className="text-primary">Shared</span>
                </>
              )}
            </div>

            <h3
              className="font-serif font-semibold text-lg tracking-tight text-foreground transition-colors group-hover/subcard:text-primary line-clamp-1"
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
                  className="h-8 w-8 text-muted-foreground/80 hover:text-foreground hover:bg-muted/80"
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
                  <Share2 className="mr-2 h-4 w-4 text-primary" />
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
                    setDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  <span>Delete subject</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent className="space-y-2 px-5 pb-4 pt-2 border-t border-border/50 mt-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
            <span className="text-[11px]">
              {done} of {total} items
            </span>
            <span className="font-semibold text-foreground text-xs">{percent}%</span>
          </div>
          <Progress value={percent} className="h-1.5" />
        </CardContent>
      </Card>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete subject “{name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this subject and all {total} study{" "}
              {total === 1 ? "material" : "materials"} associated with it. This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.stopPropagation();
                try {
                  onDelete();
                  toast.success("Subject deleted");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed to delete subject");
                }
              }}
            >
              Delete subject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
