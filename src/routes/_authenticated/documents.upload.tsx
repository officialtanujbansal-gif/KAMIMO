import { useRef, useState, useMemo } from "react";
import { createFileRoute, Link, useBlocker, useNavigate, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { UnsavedNavigationDialog } from "@/components/UnsavedNavigationDialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  formatBytes,
  useDocuments,
  uploadDocument,
  validateDocumentFile,
  registerPickedGoogleDriveFile,
  documentsKey,
  MAX_DOCUMENT_SIZE_BYTES,
} from "@/lib/documents";
import { useSubjects, useCreateMaterial } from "@/lib/atheneum";
import {
  useGoogleDrive,
  getActiveDriveToken,
  requestGoogleDriveToken,
  openGoogleDrivePicker,
} from "@/lib/google-drive";
import { docKind } from "@/lib/viewer";
import { BackButton } from "@/components/BackButton";
import { toast } from "sonner";
import {
  Loader2,
  Upload,
  Cloud,
  CheckCircle2,
  AlertCircle,
  FileText,
  FileSpreadsheet,
  X,
  BookOpen,
  FolderPlus,
  ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";

type UploadSearch = {
  subjectId?: string;
};

export const Route = createFileRoute("/_authenticated/documents/upload")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): UploadSearch => ({
    subjectId: typeof search.subjectId === "string" ? search.subjectId : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Import Documents — Kamimo" },
      {
        name: "description",
        content:
          "Upload study documents directly to your Google Drive Kamimo Vault, assign to subjects, and review what is stored.",
      },
      { property: "og:title", content: "Import Documents — Kamimo" },
      {
        property: "og:description",
        content: "Add files to your private document library and attach to courses of study.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: UploadDashboard,
});

type FileQueueItem = {
  id: string;
  file: File;
  status: "ready" | "uploading" | "success" | "error";
  error?: string;
  docPath?: string;
  docName?: string;
};

function UploadDashboard() {
  const navigate = useNavigate();
  const search = useSearch({ from: "/_authenticated/documents/upload" });
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const documents = useDocuments();
  const subjectsQuery = useSubjects();
  const createMaterial = useCreateMaterial();
  const drive = useGoogleDrive();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(search.subjectId || "none");

  const [queue, setQueue] = useState<FileQueueItem[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isPickingDrive, setIsPickingDrive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    percent: number;
  } | null>(null);

  const rows = documents.data ?? [];
  const totalBytes = rows.reduce((sum, r) => sum + r.size_bytes, 0);

  const addFilesToQueue = (files: File[]) => {
    if (files.length === 0) return;
    const newItems: FileQueueItem[] = files.map((file) => {
      const validation = validateDocumentFile(file);
      return {
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        status: validation.valid ? "ready" : "error",
        error: validation.error,
      };
    });
    setQueue((prev) => [...prev, ...newItems]);
  };

  const removeQueueItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const clearQueue = () => {
    setQueue([]);
    setUploadProgress(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const validFilesCount = queue.filter((i) => i.status === "ready").length;
  const errorFilesCount = queue.filter((i) => i.status === "error").length;
  const hasPendingQueue =
    isUploading ||
    queue.some((i) => i.status === "ready" || i.status === "uploading" || i.status === "error");

  const blocker = useBlocker({
    shouldBlockFn: () => hasPendingQueue,
    enableBeforeUnload: hasPendingQueue,
    withResolver: true,
  });

  async function handleImport() {
    const readyItems = queue.filter((i) => i.status === "ready");
    if (readyItems.length === 0) {
      if (queue.length > 0 && errorFilesCount > 0) {
        toast.error("Please resolve or remove the invalid files before uploading.");
      } else {
        toast.error("Select or drop at least one file first.");
      }
      return;
    }

    setIsUploading(true);
    setUploadProgress({ current: 0, total: readyItems.length, percent: 0 });

    const targetSubjectId = selectedSubjectId !== "none" ? selectedSubjectId : null;
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < readyItems.length; i++) {
      const item = readyItems[i]!;

      // Mark this item as uploading
      setQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", error: undefined } : q)),
      );

      try {
        const [doc] = await uploadDocument(item.file, {
          subjectId: targetSubjectId,
        });

        if (!doc) {
          throw new Error("Upload did not produce a valid document record");
        }

        // If attached to a subject, also add it as a study material
        if (targetSubjectId) {
          await createMaterial.mutateAsync({
            subject_id: targetSubjectId,
            kind: "document",
            title: doc.name,
            url: doc.id,
            youtube_id: null,
            playlist_id: null,
          });
        }

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: "success",
                  error: undefined,
                  docPath: doc.id,
                  docName: doc.name,
                }
              : q,
          ),
        );
        successCount++;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Upload failed";
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "error", error: errMsg } : q)),
        );
        failureCount++;
      }

      const completed = i + 1;
      setUploadProgress({
        current: completed,
        total: readyItems.length,
        percent: Math.round((completed / readyItems.length) * 100),
      });
    }

    setIsUploading(false);

    if (successCount > 0 && failureCount === 0) {
      const subjectName = subjects.find((s) => s.id === targetSubjectId)?.name;
      toast.success(
        `${successCount} ${successCount === 1 ? "document" : "documents"} uploaded${
          subjectName ? ` and attached to ${subjectName}` : " to your vault"
        }!`,
      );
    } else if (successCount > 0 && failureCount > 0) {
      toast.warning(
        `Uploaded ${successCount} files successfully. ${failureCount} failed — check errors below.`,
      );
    } else {
      toast.error(`Upload failed. See per-file error details.`);
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isUploading) return;
    const dropped = Array.from(e.dataTransfer.files);
    addFilesToQueue(dropped);
  };

  const handlePickFromDrive = async () => {
    setIsPickingDrive(true);
    try {
      let token = await getActiveDriveToken(user?.id);
      if (!token) {
        if (!drive.isConnected) {
          await drive.connect(user?.email || undefined);
          token = await getActiveDriveToken(user?.id);
        }
        if (!token) {
          token = await requestGoogleDriveToken("", user?.email || undefined);
        }
      }

      const picked = await openGoogleDrivePicker({ token, multiSelect: true });
      if (picked.length === 0) return;

      const targetSubjectId = selectedSubjectId !== "none" ? selectedSubjectId : null;
      let importedCount = 0;

      for (const file of picked) {
        const doc = await registerPickedGoogleDriveFile(file, targetSubjectId);
        if (targetSubjectId) {
          await createMaterial.mutateAsync({
            subject_id: targetSubjectId,
            kind: "document",
            title: doc.name,
            url: doc.id,
            youtube_id: null,
            playlist_id: null,
          });
        }
        importedCount++;
      }

      await queryClient.invalidateQueries({ queryKey: documentsKey });
      await queryClient.invalidateQueries({ queryKey: ["materials"] });

      const subjectName = subjects.find((s) => s.id === targetSubjectId)?.name;
      toast.success(
        `${importedCount} Google Drive ${importedCount === 1 ? "file" : "files"} linked${
          subjectName ? ` to ${subjectName}` : " to your library"
        }.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not import files from Google Drive");
    } finally {
      setIsPickingDrive(false);
    }
  };

  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);

  return (
    <AppShell>
      <BackButton label="Back to Documents Vault" to="/documents" />
      <section className="atheneum-bento-card mb-8 overflow-hidden">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[2.5px] w-full" />
        <div className="p-4 sm:p-7 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
              The archive desk
            </p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold tracking-tight">
              Import documents
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground text-sm">
              PC-first &amp; optional Drive vault. Save study documents (up to 50 MB each) directly
              into your Local PC Vault—mirrored to your linked PC folder or Google Drive when
              connected.
            </p>
          </div>
          {drive.isConnected ? (
            <div className="flex items-center gap-2 text-xs font-mono text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Drive Vault · {drive.account?.emailAddress || "Connected"}</span>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void drive.connect(user?.email || undefined)}
              disabled={drive.isLoading}
              className="text-xs gap-1.5 border-border bg-card hover:border-primary/50 text-foreground"
            >
              <Cloud className="h-3.5 w-3.5 text-primary" />
              <span>Connect Personal Google Drive</span>
            </Button>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main upload and file list pane */}
        <div className="lg:col-span-2 space-y-6">
          {/* Subject Attachment Selector */}
          <div className="atheneum-bento-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="subject-select"
                className="text-sm font-medium flex items-center gap-2"
              >
                <FolderPlus className="h-4 w-4 text-primary" />
                <span>Attach to Study Subject (Optional)</span>
              </Label>
              {selectedSubject && (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: selectedSubject.color }}
                  aria-hidden
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              When a subject is selected, your uploaded documents will automatically appear as study
              materials on that subject&apos;s curriculum board.
            </p>
            <Select
              value={selectedSubjectId}
              onValueChange={setSelectedSubjectId}
              disabled={isUploading}
            >
              <SelectTrigger id="subject-select" className="w-full">
                <SelectValue placeholder="Choose a subject to attach to…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None — Archive only (no subject attached)</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span>{s.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Drag & Drop Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isUploading) setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={cn(
              "atheneum-bento-card border-2 border-dashed p-8 text-center transition-all relative",
              isDragOver
                ? "border-primary bg-primary/10 scale-[1.01]"
                : "border-border hover:border-primary/60",
              isUploading && "opacity-80 pointer-events-none",
            )}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
              <Upload className="h-6 w-6" />
            </div>
            <h2 className="font-serif text-2xl font-medium text-foreground">
              Drag and drop study files here
            </h2>
            <p className="mt-1 text-xs text-muted-foreground max-w-md mx-auto">
              Supported formats: PDF, Word (docx, doc), PowerPoint (pptx, ppt), Excel (xlsx, xls,
              csv), Text &amp; Markdown (txt, md). Limit:{" "}
              <strong>{Math.round(MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024))} MB per file</strong>.
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={isUploading || isPickingDrive}
                title={
                  isUploading
                    ? "Wait for the current upload to finish"
                    : isPickingDrive
                      ? "Google Drive picker is open"
                      : undefined
                }
              >
                Choose files to upload
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handlePickFromDrive()}
                disabled={isUploading || isPickingDrive || drive.isLoading}
                title={
                  isUploading
                    ? "Wait for the current upload to finish"
                    : isPickingDrive
                      ? "Importing selected Drive files…"
                      : drive.isLoading
                        ? "Connecting to Google Drive…"
                        : undefined
                }
                className="gap-1.5"
              >
                {isPickingDrive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 text-primary" />
                )}
                <span>Pick from Google Drive</span>
              </Button>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.tsv,.txt,.md,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv,text/markdown"
                className="hidden"
                onChange={(e) => {
                  const selected = Array.from(e.target.files ?? []);
                  addFilesToQueue(selected);
                  if (inputRef.current) inputRef.current.value = "";
                }}
              />
            </div>
          </div>

          {/* Progress Bar during active upload */}
          {isUploading && uploadProgress && (
            <div className="rounded-xl border bg-card p-5 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Uploading {uploadProgress.current} of {uploadProgress.total} documents…
                </span>
                <span className="font-mono text-xs font-semibold text-primary">
                  {uploadProgress.percent}%
                </span>
              </div>
              <Progress value={uploadProgress.percent} className="h-2" />
            </div>
          )}

          {/* Selected File Queue & Per-File Error Reporting */}
          {queue.length > 0 && (
            <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
              <div className="flex items-center justify-between border-b px-4 py-3 bg-muted/30">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-serif text-base font-medium">
                    Selected files ({queue.length})
                  </span>
                  {validFilesCount > 0 && (
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                      · {validFilesCount} ready
                    </span>
                  )}
                  {errorFilesCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-destructive tabular-nums">
                      · <AlertCircle className="h-3 w-3" /> {errorFilesCount} invalid
                    </span>
                  )}
                </div>
                {!isUploading && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearQueue}
                    className="h-7 text-xs text-muted-foreground"
                  >
                    Clear list
                  </Button>
                )}
              </div>

              <ul className="divide-y max-h-96 overflow-y-auto">
                {queue.map((item) => {
                  const kind = docKind(item.file.name);
                  const Icon = kind === "xlsx" || kind === "csv" ? FileSpreadsheet : FileText;

                  return (
                    <li
                      key={item.id}
                      className={cn(
                        "flex items-start justify-between gap-3 p-3.5 text-sm transition-colors",
                        item.status === "error" && "bg-destructive/5",
                        item.status === "success" && "bg-emerald-500/5",
                      )}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <Icon
                          className={cn(
                            "h-5 w-5 mt-0.5 shrink-0",
                            item.status === "error"
                              ? "text-destructive"
                              : item.status === "success"
                                ? "text-emerald-600"
                                : "text-primary",
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate text-foreground text-xs sm:text-sm">
                            {item.file.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                            <span>{formatBytes(item.file.size)}</span>
                            <span>·</span>
                            <span className="uppercase">{kind}</span>
                            {item.status === "error" && item.error && (
                              <span className="text-destructive font-medium flex items-center gap-1">
                                <AlertCircle className="h-3 w-3" />
                                {item.error}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === "uploading" && (
                          <span className="flex items-center gap-1 text-xs text-primary font-medium">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Uploading
                          </span>
                        )}
                        {item.status === "success" && (
                          <div className="flex items-center gap-1.5">
                            {item.docPath && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px] gap-1"
                                onClick={() =>
                                  void navigate({
                                    to: "/viewer",
                                    search: {
                                      path: item.docPath,
                                      name: item.docName || item.file.name,
                                      subjectId:
                                        selectedSubjectId !== "none"
                                          ? selectedSubjectId
                                          : undefined,
                                    },
                                  })
                                }
                              >
                                <BookOpen className="h-3 w-3" />
                                Open in Kamimo PDF
                              </Button>
                            )}
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Saved
                            </span>
                          </div>
                        )}
                        {item.status === "error" && (
                          <span className="font-mono text-[11px] text-destructive">Failed</span>
                        )}
                        {!isUploading && item.status !== "uploading" && (
                          <ActionTooltip label={`Remove ${item.file.name}`}>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => removeQueueItem(item.id)}
                              aria-label={`Remove ${item.file.name}`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </ActionTooltip>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="border-t p-4 bg-card flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs text-muted-foreground block">
                    Ready to upload: {validFilesCount} of {queue.length} files
                  </span>
                  {validFilesCount === 0 && errorFilesCount > 0 && (
                    <span className="text-[11px] font-medium text-destructive block" role="alert">
                      Remove or replace invalid files before uploading.
                    </span>
                  )}
                </div>
                <Button
                  onClick={() => void handleImport()}
                  disabled={isUploading || validFilesCount === 0}
                  title={
                    isUploading
                      ? "Upload in progress…"
                      : validFilesCount === 0
                        ? "Add at least one valid file to upload"
                        : undefined
                  }
                  className="gap-2"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Uploading to vault…</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      <span>
                        Upload {validFilesCount > 0 ? validFilesCount : ""} document
                        {validFilesCount === 1 ? "" : "s"}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar: Library overview & quick links */}
        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <h2 className="font-serif text-2xl font-medium text-foreground">Library Overview</h2>
            {documents.isLoading ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading the catalogue…
              </p>
            ) : (
              <div className="space-y-4 text-sm text-muted-foreground">
                <div className="p-4 rounded-lg bg-muted/40 border space-y-1">
                  <p className="eyebrow text-[10px]">Current Archive</p>
                  <p className="font-serif text-3xl font-semibold text-foreground">{rows.length}</p>
                  <p className="text-xs">{formatBytes(totalBytes)} stored across all subjects</p>
                </div>

                <div className="space-y-2 text-xs">
                  <p className="font-medium text-foreground">PC-First &amp; Optional Drive Vault</p>
                  <p className="leading-relaxed">
                    Documents are saved locally in your PC Vault immediately and indexed for instant
                    opening inside the Kamimo PDF Studio alongside marginalia and study guides.
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Button asChild variant="outline" size="sm" className="w-full justify-between">
                    <Link to="/documents">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5" />
                        Browse all library documents
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                    </Link>
                  </Button>
                  {selectedSubjectId !== "none" && selectedSubject && (
                    <Button asChild variant="ghost" size="sm" className="w-full justify-between">
                      <Link to="/subjects/$subjectId" params={{ subjectId: selectedSubjectId }}>
                        <span className="flex items-center gap-1.5 truncate">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: selectedSubject.color }}
                          />
                          View {selectedSubject.name}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <UnsavedNavigationDialog
        open={blocker.status === "blocked"}
        title={isUploading ? "Upload in progress" : "Leave with un-uploaded files?"}
        description={
          isUploading
            ? "Files are currently uploading to your vault. Leaving now may interrupt the transfer."
            : `You still have ${queue.length} queued file${queue.length === 1 ? "" : "s"} not yet uploaded to your vault.`
        }
        stayLabel="Stay here"
        leaveLabel="Leave anyway"
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </AppShell>
  );
}
