import { useState, useRef } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  cleanStoragePath,
  resolveDocumentResource,
  type ResolvedDocumentResource,
} from "@/lib/documents";
import { saveLocalFile } from "@/lib/file-store";
import {
  docKind,
  embeddablePreviewUrl,
  googleViewerTabUrl,
  isGoogleDriveUrl,
  storagePathFromUrl,
} from "@/lib/viewer";
import {
  DocumentBody,
  FullscreenShell,
  SecureDocumentViewer,
  ViewerSpinner,
} from "@/components/DocumentViewer";
import { BackButton } from "@/components/BackButton";
import { ExternalLink } from "@/components/ExternalLink";
import {
  Download,
  FileText,
  ArrowLeft,
  RefreshCw,
  Globe,
  Upload,
  ExternalLink as ExternalLinkIcon,
  FileUp,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { InlineEdit } from "@/components/InlineEdit";
import { toast } from "sonner";

type ViewerSearch = {
  path?: string;
  url?: string;
  name?: string;
  subjectId?: string;
};

export const Route = createFileRoute("/_authenticated/viewer")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): ViewerSearch => ({
    path: typeof search["path"] === "string" ? search["path"] : undefined,
    url: typeof search["url"] === "string" ? search["url"] : undefined,
    name: typeof search["name"] === "string" ? search["name"] : "Document",
    subjectId: typeof search["subjectId"] === "string" ? search["subjectId"] : undefined,
  }),

  head: () => ({
    meta: [
      { title: "Document Viewer — Atheneum" },
      {
        name: "description",
        content:
          "Read PDFs, Word, PowerPoint, Excel and text files from your study library without leaving Atheneum.",
      },
      { property: "og:title", content: "Document Viewer — Atheneum" },
      {
        property: "og:description",
        content: "An in-app reader with zoom, page thumbnails and full-screen reading.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ViewerPage,
});

function ViewerPage() {
  const { path, url, name: initialName, subjectId } = Route.useSearch();
  const [docName, setDocName] = useState(initialName || "Document");
  const [resolvedViewUrl, setResolvedViewUrl] = useState<string | null>(null);
  const navigate = useNavigate();

  // Keep HTTP/HTTPS/Blob URLs safe from being discarded by path extraction
  const isDirectWebUrl =
    url &&
    (url.startsWith("http://") ||
      url.startsWith("https://") ||
      url.startsWith("blob:") ||
      url.startsWith("data:"));

  const extractedStoragePath = !isDirectWebUrl ? storagePathFromUrl(url) : null;
  const effectivePath = path || extractedStoragePath || undefined;
  const fallbackUrl =
    url || (effectivePath && effectivePath.startsWith("http") ? effectivePath : undefined);

  const handleBack = () => {
    if (subjectId) {
      void navigate({ to: "/subjects/$subjectId", params: { subjectId } });
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      void navigate({ to: "/documents" });
    }
  };

  const currentTabUrl =
    resolvedViewUrl ||
    (fallbackUrl && (fallbackUrl.startsWith("http://") || fallbackUrl.startsWith("https://"))
      ? fallbackUrl
      : googleViewerTabUrl(effectivePath || fallbackUrl || docName, docName));

  return (
    <AppShell>
      <div className="flex items-center justify-between gap-4 mb-4">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground hover:text-foreground"
          onClick={handleBack}
        >
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
          {subjectId ? "Back to Subject" : "Back"}
        </Button>
      </div>

      <section className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-6">
        <div className="min-w-0 flex-1">
          <p className="eyebrow flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-primary" />
            <span>The reading room</span>
          </p>
          <div className="mt-2 flex items-center gap-3">
            <InlineEdit
              value={docName}
              label="Document title"
              className="font-serif text-3xl sm:text-4xl text-foreground font-normal hover:bg-muted/40 px-2 py-1 -ml-2 rounded-lg"
              inputClassName="font-serif text-2xl sm:text-3xl max-w-xl"
              onSave={(next) => {
                setDocName(next);
                toast.success("Document title updated");
              }}
            />
            <Badge variant="secondary" className="uppercase text-[11px] tracking-wider px-2 py-0.5">
              {docKind(effectivePath || fallbackUrl || docName)}
            </Badge>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
            <a href={currentTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon className="h-3.5 w-3.5" /> Open in New Tab
            </a>
          </Button>
        </div>
      </section>

      {effectivePath ? (
        <StoredFileViewer
          path={effectivePath}
          fallbackUrl={fallbackUrl}
          name={docName}
          onResolvedUrl={setResolvedViewUrl}
        />
      ) : fallbackUrl ? (
        <LinkViewer url={fallbackUrl} name={docName} />
      ) : (
        <div className="rounded-xl border border-dashed bg-card/60 p-12 text-center text-muted-foreground">
          No document selected.
        </div>
      )}
    </AppShell>
  );
}

function StoredFileViewer({
  path,
  fallbackUrl,
  name,
  onResolvedUrl,
}: {
  path: string;
  fallbackUrl?: string;
  name: string;
  onResolvedUrl?: (url: string) => void;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [activeTab, setActiveTab] = useState<"loader" | "scholarly">("loader");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resource = useQuery({
    queryKey: ["document-resource", path, fallbackUrl, name],
    queryFn: async () => {
      try {
        const res = await resolveDocumentResource(path, name);
        if (res.viewUrl && onResolvedUrl) onResolvedUrl(res.viewUrl);
        return res;
      } catch (err) {
        if (fallbackUrl) {
          const res = await resolveDocumentResource(fallbackUrl, name);
          if (res.viewUrl && onResolvedUrl) onResolvedUrl(res.viewUrl);
          return res;
        }
        throw err;
      }
    },
    staleTime: 10 * 60 * 1000,
  });

  const handleFileAttach = async (file: File) => {
    setIsAttaching(true);
    try {
      await saveLocalFile(path, file, name);
      await saveLocalFile(file.name, file, file.name);
      if (name) await saveLocalFile(name, file, name);
      toast.success(`Loaded "${file.name}" into local reader`);
      void resource.refetch();
    } catch (err) {
      toast.error("Could not cache file locally: " + String(err));
    } finally {
      setIsAttaching(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileAttach(file);
  };

  if (resource.isLoading) return <ViewerSpinner label="Preparing your document…" name={name} />;

  if (resource.isError || !resource.data) {
    const cleaned = cleanStoragePath(path);
    const directHttp =
      path.startsWith("http://") ||
      path.startsWith("https://") ||
      cleaned.startsWith("http://") ||
      cleaned.startsWith("https://") ||
      (fallbackUrl && (fallbackUrl.startsWith("http://") || fallbackUrl.startsWith("https://")))
        ? path.startsWith("http")
          ? path
          : fallbackUrl || cleaned
        : undefined;

    const googleTabUrl = googleViewerTabUrl(directHttp || path, name);

    return (
      <div className="max-w-2xl mx-auto my-6 space-y-6">
        <BackButton label="Back to previous" fallback="/dashboard" />
        <div className="rounded-xl border border-amber-500/30 bg-card p-6 shadow-scholar">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 shrink-0 rounded-full bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Document Not Opening In-App
              </h2>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                {(resource.error as Error | null)?.message ??
                  "The in-app reader could not find this file in the local vault. You can instantly load the file below, view it in a Google tab, or use the Scholarly Study Room."}
              </p>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 border-b pb-3 text-xs">
            <button
              onClick={() => setActiveTab("loader")}
              className={`font-medium px-3 py-1.5 rounded-md transition-colors ${
                activeTab === "loader"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileUp className="inline-block mr-1.5 h-3.5 w-3.5" /> Instant File Attach
            </button>
            <button
              onClick={() => setActiveTab("scholarly")}
              className={`font-medium px-3 py-1.5 rounded-md transition-colors ${
                activeTab === "scholarly"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookOpen className="inline-block mr-1.5 h-3.5 w-3.5" /> Scholarly Study Companion
            </button>
          </div>

          {activeTab === "loader" ? (
            <div className="mt-4 space-y-4">
              {/* Drag & Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-all ${
                  isDragOver
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50 hover:bg-muted/30"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileAttach(file);
                  }}
                />
                <FileUp className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                <p className="text-sm font-medium text-foreground">
                  {isAttaching ? "Loading document into reader…" : "Drop your document file here"}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Supports PDF, Word (DOCX), Excel, PowerPoint, Text & Markdown files
                </p>
                <Button size="sm" variant="secondary" className="mt-3 text-xs pointer-events-none">
                  <Upload className="mr-1.5 h-3.5 w-3.5" /> Browse from Device
                </Button>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                <div className="flex items-center gap-2">
                  {directHttp ? (
                    <Button asChild size="sm" className="text-xs gap-1.5">
                      <a href={directHttp} target="_blank" rel="noopener noreferrer">
                        <ExternalLinkIcon className="h-3.5 w-3.5" /> Open Source Tab
                      </a>
                    </Button>
                  ) : (
                    <Button asChild size="sm" className="text-xs gap-1.5">
                      <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLinkIcon className="h-3.5 w-3.5" /> Open in Google Viewer
                      </a>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs gap-1.5"
                    onClick={() => void resource.refetch()}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Fetch
                  </Button>
                </div>

                <Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground">
                  <Link to="/documents/upload">
                    <Upload className="mr-1.5 h-3.5 w-3.5" /> Go to Vault Upload
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-lg border bg-muted/20 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-2">
                  <Sparkles className="h-4 w-4" /> Academic Study Briefing
                </div>
                <h3 className="font-serif text-lg font-medium text-foreground">{name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Topic reference:{" "}
                  <code className="text-[11px] bg-muted px-1 py-0.5 rounded">{path}</code>
                </p>
                <div className="mt-3 pt-3 border-t grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Status:</span> Vault Reference
                    Active
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Type:</span>{" "}
                    {docKind(path || name).toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-card p-4 space-y-2">
                <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                  Quick Study Questions & Focus Areas
                </h4>
                <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside">
                  <li>
                    What are the core theses, theorems, or foundational arguments in this text?
                  </li>
                  <li>
                    How does this material connect with your current course syllabus and lecture
                    themes?
                  </li>
                  <li>
                    Draft marginalia notes or flashcard review prompts below or in the study
                    notebook.
                  </li>
                </ul>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="mr-1.5 h-3.5 w-3.5" /> Search Related Web Papers
                  </a>
                </Button>
                <Button size="sm" className="text-xs" onClick={() => fileInputRef.current?.click()}>
                  <FileUp className="mr-1.5 h-3.5 w-3.5" /> Attach File Now
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const res: ResolvedDocumentResource = resource.data;
  const src = res.viewUrl;
  const targetForKind = res.filename || path || name;
  const determinedKind =
    docKind(targetForKind) !== "other" ? docKind(targetForKind) : docKind(name);

  const handleDownload = () => {
    if (res.isBlob && res.viewUrl) {
      const a = document.createElement("a");
      a.href = res.viewUrl;
      a.download = res.filename || name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Download started");
    } else if (res.downloadUrl) {
      window.open(res.downloadUrl, "_blank", "noopener");
    }
  };

  return (
    <FullscreenShell label={name}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="text-xs h-8" onClick={handleDownload}>
            <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Download original
          </Button>
          {res.downloadUrl && !res.isBlob && (
            <ExternalLink
              href={res.downloadUrl}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Open source in new tab
            </ExternalLink>
          )}
        </div>
      </div>
      <DocumentBody src={src} name={name} kind={determinedKind} />
    </FullscreenShell>
  );
}

function LinkViewer({ url, name }: { url: string; name: string }) {
  // If it's a Google Drive/Docs link, prioritize Google preview embed
  const isGDrive = isGoogleDriveUrl(url);
  const preview = embeddablePreviewUrl(url);

  if (isGDrive) {
    return (
      <SecureDocumentViewer
        src={preview || url}
        name={name}
        fallbackUrl={url}
        initialViewMode="embed"
      />
    );
  }

  const kind = docKind(url) === "other" ? docKind(name) : docKind(url);
  const isPdf =
    kind === "pdf" || url.toLowerCase().includes(".pdf") || name.toLowerCase().endsWith(".pdf");

  if (isPdf) {
    return (
      <SecureDocumentViewer
        src={url}
        name={name}
        docType="pdf"
        initialViewMode="canvas"
        fallbackUrl={url}
      />
    );
  }

  if (preview) {
    return <SecureDocumentViewer src={preview || url} name={name} fallbackUrl={url} />;
  }

  if (kind !== "other") {
    return <DocumentBody src={url} name={name} kind={kind} />;
  }

  const googleTabUrl = googleViewerTabUrl(url, name);

  return (
    <div className="max-w-xl mx-auto space-y-4 my-6">
      <BackButton label="Back to previous" fallback="/dashboard" />
      <div className="rounded-xl border border-dashed bg-card/60 p-12 text-center text-muted-foreground shadow-scholar">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
          <Globe className="h-6 w-6" />
        </div>
        <p className="mb-2 text-base font-serif font-medium text-foreground">
          External Document Host Restrictions
        </p>
        <p className="mb-6 text-xs text-muted-foreground leading-relaxed">
          This remote document host restricts in-frame embedding. You can open its source directly
          in a new tab or view via Google Docs Viewer.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            size="default"
            className="shadow-scholar gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon className="h-4 w-4" /> Open Source in New Tab
            </a>
          </Button>
          <Button asChild variant="outline" size="default" className="gap-2">
            <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon className="h-4 w-4" /> Open in Google Tab / Viewer
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
