import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatBytes,
  resolveDocumentResource,
  useDeleteDocument,
  useDocuments,
  type DocumentRow,
  type DocumentSortMode,
} from "@/lib/documents";
import { saveBlobDirectlyToPc } from "@/lib/pcStorage";
import { docKind, googleViewerTabUrl } from "@/lib/viewer";
import { BackButton } from "@/components/BackButton";
import { useQueryClient } from "@tanstack/react-query";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import {
  retrieveUserDataFromGoogleDrive,
  scanSameUserDriveVault,
  type DriveVaultScanResult,
} from "@/lib/driveSync";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Cloud,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  Share2,
} from "lucide-react";
import { ShareDialog } from "@/components/ShareDialog";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/_authenticated/documents/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Academic Library — Kamimo" },
      {
        name: "description",
        content: "Browse the documents stored in your Local PC Vault and Kamimo PDF library.",
      },
      { property: "og:title", content: "Academic Library — Kamimo" },
      {
        property: "og:description",
        content: "Browse your PC-saved study documents sorted by date, title, size, or format.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DocumentCollection,
});

function DocumentCollection() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [sortMode, setSortMode] = useState<DocumentSortMode>("recent");
  const documents = useDocuments(null, sortMode);
  const remove = useDeleteDocument();
  const [sharingDoc, setSharingDoc] = useState<DocumentRow | null>(null);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [driveScan, setDriveScan] = useState<DriveVaultScanResult | null>(null);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>("");
  const [isScanningDrive, setIsScanningDrive] = useState(false);
  const [isRetrievingDrive, setIsRetrievingDrive] = useState(false);
  const [confirmRetrieveOpen, setConfirmRetrieveOpen] = useState(false);
  const rows = documents.data ?? [];
  const totalBytes = rows.reduce((sum, r) => sum + (r.size_bytes || 0), 0);

  async function handleOpenDriveModal() {
    setDriveModalOpen(true);
    if (!driveScan) {
      await handleScanDrive();
    }
  }

  async function handleScanDrive(promptSelect = false) {
    setIsScanningDrive(true);
    try {
      const scan = await scanSameUserDriveVault({
        expectedUserEmail: user?.email || null,
        promptAccountSelect: promptSelect,
      });
      setDriveScan(scan);
      setSelectedSnapshotId(scan.snapshots[0]?.id || "");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not scan your Google Drive files.");
    } finally {
      setIsScanningDrive(false);
    }
  }

  async function handleConfirmDriveRetrieve() {
    if (!user?.id) return;
    setConfirmRetrieveOpen(false);
    setIsRetrievingDrive(true);
    try {
      const res = await retrieveUserDataFromGoogleDrive({
        userId: user.id,
        expectedUserEmail: user.email || null,
        snapshotFileId: selectedSnapshotId || null,
        importFolderFiles: true,
      });
      await queryClient.invalidateQueries();
      setDriveModalOpen(false);
      toast.success(
        `Retrieved from ${res.account.emailAddress || "Google Drive"}: ${res.driveFilesImported} Drive file(s) & ${res.subjectsCount} subject(s).`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to retrieve Drive files.");
    } finally {
      setIsRetrievingDrive(false);
    }
  }

  async function saveCopyToPc(doc: DocumentRow) {
    try {
      const res = await resolveDocumentResource(doc.storage_path, doc.name);
      if (res.blob) {
        await saveBlobDirectlyToPc(res.blob, res.filename || doc.name);
        toast.success(`Saved “${doc.name}” to your PC.`);
      } else if (res.isBlob && res.viewUrl) {
        const fetched = await fetch(res.viewUrl);
        const blob = await fetched.blob();
        await saveBlobDirectlyToPc(blob, res.filename || doc.name);
        toast.success(`Saved “${doc.name}” to your PC.`);
      } else if (res.downloadUrl) {
        window.open(res.downloadUrl, "_blank", "noopener");
      } else {
        window.open(googleViewerTabUrl(doc.storage_path, doc.name), "_blank", "noopener");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg === "Save cancelled.") return;
      window.open(googleViewerTabUrl(doc.storage_path, doc.name), "_blank", "noopener");
      toast.info("Opening document link");
    }
  }

  return (
    <AppShell>
      <BackButton label="Back to Library Vault" to="/dashboard" />
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <Link
          to="/documents/upload"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Import files
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleOpenDriveModal()}
            className="gap-1.5 rounded-full px-4"
          >
            <Cloud className="h-3.5 w-3.5 text-primary" /> Retrieve from Drive
          </Button>
          <Button asChild size="sm" className="atheneum-vault-btn gap-1.5 rounded-full px-4">
            <Link to="/documents/upload">
              <Upload className="h-3.5 w-3.5" /> Import files
            </Link>
          </Button>
        </div>
      </div>

      <section className="atheneum-bento-card mb-8 overflow-hidden">
        <div aria-hidden="true" className="atheneum-prismatic-rule h-[2.5px] w-full" />
        <div className="p-6 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">
              Local PC Vault
            </p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-bold tracking-tight">
              Your Library Documents
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground text-sm">
              Documents stored directly on your PC in high-capacity storage. Open any file in the
              Kamimo PDF Studio with persistent marginalia and reading position memory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              {rows.length} {rows.length === 1 ? "document" : "documents"} ·{" "}
              {formatBytes(totalBytes)}
            </span>

            <Select value={sortMode} onValueChange={(v) => setSortMode(v as DocumentSortMode)}>
              <SelectTrigger className="h-8 w-[155px] text-xs bg-card border-border">
                <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                <SelectValue placeholder="Sort documents" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Newest First</SelectItem>
                <SelectItem value="name">Name (A–Z)</SelectItem>
                <SelectItem value="size">Largest Size</SelectItem>
                <SelectItem value="type">File Type</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {documents.isLoading ? (
        <LoadingScreen
          fullscreen={false}
          message="Reading your document library…"
          subtext="Gathering your PDFs, papers, and saved reading notes"
        />
      ) : documents.isError ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-8 text-center">
          <h2 className="font-serif text-2xl">Something went wrong</h2>
          <p className="mt-2 text-sm text-muted-foreground">{(documents.error as Error).message}</p>
          <Button className="mt-6" onClick={() => void documents.refetch()}>
            Try again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
          <h2 className="font-serif text-2xl">Nothing saved on your PC vault yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-muted-foreground text-sm">
            Import a PDF, Word, PowerPoint, Excel, or text document—or open any PDF directly in the
            Kamimo PDF Studio.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button asChild>
              <Link to="/documents/upload">Import your first document</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/viewer">Open PDF from PC</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((doc) => {
            const kind = docKind(doc.name);
            const Icon = kind === "xlsx" || kind === "csv" ? FileSpreadsheet : FileText;

            return (
              <article
                key={doc.id}
                className="atheneum-bento-card flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Icon className="h-5 w-5 text-primary shrink-0" aria-hidden />
                    <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {kind}
                    </span>
                  </div>
                  <h2 className="mt-3 break-words font-serif text-xl leading-snug font-medium">
                    {doc.name}
                  </h2>
                  <dl className="mt-3 space-y-1 text-xs text-muted-foreground border-t border-border/70 pt-3">
                    <div className="flex justify-between gap-2">
                      <dt>Format</dt>
                      <dd className="truncate font-mono text-[11px]">
                        {doc.file_type || kind.toUpperCase()}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Size</dt>
                      <dd className="font-mono tabular-nums">{formatBytes(doc.size_bytes)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Saved</dt>
                      <dd className="font-mono tabular-nums">
                        {new Date(doc.created_at).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <div className="flex items-center gap-1.5">
                    <Button asChild size="sm" className="gap-1.5">
                      <Link
                        to="/viewer"
                        search={{ path: doc.storage_path, url: undefined, name: doc.name }}
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Read
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void saveCopyToPc(doc)}
                      title="Save copy to PC"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSharingDoc(doc)}
                      title="Share document"
                    >
                      <Share2 className="h-3.5 w-3.5 text-primary" />
                    </Button>
                    <Button asChild size="sm" variant="ghost" title="Open in new tab">
                      <a
                        href={
                          doc.storage_path.startsWith("http://") ||
                          doc.storage_path.startsWith("https://")
                            ? doc.storage_path
                            : googleViewerTabUrl(doc.storage_path, doc.name)
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${doc.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete “{doc.name}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Are you sure you want to remove this document from your Local PC Vault?
                          This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={async () => {
                            try {
                              await remove.mutateAsync(doc);
                              toast.success("Document removed from PC vault");
                            } catch (error) {
                              toast.error(error instanceof Error ? error.message : "Delete failed");
                            }
                          }}
                        >
                          Delete document
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {sharingDoc && (
        <ShareDialog
          open={Boolean(sharingDoc)}
          onOpenChange={(open) => !open && setSharingDoc(null)}
          resourceType="document"
          resourceId={sharingDoc.storage_path || sharingDoc.id}
          aliasIds={[sharingDoc.id, sharingDoc.storage_path]}
          resourceTitle={sharingDoc.name}
        />
      )}

      <Dialog open={driveModalOpen} onOpenChange={setDriveModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif flex items-center gap-2">
              <Cloud className="h-5 w-5 text-primary" /> Retrieve Same-User Drive Files
            </DialogTitle>
            <DialogDescription>
              Restore your study library and import PDFs stored in the Google Drive{" "}
              <strong>Atheneum</strong> folder belonging to{" "}
              <span className="font-mono text-foreground">{user?.email || "your account"}</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {driveScan
                  ? `Verified: ${driveScan.account.emailAddress || "Google Drive"}`
                  : "Scan your Google Drive to list saved snapshots and study files."}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleScanDrive(true)}
                disabled={isScanningDrive || isRetrievingDrive}
                className="h-8 gap-1.5 text-xs shrink-0"
              >
                {isScanningDrive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>{driveScan ? "Switch / Rescan" : "Scan Drive"}</span>
              </Button>
            </div>

            {isScanningDrive && !driveScan ? (
              <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Scanning your Google Drive vault…</span>
              </div>
            ) : driveScan ? (
              <div className="space-y-3 rounded-lg border border-border/80 bg-muted/30 p-3">
                {driveScan.snapshots.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">Vault Backup Snapshot</p>
                    <Select value={selectedSnapshotId} onValueChange={setSelectedSnapshotId}>
                      <SelectTrigger className="h-8 text-xs bg-card">
                        <SelectValue placeholder="Choose backup snapshot" />
                      </SelectTrigger>
                      <SelectContent>
                        {driveScan.snapshots.map((snap) => (
                          <SelectItem key={snap.id} value={snap.id}>
                            {snap.name}
                            {snap.modifiedTime
                              ? ` · ${new Date(snap.modifiedTime).toLocaleDateString()}`
                              : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-1">
                  <p className="font-medium text-foreground">
                    Drive Study Files ({driveScan.studyFiles.length})
                  </p>
                  {driveScan.studyFiles.length === 0 ? (
                    <p className="text-muted-foreground">
                      No PDFs or documents found inside your Google Drive Atheneum folder yet.
                    </p>
                  ) : (
                    <ul className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {driveScan.studyFiles.map((f) => (
                        <li
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded border border-border/60 bg-card/70 px-2.5 py-1.5"
                        >
                          <span className="truncate font-medium text-foreground">{f.name}</span>
                          {f.size && (
                            <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                              {formatBytes(Number(f.size))}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDriveModalOpen(false)}
              disabled={isRetrievingDrive}
            >
              Close
            </Button>
            <Button
              type="button"
              disabled={
                isScanningDrive ||
                isRetrievingDrive ||
                !driveScan ||
                (driveScan.snapshots.length === 0 && driveScan.studyFiles.length === 0)
              }
              onClick={() => setConfirmRetrieveOpen(true)}
              className="gap-1.5"
            >
              {isRetrievingDrive ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>Retrieve &amp; Import</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRetrieveOpen} onOpenChange={setConfirmRetrieveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Google Drive Retrieval</AlertDialogTitle>
            <AlertDialogDescription>
              Restore your Kamimo data and import {driveScan?.studyFiles.length ?? 0} Drive file(s)
              from {driveScan?.account.emailAddress || user?.email || "your Google Drive"} onto this
              device?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmDriveRetrieve()}>
              Retrieve to Device
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
