import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { resolveDocumentResource, type ResolvedDocumentResource } from "@/lib/documents";
import {
  docKind,
  embeddablePreviewUrl,
  googleViewerTabUrl,
  isGoogleDriveUrl,
  storagePathFromUrl,
} from "@/lib/viewer";
import {
  DocumentBody,
  EmbedFrame,
  FullscreenShell,
  SecureDocumentViewer,
  ViewerSpinner,
} from "@/components/DocumentViewer";
import { ExternalLink } from "@/components/ExternalLink";
import {
  Download,
  FileText,
  ArrowLeft,
  RefreshCw,
  Globe,
  ExternalLink as ExternalLinkIcon,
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
  const navigate = useNavigate();

  // If path is passed or url is a storage URL, extract the storage path
  const effectivePath = path || storagePathFromUrl(url);
  const effectiveUrl = effectivePath ? undefined : url;

  const handleBack = () => {
    if (subjectId) {
      void navigate({ to: "/subjects/$subjectId", params: { subjectId } });
    } else if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    } else {
      void navigate({ to: "/documents" });
    }
  };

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
              {docKind(effectivePath || effectiveUrl || docName)}
            </Badge>
          </div>
        </div>
      </section>

      {effectivePath ? (
        <StoredFileViewer path={effectivePath} name={docName} />
      ) : effectiveUrl ? (
        <LinkViewer url={effectiveUrl} name={docName} />
      ) : (
        <div className="rounded-xl border border-dashed bg-card/60 p-12 text-center text-muted-foreground">
          No document selected.
        </div>
      )}
    </AppShell>
  );
}

function StoredFileViewer({ path, name }: { path: string; name: string }) {
  const resource = useQuery({
    queryKey: ["document-resource", path],
    queryFn: () => resolveDocumentResource(path),
    staleTime: 10 * 60 * 1000,
  });

  if (resource.isLoading) return <ViewerSpinner label="Preparing your document…" name={name} />;
  if (resource.isError || !resource.data) {
    const googleTabUrl = googleViewerTabUrl(path, name);
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-8 text-center max-w-xl mx-auto my-6 shadow-scholar">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 mb-3">
          <Globe className="h-6 w-6" />
        </div>
        <h2 className="font-serif text-2xl font-semibold">Document Not Fetched In-App</h2>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {(resource.error as Error | null)?.message ??
            "The in-app reader could not fetch or render this file directly. You can open it in a Google tab or Google Docs Viewer."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            asChild
            size="default"
            className="shadow-scholar gap-2 bg-primary hover:bg-primary/90"
          >
            <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLinkIcon className="h-4 w-4" /> Open in Google Tab / Viewer
            </a>
          </Button>
          <Button variant="outline" onClick={() => void resource.refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Try Fetching Again
          </Button>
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
              Open link in new tab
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
    <div className="rounded-xl border border-dashed bg-card/60 p-12 text-center text-muted-foreground max-w-xl mx-auto shadow-scholar">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
        <Globe className="h-6 w-6" />
      </div>
      <p className="mb-2 text-base font-serif font-medium text-foreground">
        External Document Host Restrictions
      </p>
      <p className="mb-6 text-xs text-muted-foreground leading-relaxed">
        This remote document host restricts in-frame embedding. You can open it in a dedicated
        Google tab or directly in a new tab.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button asChild size="default" className="shadow-scholar gap-2">
          <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon className="h-4 w-4" /> Open in Google Tab / Viewer
          </a>
        </Button>
        <Button asChild variant="outline" size="default" className="gap-2">
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon className="h-4 w-4" /> Open Original URL
          </a>
        </Button>
      </div>
    </div>
  );
}
