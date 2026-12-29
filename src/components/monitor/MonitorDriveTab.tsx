import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  Loader2,
  Presentation,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { fetchGoogleWorkspaceJson, WorkspaceAuthError } from "@/lib/workspaceAuth";
import { GoogleConnectCard } from "@/components/monitor/GoogleSignInCard";
import { cn } from "@/lib/utils";

type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
};

type DriveFilter = "all" | "docs" | "pdfs" | "sheets" | "slides";

function getFileMeta(mimeType: string) {
  if (mimeType === "application/vnd.google-apps.document") {
    return { label: "Doc", icon: FileText, color: "text-blue-400" };
  }
  if (mimeType === "application/vnd.google-apps.spreadsheet") {
    return { label: "Sheet", icon: FileSpreadsheet, color: "text-emerald-400" };
  }
  if (mimeType === "application/vnd.google-apps.presentation") {
    return { label: "Slides", icon: Presentation, color: "text-amber-400" };
  }
  if (mimeType === "application/vnd.google-apps.folder") {
    return { label: "Folder", icon: Folder, color: "text-slate-300" };
  }
  if (mimeType === "application/pdf") {
    return { label: "PDF", icon: FileText, color: "text-rose-400" };
  }
  return { label: "File", icon: FileText, color: "text-slate-300" };
}

function buildEmbedPreviewUrl(file: DriveFile): string | null {
  if (file.mimeType === "application/vnd.google-apps.document") {
    return `https://docs.google.com/document/d/${encodeURIComponent(file.id)}/preview`;
  }
  if (file.mimeType === "application/vnd.google-apps.spreadsheet") {
    return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(file.id)}/preview`;
  }
  if (file.mimeType === "application/vnd.google-apps.presentation") {
    return `https://docs.google.com/presentation/d/${encodeURIComponent(file.id)}/embed`;
  }
  if (file.mimeType === "application/vnd.google-apps.folder") {
    return null;
  }
  return `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/preview`;
}

