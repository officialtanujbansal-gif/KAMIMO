import { useState, useEffect, useMemo } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AddMaterialDialog } from "@/components/AddMaterialDialog";
import { EditSubjectDialog } from "@/components/EditSubjectDialog";
import { SubjectPlaylistHero } from "@/components/SubjectPlaylistHero";
import { MaterialCard } from "@/components/MaterialCard";
import { IntegratedStudyWorkspace } from "@/components/IntegratedStudyWorkspace";
import { SubjectShareDialog } from "@/components/SubjectShareDialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InlineEdit } from "@/components/InlineEdit";
import {
  type Material,
  type Subject,
  subjectProgress,
  useCreateMaterial,
  useDeleteSubject,
  useMaterials,
  useSubject,
  useUpdateSubject,
} from "@/lib/atheneum";
import { applyPrivateUserStateToMaterials } from "@/lib/userPrivateState";
import { uploadDocumentFile } from "@/lib/documents";
import { storedFileUrl } from "@/lib/viewer";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import {
  getPublishedSubjectMeta,
  getRetrievedSubject,
  isSubjectRetrieved,
  recordRecentAccess,
  lookupSharedSubject,
  addRetrievedSubject,
  recordCollaboratorAccess,
  evaluateUserSubjectAccess,
  getSubjectCollaborators,
  type SharedSubjectRecord,
} from "@/lib/sharedLibrary";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleDrive } from "@/lib/google-drive";
import {
  ArrowLeft,
  Plus,
  UploadCloud,
  Loader2,
  Pencil,
  Trash2,
  Share2,
  Shield,
  BookOpen,
  Users,
  Crown,
  UserX,
  Cloud,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface SubjectRouteSearchParams {
  shared?: string;
}

export const Route = createFileRoute("/_authenticated/subjects/$subjectId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SubjectRouteSearchParams => {
    return {
      shared: typeof search.shared === "string" ? search.shared : undefined,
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

  const dbSubject = useSubject(subjectId);
  const dbMaterials = useMaterials(subjectId);
  const updateSubject = useUpdateSubject();
  const removeSubject = useDeleteSubject();
  const createMaterial = useCreateMaterial(subjectId);

  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  // Fallback to retrieved shared record if viewed as receiver or external
  const retrievedRecord = useMemo(() => getRetrievedSubject(subjectId), [subjectId]);
  const publishedRecord = useMemo(() => getPublishedSubjectMeta(subjectId), [subjectId]);
  const [fetchedSharedRecord, setFetchedSharedRecord] = useState<SharedSubjectRecord | null>(null);
  const [isFetchingShared, setIsFetchingShared] = useState(false);

  useEffect(() => {
    if (!dbSubject.data && !retrievedRecord && subjectId) {
      setIsFetchingShared(true);
      lookupSharedSubject(subjectId)
        .then((rec) => {
          if (rec) {
            setFetchedSharedRecord(rec);
            addRetrievedSubject(rec);
          }
        })
        .finally(() => {
          setIsFetchingShared(false);
        });
    }
  }, [dbSubject.data, retrievedRecord, subjectId]);

  const activeSubject: Subject | null = useMemo(() => {
    if (dbSubject.data) return dbSubject.data;
    const shared = retrievedRecord || fetchedSharedRecord || publishedRecord;
    if (shared) {
      return {
        id: shared.id,
        user_id: shared.ownerId,
        name: shared.name,
        description: shared.description,
        color: shared.color,
        created_at: shared.sharedAt,
      };
    }
    return null;
  }, [dbSubject.data, retrievedRecord, fetchedSharedRecord, publishedRecord]);

  // Determine if receiver
  const isReceiver = useMemo(() => {
    if (searchParams.shared === "1") return true;
    if (isSubjectRetrieved(subjectId)) return true;
    if (fetchedSharedRecord) return true;
    if (activeSubject && user?.id && activeSubject.user_id !== user.id) return true;
    return false;
  }, [searchParams.shared, subjectId, fetchedSharedRecord, activeSubject, user?.id]);

  // Evaluate dynamic access role and revoked status
  const currentRecord = retrievedRecord || fetchedSharedRecord || publishedRecord;
  const accessEvaluation = useMemo(() => {
    return evaluateUserSubjectAccess(currentRecord, {
      id: user?.id,
      email: user?.email || email,
      displayName: displayName || undefined,
    });
  }, [currentRecord, user?.id, user?.email, email, displayName]);

  // Collaborator count for owner's view
  const collaboratorsCount = useMemo(() => {
    if (!subjectId) return 0;
    const list = getSubjectCollaborators(subjectId);
    return list.filter((c) => c.status !== "revoked").length;
  }, [subjectId]);

  // Automatically record collaborator access if user is viewing a shared subject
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
    if (retrievedRecord?.ownerName) return retrievedRecord.ownerName;
    if (fetchedSharedRecord?.ownerName) return fetchedSharedRecord.ownerName;
    if (publishedRecord?.ownerName) return publishedRecord.ownerName;
    return displayName || "Scholar";
  }, [retrievedRecord, fetchedSharedRecord, publishedRecord, displayName]);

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
  const videoMaterials = items.filter(
    (m) =>
      m.kind === "video" ||
      m.kind === "playlist" ||
      Boolean(m.playlist_id) ||
      Boolean(m.youtube_id),
  );
  const documents = items.filter((m) => m.kind === "document");
  const nonVideoMaterials = items.filter(
    (m) => m.kind !== "video" && m.kind !== "playlist" && !m.playlist_id && !m.youtube_id,
  );
  const progress = subjectProgress(items);

  const category = inferSubjectCategory(activeSubject?.name || "", activeSubject?.description);
  const CategoryIcon = category.Icon;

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

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  // External file drop handler for quick upload (Owner only)
  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverDropzone(false);
    if (isReadOnly) {
      toast.error("External shared matrices are strictly read-only.");
      return;
    }

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    setIsUploadingDropped(true);
    toast.loading(
      `Uploading to your Drive... (${droppedFiles.length} file${droppedFiles.length > 1 ? "s" : ""})`,
      { id: "drop-upload" },
    );

    try {
      for (const file of droppedFiles) {
        const path = await uploadDocumentFile(file);
        await createMaterial.mutateAsync({
          kind: "document",
          title: file.name,
          url: path.startsWith("http") ? path : storedFileUrl(path),
          youtube_id: null,
          playlist_id: null,
        });
      }
      toast.success(
        `Uploaded to your Google Drive Vault and added to ${activeSubject?.name || "subject"}`,
        { id: "drop-upload" },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload dropped files", {
        id: "drop-upload",
      });
    } finally {
      setIsUploadingDropped(false);
    }
  };

  if ((dbSubject.isLoading || isFetchingShared) && !activeSubject) {
    return (
      <AppShell>
        <Skeleton className="h-32 w-full" />
      </AppShell>
    );
  }

  // Handle Revoked Access Case
  if (accessEvaluation.isRevoked && isReceiver) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto my-12 rounded-2xl border border-red-500/30 bg-red-500/5 p-8 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-600 border border-red-500/20 mb-4">
            <UserX className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-foreground">Access Revoked</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            The owner of this subject matrix (<strong>{ownerName}</strong>) has revoked your access
            permissions. You cannot view or study these materials.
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
      {/* Top Breadcrumb & Status Badges */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <Link
          to={isReceiver ? "/shared" : "/dashboard"}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground lossless-press"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isReceiver ? "Shared Library" : "Personal Vault"}</span>
        </Link>

        {/* Access Status & Role Badge */}
        <div className="flex items-center gap-2">
          {isReceiver ? (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-300 shadow-2xs">
              <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                Shared by <strong>{ownerName}</strong>
              </span>
              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-mono font-semibold uppercase">
                {accessEvaluation.role}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <Crown className="h-3 w-3 text-amber-500" />
                <span>Subject Owner</span>
              </span>
              {collaboratorsCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-primary/20 bg-primary/10 text-[11px] font-medium text-primary font-mono">
                  <Users className="h-3 w-3" />
                  <span>
                    {collaboratorsCount} {collaboratorsCount === 1 ? "user" : "users"}
                  </span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <section className="border-b pb-8">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className="h-3 w-3 rounded-full shrink-0"
            style={{ backgroundColor: activeSubject.color }}
            aria-hidden
          />
          <p className="eyebrow">{isReceiver ? "Peer Study Matrix" : "Course of study"}</p>

          {/* Category Tag */}
          <span
            className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-medium border ${category.badgeBg} ${category.badgeBorder} ${category.badgeText}`}
          >
            <CategoryIcon className="h-3 w-3" />
            <span>{category.name}</span>
          </span>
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

          <div className="flex items-center gap-2">
            {/* Share & Access Management Button */}
            <Button
              variant="outline"
              size="default"
              onClick={() => setShareDialogOpen(true)}
              className="shadow-2xs gap-1.5 border-border/80"
            >
              <Share2 className="h-4 w-4 text-amber-500" />
              <span>{isReceiver ? "Share Link" : "Share & Access"}</span>
              {!isReceiver && collaboratorsCount > 0 && (
                <span className="ml-1 h-4 px-1.5 rounded-full text-[10px] bg-primary/15 text-primary font-mono font-bold inline-flex items-center">
                  {collaboratorsCount}
                </span>
              )}
            </Button>

            {/* Owner-only controls: Edit Subject and Add Material */}
            {!isReadOnly && (
              <>
                <Button
                  variant="outline"
                  size="default"
                  onClick={() => setEditSubjectOpen(true)}
                  className="shadow-2xs"
                >
                  <Pencil className="mr-2 h-4 w-4" /> Edit
                </Button>
                <AddMaterialDialog
                  subjectId={subjectId}
                  trigger={
                    <Button size="default" className="shadow-scholar">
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

        <SubjectShareDialog
          open={shareDialogOpen}
          onOpenChange={setShareDialogOpen}
          subjectId={subjectId}
          subjectName={activeSubject.name}
        />

        <div className="mt-6 max-w-md space-y-2">
          <Progress value={progress.percent} className="h-2" />
          <p className="text-sm text-muted-foreground">
            {progress.done} of {progress.total} materials completed · {progress.percent}%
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
                <span>Uploading to your Drive… (saving directly to Atheneum Vault)</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Cloud className="h-4 w-4 text-primary" />
                  <span>Storage: Connected to Google Drive</span>
                </div>
                <span className="hidden sm:inline text-muted-foreground/40">·</span>
                <span>
                  <strong>Drag and drop files here</strong> (PDF, Word, Excel, PPTX, Text) to upload
                  directly to your personal Drive Vault
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <Tabs defaultValue="all" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="all">
              {videoMaterials.length > 0 ? "Course Materials" : "All Materials"} (
              {videoMaterials.length > 0 ? nonVideoMaterials.length : items.length})
            </TabsTrigger>
            <TabsTrigger value="documents">Documents ({documents.length})</TabsTrigger>
          </TabsList>

          {items.length > 1 && !isReadOnly && (
            <span className="text-[11px] text-muted-foreground">
              Tip: Drag cards by their handle (⋮⋮) to reorder
            </span>
          )}
        </div>

        <TabsContent value="all" className="mt-6">
          <MaterialGrid
            items={videoMaterials.length > 0 ? nonVideoMaterials : items}
            readOnly={isReadOnly}
            empty={
              isReadOnly
                ? "No course documents published in this shared curriculum."
                : "No study documents added yet. Use 'Add material' or drop files above."
            }
            onDragStart={handleDragStart}
            onDragOverItem={handleDragOverItem}
            onDragEnd={handleDragEnd}
          />
        </TabsContent>

        <TabsContent value="documents" className="mt-6">
          <MaterialGrid
            items={documents}
            readOnly={isReadOnly}
            empty="No documents attached to this subject."
            onDragStart={handleDragStart}
            onDragOverItem={handleDragOverItem}
            onDragEnd={handleDragEnd}
          />
        </TabsContent>
      </Tabs>
    </AppShell>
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
