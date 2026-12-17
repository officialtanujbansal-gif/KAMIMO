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
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Loader2,
  Trash2,
  Upload,
  Share2,
} from "lucide-react";
import { ShareDialog } from "@/components/ShareDialog";

export const Route = createFileRoute("/_authenticated/documents/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Academic Library — Atheneum" },
      {
        name: "description",
        content: "Browse the documents stored in your Local PC Vault and Atelier PDF library.",
      },
      { property: "og:title", content: "Academic Library — Atheneum" },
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
  const [sortMode, setSortMode] = useState<DocumentSortMode>("recent");
  const documents = useDocuments(null, sortMode);
  const remove = useDeleteDocument();
  const [sharingDoc, setSharingDoc] = useState<DocumentRow | null>(null);
  const rows = documents.data ?? [];
  const totalBytes = rows.reduce((sum, r) => sum + (r.size_bytes || 0), 0);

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
      <BackButton label="Back to previous" fallback="/dashboard" />
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <Link
          to="/documents/upload"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to import
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to="/viewer">
              <FolderOpen className="h-3.5 w-3.5" /> Open Atelier PDF
            </Link>
          </Button>
          <Button asChild size="sm" className="gap-1.5">
            <Link to="/documents/upload">
              <Upload className="h-3.5 w-3.5" /> Import files
            </Link>
          </Button>
        </div>
      </div>

      <section className="mb-8 border-b border-border pb-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Local PC Vault</p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
              Your Library Documents
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground text-sm">
              Documents stored directly on your PC in high-capacity storage. Open any file in the
              Atelier PDF Studio with persistent marginalia and reading position memory.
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
        <div className="flex items-center justify-center gap-3 py-24 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Reading your PC vault…</span>
        </div>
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
            Atelier PDF Studio.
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
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/60"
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
          resourceId={sharingDoc.id}
          resourceTitle={sharingDoc.name}
        />
      )}
    </AppShell>
  );
}
