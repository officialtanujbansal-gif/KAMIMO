import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  formatBytes,
  resolveDocumentResource,
  useDeleteDocument,
  useDocuments,
  type DocumentRow,
} from "@/lib/documents";
import { docKind, googleViewerTabUrl } from "@/lib/viewer";
import { BackButton } from "@/components/BackButton";

import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/documents/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Academic Library — Atheneum" },
      {
        name: "description",
        content: "Browse the documents you have imported into your private Atheneum library.",
      },
      { property: "og:title", content: "Academic Library — Atheneum" },
      {
        property: "og:description",
        content: "A visual grid of your imported study documents with type, size and date.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DocumentCollection,
});

function DocumentCollection() {
  const documents = useDocuments();
  const remove = useDeleteDocument();
  const rows = documents.data ?? [];
  const totalBytes = rows.reduce((sum, r) => sum + (r.size_bytes || 0), 0);

  async function openExternal(doc: DocumentRow) {
    try {
      const res = await resolveDocumentResource(doc.storage_path);
      if (res.isBlob && res.viewUrl) {
        const a = document.createElement("a");
        a.href = res.viewUrl;
        a.download = res.filename || doc.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success("Download started");
      } else if (res.downloadUrl) {
        window.open(res.downloadUrl, "_blank", "noopener");
      } else {
        window.open(googleViewerTabUrl(doc.storage_path, doc.name), "_blank", "noopener");
      }
    } catch {
      window.open(googleViewerTabUrl(doc.storage_path, doc.name), "_blank", "noopener");
      toast.info("Opening document tab");
    }
  }

  return (
    <AppShell>
      <BackButton label="Back to previous" fallback="/dashboard" />
      <div className="flex items-center justify-between gap-4 mb-4">
        <Link
          to="/documents/upload"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to upload
        </Link>
        <Button asChild size="sm">
          <Link to="/documents/upload">
            <Upload className="mr-1.5 h-3.5 w-3.5" /> Upload more
          </Link>
        </Button>
      </div>

      <section className="mb-8 border-b pb-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="eyebrow">The Collection</p>
            <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-semibold">
              Your Library Documents
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground text-sm">
              Everything you have imported into Atheneum. Read all formats directly in the built-in
              reader with on-screen AI Tutor assistance.
            </p>
          </div>
          <Badge variant="outline" className="self-start sm:self-auto text-xs px-2.5 py-1">
            {rows.length} {rows.length === 1 ? "document" : "documents"} ({formatBytes(totalBytes)})
          </Badge>
        </div>
      </section>

      {documents.isLoading ? (
        <div className="flex items-center justify-center gap-3 py-24 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Fetching your documents…</span>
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
        <div className="rounded-xl border border-dashed bg-card/40 p-12 text-center">
          <h2 className="font-serif text-2xl">Nothing imported yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-muted-foreground">
            Upload your first document (PDF, Word, PowerPoint, Excel, or Text) to see it appear
            here.
          </p>
          <Button asChild className="mt-6">
            <Link to="/documents/upload">Upload your first document</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((doc) => {
            const kind = docKind(doc.name);
            const Icon = kind === "xlsx" || kind === "csv" ? FileSpreadsheet : FileText;

            return (
              <article
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border bg-card p-5 shadow-scholar transition-all hover:border-primary/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <Icon className="h-6 w-6 text-primary shrink-0" aria-hidden />
                    <Badge variant="secondary" className="uppercase text-[10px] tracking-wider">
                      {kind}
                    </Badge>
                  </div>
                  <h2 className="mt-3 break-words font-serif text-xl leading-snug font-medium">
                    {doc.name}
                  </h2>
                  <dl className="mt-3 space-y-1 text-xs text-muted-foreground border-t pt-3">
                    <div className="flex justify-between gap-2">
                      <dt>Format</dt>
                      <dd className="truncate">{doc.file_type || kind.toUpperCase()}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Size</dt>
                      <dd>{formatBytes(doc.size_bytes)}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt>Uploaded</dt>
                      <dd>{new Date(doc.created_at).toLocaleDateString()}</dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t pt-3">
                  <div className="flex items-center gap-2">
                    <Button asChild size="sm" className="gap-1.5 shadow-sm">
                      <Link
                        to="/viewer"
                        search={{ path: doc.storage_path, url: undefined, name: doc.name }}
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Read
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline" title="Open in new tab">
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
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void openExternal(doc)}
                      title="Download document"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Delete ${doc.name}`}
                    onClick={async () => {
                      try {
                        await remove.mutateAsync(doc);
                        toast.success("Document removed");
                      } catch (error) {
                        toast.error(error instanceof Error ? error.message : "Delete failed");
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
