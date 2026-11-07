import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { formatBytes, useDocuments, useUploadDocuments } from "@/lib/documents";
import { useGoogleDrive, ATHENEUM_VAULT_FOLDER } from "@/lib/google-drive";
import { BackButton } from "@/components/BackButton";
import { toast } from "sonner";
import { Loader2, Upload, Cloud, HardDrive, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/documents/upload")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Import Documents — Atheneum" },
      {
        name: "description",
        content:
          "Upload study documents directly to your Google Drive Atheneum Vault and review what is stored.",
      },
      { property: "og:title", content: "Import Documents — Atheneum" },
      {
        property: "og:description",
        content:
          "Add files to your private document library, then browse them in the reading room.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: UploadDashboard,
});

function UploadDashboard() {
  const navigate = useNavigate();
  const documents = useDocuments();
  const upload = useUploadDocuments();
  const drive = useGoogleDrive();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);

  const rows = documents.data ?? [];
  const totalBytes = rows.reduce((sum, r) => sum + r.size_bytes, 0);

  async function handleImport() {
    if (files.length === 0) {
      toast.error("Choose at least one file first.");
      return;
    }
    try {
      toast.loading(
        `Uploading to your Drive... (${files.length} document${files.length > 1 ? "s" : ""})`,
        {
          id: "upload-import",
        },
      );
      const count = await upload.mutateAsync(files);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      toast.success(`${count} file${count === 1 ? "" : "s"} uploaded to your Google Drive Vault`, {
        id: "upload-import",
      });
      await navigate({ to: "/documents" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed", {
        id: "upload-import",
      });
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length > 0) {
      setFiles((prev) => [...prev, ...dropped]);
    }
  };

  return (
    <AppShell>
      <BackButton label="Back to previous" fallback="/documents" />
      <section className="mb-8 border-b pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">The archive desk</p>
            <h1 className="mt-2 font-serif text-4xl">Import documents</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Direct-to-Cloud document storage. Files upload directly into your personal Google
              Drive <strong>{ATHENEUM_VAULT_FOLDER}</strong>.
            </p>
          </div>
          {drive.isConnected ? (
            <div className="flex items-center gap-2">
              <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1.5 px-3 py-1.5 text-xs">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Personal Drive: {drive.account?.emailAddress || "Connected"}</span>
              </Badge>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void drive.connect()}
              disabled={drive.isLoading}
              className="text-xs gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Connect Personal Google Drive</span>
            </Button>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            "rounded-lg border bg-card p-6 transition-all",
            isDragOver && "border-primary bg-primary/5 shadow-md",
          )}
        >
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl">Choose or drop files</h2>
            <span className="text-xs text-muted-foreground font-mono">Direct-to-Cloud</span>
          </div>

          <Input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.tsv,.txt,.md,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv,text/markdown"
            className="mt-4"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            disabled={upload.isPending}
          />
          {files.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
              {files.map((f) => (
                <li key={f.name} className="truncate">
                  {f.name} · {formatBytes(f.size)}
                </li>
              ))}
            </ul>
          )}
          <Button
            className="mt-6 gap-2"
            onClick={() => void handleImport()}
            disabled={upload.isPending}
          >
            {upload.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Uploading to your Drive…</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>Upload to Atheneum Vault</span>
              </>
            )}
          </Button>
        </div>

        <div className="rounded-lg border bg-card p-6">
          <h2 className="font-serif text-2xl">Library status</h2>
          {documents.isLoading ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Reading the catalogue…
            </p>
          ) : documents.isError ? (
            <p className="mt-4 text-sm text-destructive">
              Could not read the library. {(documents.error as Error).message}
            </p>
          ) : (
            <div className="mt-4 space-y-3 text-sm text-muted-foreground">
              <p>
                <span className="font-serif text-3xl text-foreground">{rows.length}</span> documents
                stored
              </p>
              <p>{formatBytes(totalBytes)} in total</p>
              <Progress value={rows.length === 0 ? 0 : 100} />
              <Button asChild variant="outline" size="sm">
                <Link to="/documents">Open the collection</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