function formatSize(bytes?: string): string {
  if (!bytes) return "";
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function MonitorDriveTab({
  accessToken,
  onConnect,
  isConnecting,
  authError,
}: {
  accessToken: string | null;
  onConnect: () => void;
  isConnecting: boolean;
  authError?: string | null;
}) {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DriveFilter>("all");
  const [selectedFile, setSelectedFile] = useState<DriveFile | null>(null);

  const loadFiles = useCallback(
    async (queryText: string, nextFilter: DriveFilter) => {
      if (!accessToken) return;
      setLoading(true);
      setError(null);
      try {
        const clauses = ["trashed = false"];
        const trimmed = queryText.trim().replace(/'/g, "\\'");
        if (trimmed) {
          clauses.push(`name contains '${trimmed}'`);
        }
        if (nextFilter === "docs") {
          clauses.push("mimeType = 'application/vnd.google-apps.document'");
        } else if (nextFilter === "pdfs") {
          clauses.push("mimeType = 'application/pdf'");
        } else if (nextFilter === "sheets") {
          clauses.push("mimeType = 'application/vnd.google-apps.spreadsheet'");
        } else if (nextFilter === "slides") {
          clauses.push("mimeType = 'application/vnd.google-apps.presentation'");
        }

        const params = new URLSearchParams({
          pageSize: "25",
          orderBy: "modifiedTime desc",
          fields: "files(id,name,mimeType,modifiedTime,size,webViewLink)",
          q: clauses.join(" and "),
        });

        const data = await fetchGoogleWorkspaceJson<{ files?: DriveFile[] }>(
          `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
        );
        setFiles(Array.isArray(data.files) ? data.files : []);
      } catch (err) {
        if (err instanceof WorkspaceAuthError && err.status === 401) {
          setError("Your Google session expired. Please reconnect.");
        } else {
          setError(err instanceof Error ? err.message : "Could not load Google Drive files.");
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken],
  );

  useEffect(() => {
    if (accessToken) {
      void loadFiles("", filter);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  if (!accessToken) {
    return (
      <GoogleConnectCard
        serviceName="Google Drive & Docs"
        description="Browse and preview your real Google Drive files, PDFs, Docs, Sheets, and Slides directly inside this monitor—with permission from your Google account."
        onConnect={onConnect}
        isConnecting={isConnecting}
        error={authError || error}
      />
    );
  }

  // Embedded inline document preview right inside the monitor
  if (selectedFile) {
    const previewUrl = buildEmbedPreviewUrl(selectedFile);
    const fullUrl =
      selectedFile.webViewLink ||
      `https://drive.google.com/file/d/${encodeURIComponent(selectedFile.id)}/view`;

    return (
      <div className="flex h-full min-h-[360px] flex-col gap-2">
        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedFile(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Drive</span>
          </button>
          <span className="truncate text-xs font-bold text-white px-2">{selectedFile.name}</span>
          <a
            href={fullUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/18 shrink-0"
          >
            <span>Open Full View</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {previewUrl ? (
          <div className="flex-1 min-h-[320px] overflow-hidden rounded-xl border border-white/15 bg-white">
            <iframe
              key={previewUrl}
              src={previewUrl}
              title={selectedFile.name}
              className="h-full w-full border-0"
              allow="autoplay"
            />
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/12 bg-black/30 p-6 text-center gap-3">
            <Folder className="h-10 w-10 text-slate-300" />
            <p className="text-sm font-semibold text-white">Folders open in Google Drive</p>
            <a
              href={fullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-4 py-2 text-xs font-bold text-[#041320]"
            >
              <span>Open Full View</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadFiles(search, filter);
          }}
          className="relative min-w-0 w-full sm:w-auto sm:flex-1"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-300" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search Google Drive files"
            placeholder="Search your Google Drive files…"
            className="h-9 bg-black/45 border-white/15 pl-9 pr-3 text-xs text-white placeholder:text-slate-300/75"
          />
        </form>

        <ActionTooltip label={loading ? "Refreshing Google Drive…" : "Refresh Google Drive"}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading}
            aria-label="Refresh Google Drive files"
            title={loading ? "Refreshing Google Drive…" : "Refresh Google Drive files"}
            onClick={() => void loadFiles(search, filter)}
            className="h-9 border-white/15 bg-white/5 text-white hover:bg-white/15 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </ActionTooltip>

        <a
          href="https://drive.google.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-3 text-xs font-semibold text-white hover:bg-white/18 shrink-0"
        >
          <span>Full Drive</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      <div className="flex flex-wrap items-center gap-1 shrink-0">
        {(
          [
            { id: "all", label: "All Files" },
            { id: "docs", label: "Docs" },
            { id: "pdfs", label: "PDFs" },
            { id: "sheets", label: "Sheets" },
            { id: "slides", label: "Slides" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setFilter(tab.id);
              void loadFiles(search, tab.id);
            }}
            className={cn(
              "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
              filter === tab.id
                ? "bg-cyan-400 text-[#041320]"
                : "bg-white/6 text-slate-300 hover:bg-white/12 hover:text-white",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadFiles(search, filter)}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-400/25 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onConnect}
              className="underline font-semibold cursor-pointer"
            >
              Reconnect
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 holo-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
            <span>Loading your Google Drive…</span>
          </div>
        ) : files.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-300">
            No matching files found in your Google Drive.
          </div>
        ) : (
          files.map((file) => {
            const meta = getFileMeta(file.mimeType);
            const Icon = meta.icon;
            const modDate = file.modifiedTime
              ? new Date(file.modifiedTime).toLocaleDateString()
              : "";
            const sz = formatSize(file.size);
            return (
              <div
                key={file.id}
                className="group flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 hover:border-cyan-300/45 hover:bg-white/[0.08] transition-all"
              >
                <button
                  type="button"
                  onClick={() => setSelectedFile(file)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <Icon className={cn("h-5 w-5 shrink-0", meta.color)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs sm:text-[13px] font-semibold text-white">
                      {file.name}
                    </p>
                    <p className="truncate text-[10.5px] text-slate-300">
                      {meta.label}
                      {modDate ? ` · ${modDate}` : ""}
                      {sz ? ` · ${sz}` : ""}
                    </p>
                  </div>
                </button>
                <ActionTooltip label="Open full view in Google Drive">
                  <a
                    href={
                      file.webViewLink ||
                      `https://drive.google.com/file/d/${encodeURIComponent(file.id)}/view`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${file.name} in Google Drive`}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </ActionTooltip>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
