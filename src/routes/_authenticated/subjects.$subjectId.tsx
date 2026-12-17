import { useState, useEffect, useMemo } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { AddMaterialDialog } from "@/components/AddMaterialDialog";
import { EditSubjectDialog } from "@/components/EditSubjectDialog";
import { SubjectPlaylistHero } from "@/components/SubjectPlaylistHero";
import { MaterialCard } from "@/components/MaterialCard";
import { IntegratedStudyWorkspace } from "@/components/IntegratedStudyWorkspace";
import { DocumentBody, ViewerSpinner } from "@/components/DocumentViewer";
import { ShareDialog } from "@/components/ShareDialog";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InlineEdit } from "@/components/InlineEdit";
import {
  type Material,
  type Subject,
  subjectProgress,
  useCreateMaterial,
  useDeleteSubject,
  useMaterials,
  useReorderMaterials,
  useSubject,
  useUpdateSubject,
} from "@/lib/atheneum";
import { applyPrivateUserStateToMaterials } from "@/lib/userPrivateState";
import {
  resolveDocumentResource,
  uploadDocument,
  registerPickedGoogleDriveFile,
} from "@/lib/documents";
import { docKind, storagePathFromUrl } from "@/lib/viewer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import {
  getPublishedSubjectMeta,
  getRetrievedSubject,
  isSubjectRetrieved,
  lookupSharedSubject,
  evaluateUserSubjectAccess,
  recordRecentAccess,
  addRetrievedSubject,
  recordCollaboratorAccess,
  getSubjectCollaborators,
  type SharedSubjectRecord,
} from "@/lib/sharedLibrary";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleDrive, openGoogleDrivePicker, requestGoogleDriveToken } from "@/lib/google-drive";
import {
  Plus,
  Loader2,
  Pencil,
  Trash2,
  Share2,
  Users,
  UserX,
  Cloud,
  FolderOpen,
  ArrowUpDown,
  BookOpen,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type MaterialSortMode = "curated" | "title" | "recent";

interface SubjectRouteSearchParams {
  shared?: string;
  token?: string;
}

export const Route = createFileRoute("/_authenticated/subjects/$subjectId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SubjectRouteSearchParams => {
    return {
      shared: typeof search.shared === "string" ? search.shared : undefined,
      token: typeof search.token === "string" ? search.token : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Subject — Atheneum" },
      {
        name: "description",
        content: "Lectures, playlists, documents and notes for a single subject in Atheneum.",
      },
      { property: "og:title", content: "Subject — Atheneum" },
      {
        property: "og:description",
        content: "Watch lectures, resume progress and keep notes for this subject.",
      },
    ],
  }),
  component: SubjectDetail,
});

function SubjectDetail() {
  const { subjectId } = Route.useParams();
  const searchParams = useSearch({ from: "/_authenticated/subjects/$subjectId" });
  const navigate = useNavigate();
  const { user } = useAuth();
  const { displayName, email } = useUserProfile();
  const drive = useGoogleDrive();

  const dbSubject = useSubject(subjectId);
  const dbMaterials = useMaterials(subjectId);
  const updateSubject = useUpdateSubject();
  const removeSubject = useDeleteSubject();
  const createMaterial = useCreateMaterial(subjectId);
  const reorderMaterials = useReorderMaterials();

  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [isPickingFromDrive, setIsPickingFromDrive] = useState(false);
  const [materialSort, setMaterialSort] = useState<MaterialSortMode>("curated");

  const retrievedRecord = useMemo(() => getRetrievedSubject(subjectId), [subjectId]);
  const publishedRecord = useMemo(() => getPublishedSubjectMeta(subjectId), [subjectId]);
  const [fetchedSharedRecord, setFetchedSharedRecord] = useState<SharedSubjectRecord | null>(null);
  const [isFetchingShared, setIsFetchingShared] = useState(false);

  // Resolve shared subject record locally if opened via share code/token or shared library
  useEffect(() => {
    if (!subjectId || dbSubject.data) return;
    let cancelled = false;
    setIsFetchingShared(true);

    lookupSharedSubject(searchParams.token || subjectId)
      .then((rec) => {
        if (cancelled) return;
        if (rec) {
          setFetchedSharedRecord(rec);
          addRetrievedSubject(rec);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsFetchingShared(false);
      });

    return () => {
      cancelled = true;
    };
  }, [subjectId, searchParams.token, dbSubject.data]);

  // Signal study session start to trigger default focus playlist
  useEffect(() => {
    if (typeof window !== "undefined" && subjectId) {
      window.dispatchEvent(
        new CustomEvent("atheneum:session:start", {
          detail: { subjectId },
        }),
      );
    }
  }, [subjectId]);

  const sharedCandidate = fetchedSharedRecord || retrievedRecord || publishedRecord;

  const accessEvaluation = useMemo(() => {
    if (dbSubject.data && (!user?.id || dbSubject.data.user_id === user.id || !sharedCandidate)) {
      return {
        isOwner: true,
        hasAccess: true,
        isRevoked: false,
        role: "editor" as const,
        isReadOnly: false,
      };
    }
    if (sharedCandidate) {
      const evaluated = evaluateUserSubjectAccess(sharedCandidate, {
        id: user?.id,
        email: user?.email || email,
        displayName,
      });
      if (!evaluated.isOwner && !evaluated.isRevoked && !evaluated.hasAccess) {
        return {
          isOwner: false,
          hasAccess: true,
          isRevoked: false,
          role: sharedCandidate.defaultAccessRole || ("viewer" as const),
          isReadOnly: (sharedCandidate.defaultAccessRole || "viewer") === "viewer",
        };
      }
      return evaluated;
    }
    return {
      isOwner: Boolean(dbSubject.data),
      hasAccess: Boolean(dbSubject.data),
      isRevoked: false,
      role: "viewer" as const,
      isReadOnly: !dbSubject.data,
    };
  }, [dbSubject.data, sharedCandidate, user?.id, user?.email, email, displayName]);

  const activeSubject: Subject | null = useMemo(() => {
    if (accessEvaluation.isRevoked && !accessEvaluation.isOwner) {
      return null;
    }
    if (dbSubject.data) return dbSubject.data;
    if (sharedCandidate) {
      return {
        id: sharedCandidate.id,
        user_id: sharedCandidate.ownerId,
        name: sharedCandidate.name,
        description: sharedCandidate.description,
        color: sharedCandidate.color,
        created_at: sharedCandidate.sharedAt,
      };
    }
    return null;
  }, [dbSubject.data, sharedCandidate, accessEvaluation.isRevoked, accessEvaluation.isOwner]);

  const isReceiver = useMemo(() => {
    if (dbSubject.data && accessEvaluation.isOwner) return false;
    if (searchParams.shared === "1" || Boolean(searchParams.token)) return true;
    if (isSubjectRetrieved(subjectId)) return true;
    if (fetchedSharedRecord) return true;
    if (activeSubject && user?.id && activeSubject.user_id !== user.id) return true;
    return false;
  }, [
    dbSubject.data,
    accessEvaluation.isOwner,
    searchParams.shared,
    searchParams.token,
    subjectId,
    fetchedSharedRecord,
    activeSubject,
    user?.id,
  ]);

  const collaboratorsCount = useMemo(() => {
    if (!subjectId) return 0;
    const list = getSubjectCollaborators(subjectId);
    return list.filter((c) => c.status !== "revoked").length;
  }, [subjectId]);

  useEffect(() => {
    if (isReceiver && subjectId && (user?.id || user?.email || displayName)) {
      recordCollaboratorAccess(subjectId, {
        userId: user?.id,
        userName: displayName || user?.email?.split("@")[0] || "Peer Scholar",
        userEmail: user?.email || email,
      });
    }
  }, [isReceiver, subjectId, user?.id, user?.email, email, displayName]);

  const isReadOnly =
    accessEvaluation.isReadOnly || (isReceiver && accessEvaluation.role === "viewer");

  const ownerName = useMemo(() => {
    if (fetchedSharedRecord?.ownerName) return fetchedSharedRecord.ownerName;
    if (retrievedRecord?.ownerName) return retrievedRecord.ownerName;
    if (publishedRecord?.ownerName) return publishedRecord.ownerName;
    return displayName || "Scholar";
  }, [fetchedSharedRecord, retrievedRecord, publishedRecord, displayName]);

  // Reorderable materials state
  const rawMaterials = useMemo(() => {
    if (dbMaterials.data && dbMaterials.data.length > 0) return dbMaterials.data;
    const shared = retrievedRecord || fetchedSharedRecord || publishedRecord;
    if (shared?.materials && shared.materials.length > 0) {
      return applyPrivateUserStateToMaterials(shared.materials, user?.id);
    }
    return dbMaterials.data ?? [];
  }, [dbMaterials.data, retrievedRecord, fetchedSharedRecord, publishedRecord, user?.id]);

  const [orderedItems, setOrderedItems] = useState<Material[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [isDragOverDropzone, setIsDragOverDropzone] = useState(false);
  const [isUploadingDropped, setIsUploadingDropped] = useState(false);

  // Record recent access
  useEffect(() => {
    if (activeSubject) {
      recordRecentAccess({
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        subjectColor: activeSubject.color,
      });
    }
  }, [activeSubject]);

  useEffect(() => {
    setOrderedItems(rawMaterials);
  }, [rawMaterials]);

  const items = orderedItems.length > 0 ? orderedItems : rawMaterials;
  const sortedItems = useMemo(() => {
    if (materialSort === "title") {
      return [...items].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }
    if (materialSort === "recent") {
      return [...items].sort((a, b) => {
        const tA = new Date(a.updated_at || a.created_at || 0).getTime();
        const tB = new Date(b.updated_at || b.created_at || 0).getTime();
        return tB - tA;
      });
    }
    return items;
  }, [items, materialSort]);

  const videoMaterials = sortedItems.filter(
    (m) =>
      m.kind === "video" ||
      m.kind === "playlist" ||
      Boolean(m.playlist_id) ||
      Boolean(m.youtube_id),
  );
  const documents = sortedItems.filter((m) => m.kind === "document");
  const progress = subjectProgress(items);

  const category = inferSubjectCategory(activeSubject?.name || "", activeSubject?.description);

  // Drag and drop reordering handlers (Owner only)
  const handleDragStart = (id: string) => {
    if (isReadOnly) return;
    setDraggedId(id);
  };

  const handleDragOverItem = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (isReadOnly || !draggedId || draggedId === targetId) return;

    const sourceIdx = orderedItems.findIndex((m) => m.id === draggedId);
    const targetIdx = orderedItems.findIndex((m) => m.id === targetId);
    if (sourceIdx < 0 || targetIdx < 0) return;

    const next = [...orderedItems];
    const [removed] = next.splice(sourceIdx, 1);
    next.splice(targetIdx, 0, removed!);
    setOrderedItems(next);
  };

  const handleDragEnd = async () => {
    setDraggedId(null);
    if (orderedItems.length > 0 && !isReadOnly) {
      const updates = orderedItems.map((item, idx) => ({ id: item.id, position: idx }));
      try {
        await reorderMaterials.mutateAsync(updates);
      } catch (err) {
        console.warn("[handleDragEnd] Reordering persist notice:", err);
      }
    }
  };

  // External file drop handler for quick upload (Owner only)
  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverDropzone(false);
    if (isReadOnly) {
      toast.error("External shared subjects are read-only.");
      return;
    }

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    setIsUploadingDropped(true);
    toast.loading(
      `Saving to PC Vault... (${droppedFiles.length} file${droppedFiles.length > 1 ? "s" : ""})`,
      { id: "drop-upload" },
    );

    try {
      for (const file of droppedFiles) {
        const [doc] = await uploadDocument(file, { subjectId });
        if (doc) {
          await createMaterial.mutateAsync({
            kind: "document",
            title: file.name,
            url: doc.id,
            youtube_id: null,
            playlist_id: null,
          });
        }
      }
      toast.success(`Saved to your PC Vault and added to ${activeSubject?.name || "subject"}`, {
        id: "drop-upload",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save dropped files", {
        id: "drop-upload",
      });
    } finally {
      setIsUploadingDropped(false);
    }
  };

  const handlePickFromDrive = async () => {
    if (isReadOnly) return;
    setIsPickingFromDrive(true);
    try {
      const token = await requestGoogleDriveToken("", user?.email || email || undefined);
      const picked = await openGoogleDrivePicker({ token, multiSelect: true });
      if (picked.length === 0) return;

      for (const file of picked) {
        const doc = await registerPickedGoogleDriveFile(file, subjectId);
        await createMaterial.mutateAsync({
          kind: "document",
          title: doc.name,
          url: doc.id,
          youtube_id: null,
          playlist_id: null,
        });
      }
      toast.success(
        `Linked ${picked.length} ${picked.length === 1 ? "file" : "files"} from Google Drive.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open Google Drive Picker");
    } finally {
      setIsPickingFromDrive(false);
    }
  };

  if ((dbSubject.isLoading || isFetchingShared) && !activeSubject) {
    return (
      <AppShell>
        <Skeleton className="h-32 w-full" />
      </AppShell>
    );
  }

  // Handle Revoked Access Immediately
  if (accessEvaluation.isRevoked && !accessEvaluation.isOwner) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto my-12 rounded-2xl border border-red-500/30 bg-red-500/5 p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-600 border border-red-500/20 mb-4">
            <UserX className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">Access Revoked</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            The owner of this shared subject ({ownerName}) has revoked or restricted your access
            permissions.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild variant="outline">
              <Link to="/shared">Go to Shared Library</Link>
            </Button>
            <Button asChild>
              <Link to="/dashboard">Personal Vault</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!activeSubject) {
    return (
      <AppShell>
        <h1 className="font-serif text-3xl">Subject not found</h1>
        <p className="mt-2 text-muted-foreground">
          This subject may have been deleted or the share link has expired.
        </p>
        <Button asChild className="mt-6">
          <Link to="/dashboard">Back to dashboard</Link>
        </Button>
      </AppShell>
    );
  }

  return (
    <AppShell>
      {/* Top Breadcrumb & Ownership Status */}
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <BackButton
          label={isReceiver ? "Back to Shared Library" : "Back to Studies"}
          fallback={isReceiver ? "/shared" : "/dashboard"}
          className="mb-0"
        />

        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          {isReceiver ? (
            <span>
              Shared by <strong className="text-foreground">{ownerName}</strong> ·{" "}
              <span className="uppercase">{accessEvaluation.role}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <span>Owner</span>
              {collaboratorsCount > 0 && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3 w-3" />
                    {collaboratorsCount}{" "}
                    {collaboratorsCount === 1 ? "collaborator" : "collaborators"}
                  </span>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      <section className="border-b pb-8">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: activeSubject.color }}
            aria-hidden
          />
          <p className="eyebrow">{isReceiver ? "Shared Subject" : "Course of study"}</p>
          <span className="text-muted-foreground/50">·</span>
          <span className="font-mono text-[11px] text-muted-foreground">{category.name}</span>
        </div>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            {/* Subject Title (Editable for Owner, Static for Receiver) */}
            {isReadOnly ? (
              <h1 className="font-serif text-4xl sm:text-5xl font-medium tracking-tight text-foreground">
                {activeSubject.name}
              </h1>
            ) : (
              <InlineEdit
                value={activeSubject.name}
                label="Subject title"
                className="font-serif text-4xl sm:text-5xl font-medium tracking-tight hover:bg-muted/40 px-2 py-1 -ml-2 rounded-lg block"
                inputClassName="font-serif text-3xl sm:text-4xl max-w-xl"
                onSave={async (nextName) => {
                  if (!nextName || nextName === activeSubject.name) return;
                  await updateSubject.mutateAsync({ id: subjectId, name: nextName });
                  toast.success("Subject title updated");
                }}
              />
            )}

            {/* Subject Description (Editable for Owner, Static for Receiver) */}
            {isReadOnly ? (
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground leading-relaxed">
                {activeSubject.description || "No description provided."}
              </p>
            ) : (
              <InlineEdit
                value={activeSubject.description || ""}
                label="Subject description"
                placeholder="Add course description, syllabus, or lecture schedule…"
                multiline
                className="mt-2 max-w-2xl text-sm text-muted-foreground hover:bg-muted/40 px-2 py-1 -ml-2 rounded-lg block"
                inputClassName="text-sm max-w-2xl"
                onSave={async (nextDesc) => {
                  await updateSubject.mutateAsync({ id: subjectId, description: nextDesc || null });
                  toast.success("Subject description updated");
                }}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Open in Full Atelier PDF Studio */}
            <Button
              asChild
              variant="outline"
              size="default"
              className="gap-1.5 border-border hover:border-primary/50"
            >
              <Link
                to="/viewer"
                search={{
                  path: documents[0]
                    ? storagePathFromUrl(documents[0].url) || documents[0].url
                    : undefined,
                  name: documents[0]?.title,
                  subjectId,
                }}
              >
                <BookOpen className="h-4 w-4 text-primary" />
                <span>Atelier PDF</span>
              </Link>
            </Button>

            {/* Share & Access Management Button */}
            <Button
              variant="outline"
              size="default"
              onClick={() => setShareDialogOpen(true)}
              className="gap-1.5 border-border"
            >
              <Share2 className="h-4 w-4 text-primary" />
              <span>{isReceiver ? "Share Link" : "Share & Access"}</span>
              {!isReceiver && collaboratorsCount > 0 && (
                <span className="font-mono text-[11px] text-primary tabular-nums">
                  · {collaboratorsCount}
                </span>
              )}
            </Button>

            {/* Owner-only controls: Edit Subject and Add Material */}
            {!isReadOnly && (
              <>
                <Button variant="outline" size="default" onClick={() => setEditSubjectOpen(true)}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="default"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="mr-2 h-4 w-4" /> Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete subject “{activeSubject.name}”?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently delete this subject and all {items.length} study{" "}
                        {items.length === 1 ? "material" : "materials"} associated with it. This
                        action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={async () => {
                          try {
                            await removeSubject.mutateAsync(subjectId);
                            toast.success("Subject deleted");
                            void navigate({ to: "/dashboard" });
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Failed to delete subject",
                            );
                          }
                        }}
                      >
                        Delete subject
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <AddMaterialDialog
                  subjectId={subjectId}
                  trigger={
                    <Button size="default">
                      <Plus className="mr-2 h-4 w-4" /> Add material
                    </Button>
                  }
                />
              </>
            )}
          </div>
        </div>

        {!isReadOnly && (
          <EditSubjectDialog
            id={subjectId}
            initialName={activeSubject.name}
            initialDescription={activeSubject.description}
            initialColor={activeSubject.color}
            open={editSubjectOpen}
            onOpenChange={setEditSubjectOpen}
          />
        )}

        <ShareDialog
          open={shareDialogOpen}
          onOpenChange={setShareDialogOpen}
          resourceType="subject"
          resourceId={subjectId}
          resourceTitle={activeSubject.name}
        />

        <div className="mt-6 max-w-md space-y-2">
          <Progress value={progress.percent} className="h-2" />
          <p className="text-sm text-muted-foreground">
            {progress.watched} of {progress.total} materials completed · {progress.percent}%
          </p>
        </div>
      </section>

      {/* Integrated Study Workspace: Media Player / Documents + Scratchpad */}
      {videoMaterials.length > 0 ? (
        <section className="mt-8">
          <IntegratedStudyWorkspace
            subjectId={subjectId}
            subjectName={activeSubject.name}
            activeMediaTitle={videoMaterials[0]?.title}
            readOnly={isReadOnly}
          >
            <SubjectPlaylistHero
              videos={videoMaterials}
              subjectName={activeSubject.name}
              subjectColor={activeSubject.color}
              subjectId={subjectId}
              readOnly={isReadOnly}
            />
          </IntegratedStudyWorkspace>
        </section>
      ) : null}

      {/* External Drag and Drop File Dropzone (Owner only) */}
      {!isReadOnly && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOverDropzone(true);
          }}
          onDragLeave={() => setIsDragOverDropzone(false)}
          onDrop={handleFileDrop}
          className={cn(
            "mt-8 rounded-xl border-2 border-dashed p-4 text-center transition-all",
            isDragOverDropzone
              ? "border-primary bg-primary/10 shadow-lg scale-[1.01]"
              : "border-muted-foreground/20 hover:border-primary/40 bg-card/40",
          )}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-muted-foreground">
            {isUploadingDropped ? (
              <div className="flex items-center gap-2 text-primary font-medium">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving directly to your Local PC Vault…</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Cloud className="h-4 w-4 text-primary" />
                  <span>
                    {drive.isConnected && drive.activeProvider === "google_drive"
                      ? `PC Vault + Google Drive (${drive.account?.emailAddress || "Atheneum folder"})`
                      : "Storage: Local PC Vault"}
                  </span>
                </div>
                {drive.quotaWarning && (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    · {drive.quotaWarning}
                  </span>
                )}
                <span className="hidden sm:inline text-muted-foreground/40">·</span>
                <span>
                  <strong>Drop PDF or study files here</strong> (PDF, Word, Excel, PPTX, Text)
                </span>
                <span className="hidden sm:inline text-muted-foreground/40">·</span>
                {drive.isConnected ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPickingFromDrive}
                    onClick={() => void handlePickFromDrive()}
                    className="h-7 px-2.5 text-xs gap-1.5"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    <span>{isPickingFromDrive ? "Opening Picker…" : "Pick from Google Drive"}</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={drive.isLoading}
                    onClick={() =>
                      void drive.connect(user?.email || email || undefined).then(() => {
                        toast.success("Google Drive connected to Atheneum!");
                      })
                    }
                    className="h-7 px-2.5 text-xs gap-1.5"
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    <span>Connect Google Drive</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <Tabs
        defaultValue={
          videoMaterials.length > 0 ? "videos" : documents.length > 0 ? "documents" : "all"
        }
        className="mt-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="videos">Videos ({videoMaterials.length})</TabsTrigger>
            <TabsTrigger value="documents">Documents ({documents.length})</TabsTrigger>
            <TabsTrigger value="reader">Atelier PDF ({documents.length})</TabsTrigger>
            <TabsTrigger value="all">All ({items.length})</TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-3">
            {items.length > 1 && !isReadOnly && materialSort === "curated" && (
              <span className="text-[11px] text-muted-foreground">Drag cards (⋮⋮) to reorder</span>
            )}

            <Select
              value={materialSort}
              onValueChange={(v) => setMaterialSort(v as MaterialSortMode)}
            >
              <SelectTrigger className="h-8 w-[148px] text-xs bg-card border-border/80">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Sort items" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="curated">Curated Order</SelectItem>
                <SelectItem value="title">Title (A–Z)</SelectItem>
                <SelectItem value="recent">Newest First</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value="videos" className="mt-6">
          <MaterialGrid
            items={videoMaterials}
            readOnly={isReadOnly || materialSort !== "curated"}
            empty="No video lectures or playlists added to this subject yet. Use 'Add material' above."
            onDragStart={handleDragStart}
            onDragOverItem={handleDragOverItem}
            onDragEnd={handleDragEnd}
          />
        </TabsContent>

        <TabsContent value="documents" className="mt-6">
          <MaterialGrid
            items={documents}
            readOnly={isReadOnly || materialSort !== "curated"}
            empty="No documents attached to this subject yet. Drop files above or use 'Add material'."
            onDragStart={handleDragStart}
            onDragOverItem={handleDragOverItem}
            onDragEnd={handleDragEnd}
          />
        </TabsContent>

        <TabsContent value="reader" className="mt-6">
          <SubjectAtelierPdfPane
            subjectId={subjectId}
            subjectName={activeSubject.name}
            documents={documents}
            shareToken={searchParams.token}
          />
        </TabsContent>

        <TabsContent value="all" className="mt-6">
          <MaterialGrid
            items={sortedItems}
            readOnly={isReadOnly || materialSort !== "curated"}
            empty={
              isReadOnly
                ? "No course materials published in this shared curriculum."
                : "No study materials added yet. Use 'Add material' or drop files above."
            }
            onDragStart={handleDragStart}
            onDragOverItem={handleDragOverItem}
            onDragEnd={handleDragEnd}
          />
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}

function SubjectAtelierPdfPane({
  subjectId,
  subjectName,
  documents,
  shareToken,
}: {
  subjectId: string;
  subjectName: string;
  documents: Material[];
  shareToken?: string;
}) {
  const [selectedId, setSelectedId] = useState<string>(() => documents[0]?.id ?? "");

  useEffect(() => {
    if (!documents.some((d) => d.id === selectedId)) {
      setSelectedId(documents[0]?.id ?? "");
    }
  }, [documents, selectedId]);

  const activeDoc = documents.find((d) => d.id === selectedId) || documents[0];
  const storedPath = activeDoc ? storagePathFromUrl(activeDoc.url) || activeDoc.url : "";

  const resolvedQuery = useQuery({
    queryKey: ["subject-inline-doc", activeDoc?.id, storedPath, shareToken],
    queryFn: () => resolveDocumentResource(storedPath, activeDoc?.title || "Document", shareToken),
    enabled: Boolean(activeDoc && storedPath),
    staleTime: 10 * 60 * 1000,
  });

  if (documents.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-3">
        <BookOpen className="mx-auto h-8 w-8 text-primary/70" />
        <h3 className="font-serif text-lg font-medium text-foreground">
          No PDFs or Documents in {subjectName} Yet
        </h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
          Drop PDFs above, upload files to this subject, or launch the full Atelier PDF Studio to
          read directly from your computer.
        </p>
        <div className="pt-1">
          <Button asChild size="sm" className="gap-1.5 text-xs">
            <Link to="/viewer" search={{ subjectId }}>
              <FolderOpen className="h-3.5 w-3.5" /> Open Atelier PDF Studio
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <BookOpen className="h-4 w-4 text-primary shrink-0" />
          <Select value={activeDoc?.id} onValueChange={setSelectedId}>
            <SelectTrigger className="h-8 max-w-sm text-xs bg-background">
              <SelectValue placeholder="Choose a document to read" />
            </SelectTrigger>
            <SelectContent>
              {documents.map((doc) => (
                <SelectItem key={doc.id} value={doc.id}>
                  {doc.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {activeDoc && (
          <Button asChild variant="outline" size="sm" className="h-8 text-xs gap-1.5">
            <Link
              to="/viewer"
              search={{
                path: storedPath,
                name: activeDoc.title,
                subjectId,
                token: shareToken,
              }}
            >
              <ExternalLink className="h-3.5 w-3.5 text-primary" />
              <span>Open Full Studio</span>
            </Link>
          </Button>
        )}
      </div>

      {resolvedQuery.isLoading ? (
        <ViewerSpinner label="Opening document in Atelier…" name={activeDoc?.title} />
      ) : resolvedQuery.data ? (
        <DocumentBody
          src={resolvedQuery.data.viewUrl}
          name={activeDoc?.title || "Document"}
          kind={docKind(resolvedQuery.data.filename || activeDoc?.title || "pdf")}
          subjectName={subjectName}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card p-8 text-center space-y-3">
          <p className="text-sm text-foreground font-serif">
            Attach or open “{activeDoc?.title}” in the full Atelier PDF Studio.
          </p>
          <Button asChild size="sm" className="text-xs gap-1.5">
            <Link
              to="/viewer"
              search={{
                path: storedPath,
                name: activeDoc?.title,
                subjectId,
                token: shareToken,
              }}
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open in Atelier PDF Studio
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function MaterialGrid({
  items,
  readOnly = false,
  empty,
  onDragStart,
  onDragOverItem,
  onDragEnd,
}: {
  items: Material[];
  readOnly?: boolean;
  empty: string;
  onDragStart: (id: string) => void;
  onDragOverItem: (e: React.DragEvent, id: string) => void;
  onDragEnd: () => void;
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed bg-card/40 p-12 text-center text-muted-foreground">
        {empty}
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {items.map((material) => (
        <MaterialCard
          key={material.id}
          material={material}
          readOnly={readOnly}
          isDraggable={!readOnly}
          onDragStart={() => onDragStart(material.id)}
          onDragOver={(e) => onDragOverItem(e, material.id)}
          onDragEnd={onDragEnd}
        />
      ))}
    </div>
  );
}
