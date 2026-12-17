import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AddSubjectDialog } from "@/components/AddSubjectDialog";
import { formatBytes, useDocuments, type DocumentRow } from "@/lib/documents";
import {
  type Material,
  type Subject,
  subjectProgress,
  useAllMaterials,
  useSubjects,
} from "@/lib/atheneum";
import { docKind, storagePathFromUrl } from "@/lib/viewer";
import { cn } from "@/lib/utils";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  ListVideo,
  PlayCircle,
  Plus,
  Search,
  Upload,
} from "lucide-react";

export interface AtelierLibrarySelection {
  path?: string;
  url?: string;
  name: string;
  subjectId?: string;
}

interface AtelierLibraryRailProps {
  activePath?: string;
  activeUrl?: string;
  activeName?: string;
  activeSubjectId?: string;
  onOpenLocalFile: () => void;
  onSelectDocument: (selection: AtelierLibrarySelection) => void;
  onSelectLecture?: (material: Material, subject?: Subject) => void;
}

export function AtelierLibraryRail({
  activePath,
  activeUrl,
  activeName,
  activeSubjectId,
  onOpenLocalFile,
  onSelectDocument,
  onSelectLecture,
}: AtelierLibraryRailProps) {
  const [search, setSearch] = useState("");
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>(() =>
    activeSubjectId ? { [activeSubjectId]: true } : {},
  );

  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();
  const documentsQuery = useDocuments();

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const materials = useMemo(() => materialsQuery.data ?? [], [materialsQuery.data]);
  const documents = useMemo(() => documentsQuery.data ?? [], [documentsQuery.data]);

  const q = search.trim().toLowerCase();

  const materialsBySubject = useMemo(() => {
    const map = new Map<string, Material[]>();
    for (const m of materials) {
      const list = map.get(m.subject_id) ?? [];
      list.push(m);
      map.set(m.subject_id, list);
    }
    return map;
  }, [materials]);

  // Identify documents not linked to any subject material so every PC Vault file is visible
  const unassignedDocs = useMemo(() => {
    const linkedDocIds = new Set(
      materials.filter((m) => m.kind === "document").map((m) => storagePathFromUrl(m.url) || m.url),
    );
    return documents.filter((doc) => {
      if (doc.subject_id && subjects.some((s) => s.id === doc.subject_id)) {
        return false;
      }
      if (linkedDocIds.has(doc.id) || linkedDocIds.has(doc.storage_path)) {
        return false;
      }
      if (!q) return true;
      return doc.name.toLowerCase().includes(q);
    });
  }, [documents, materials, subjects, q]);

  const filteredSubjects = useMemo(() => {
    if (!q) return subjects;
    return subjects.filter((s) => {
      if (s.name.toLowerCase().includes(q)) return true;
      const subs = materialsBySubject.get(s.id) ?? [];
      return subs.some((m) => m.title.toLowerCase().includes(q));
    });
  }, [subjects, materialsBySubject, q]);

  const toggleSubject = (id: string) => {
    setExpandedSubjects((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? id === activeSubjectId),
    }));
  };

  const isSelectedDoc = (docPathOrUrl: string, title: string) => {
    if (activePath && (activePath === docPathOrUrl || docPathOrUrl.includes(activePath))) {
      return true;
    }
    if (activeUrl && activeUrl === docPathOrUrl) return true;
    if (activeName && activeName === title && !activePath && !activeUrl) return true;
    return false;
  };

  const buildMaterialSelection = (m: Material): AtelierLibrarySelection => {
    const storedPath = storagePathFromUrl(m.url);
    const isDirectWeb =
      m.url &&
      (m.url.startsWith("http://") || m.url.startsWith("https://") || m.url.startsWith("blob:"));
    return {
      path: storedPath || (m.kind === "document" && !isDirectWeb ? m.url : undefined),
      url: isDirectWeb ? m.url : undefined,
      name: m.title,
      subjectId: m.subject_id,
    };
  };

  const renderDocIcon = (name: string) => {
    const kind = docKind(name);
    if (kind === "xlsx" || kind === "csv") {
      return <FileSpreadsheet className="h-3.5 w-3.5 text-primary shrink-0" />;
    }
    return <FileText className="h-3.5 w-3.5 text-primary shrink-0" />;
  };

  const renderVaultDocRow = (doc: DocumentRow) => {
    const active = isSelectedDoc(doc.storage_path || doc.id, doc.name);
    return (
      <button
        key={doc.id}
        type="button"
        onClick={() =>
          onSelectDocument({
            path: doc.storage_path || doc.id,
            name: doc.name,
            subjectId: doc.subject_id || undefined,
          })
        }
        className={cn(
          "w-full text-left rounded-md px-2.5 py-2 flex items-start gap-2 transition-colors border",
          active
            ? "border-primary/60 bg-primary/10 text-foreground"
            : "border-transparent hover:bg-muted/60 text-muted-foreground hover:text-foreground",
        )}
      >
        <div className="mt-0.5">{renderDocIcon(doc.name)}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-foreground truncate">{doc.name}</p>
          <p className="text-[10px] font-mono text-muted-foreground tabular-nums">
            {docKind(doc.name).toUpperCase()} · {formatBytes(doc.size_bytes)}
          </p>
        </div>
      </button>
    );
  };

  return (
    <aside className="w-72 shrink-0 border-r border-border bg-card flex flex-col h-full overflow-hidden">
      {/* Primary PC Open + Vault Upload */}
      <div className="p-3 border-b border-border space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            Study Library
          </p>
          <Link
            to="/documents"
            className="text-[11px] font-medium text-primary hover:underline underline-offset-4"
          >
            All Vault ({documents.length})
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            onClick={onOpenLocalFile}
            className="flex-1 h-8 text-xs gap-1.5 justify-center"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open PDF from PC</span>
          </Button>
          <Button
            asChild
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 shrink-0"
            title="Import multiple files to PC Vault"
          >
            <Link to="/documents/upload">
              <Upload className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter subjects & PDFs…"
            className="h-7.5 pl-8 text-xs bg-background"
          />
        </div>
      </div>

      {/* Scrollable Subjects & Documents Tree */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
        {/* Subjects Binder Tree */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Subjects ({filteredSubjects.length})
            </span>
            <AddSubjectDialog
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> New
                </button>
              }
            />
          </div>

          {filteredSubjects.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-3 text-center text-[11px] text-muted-foreground">
              No subjects match your filter.
            </div>
          ) : (
            <div className="space-y-1">
              {filteredSubjects.map((sub) => {
                const subMaterials = materialsBySubject.get(sub.id) ?? [];
                const docItems = subMaterials.filter((m) => m.kind === "document");
                const videoItems = subMaterials.filter(
                  (m) =>
                    m.kind === "video" ||
                    m.kind === "playlist" ||
                    Boolean(m.playlist_id) ||
                    Boolean(m.youtube_id),
                );
                // Include documents attached via documents.subject_id if not already listed as material
                const linkedUrls = new Set(docItems.map((d) => storagePathFromUrl(d.url) || d.url));
                const extraSubjectDocs = documents.filter(
                  (d) =>
                    d.subject_id === sub.id &&
                    !linkedUrls.has(d.id) &&
                    !linkedUrls.has(d.storage_path),
                );
                const prog = subjectProgress(subMaterials);
                const isExpanded = expandedSubjects[sub.id] ?? sub.id === activeSubjectId;
                const isActiveSub = sub.id === activeSubjectId;

                return (
                  <div
                    key={sub.id}
                    className={cn(
                      "rounded-lg border transition-colors",
                      isActiveSub
                        ? "border-primary/40 bg-background/70"
                        : "border-transparent hover:border-border/80",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSubject(sub.id)}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        )}
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                        <span className="font-serif text-xs font-semibold text-foreground truncate">
                          {sub.name}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums shrink-0">
                        {prog.percent}%
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="px-2 pb-2 pt-0.5 space-y-1 border-t border-border/50">
                        {/* Subject Documents */}
                        {docItems.map((docMat) => {
                          const sel = buildMaterialSelection(docMat);
                          const active = isSelectedDoc(
                            sel.path || sel.url || docMat.title,
                            docMat.title,
                          );
                          return (
                            <button
                              key={docMat.id}
                              type="button"
                              onClick={() => onSelectDocument(sel)}
                              className={cn(
                                "w-full text-left rounded-md px-2 py-1.5 flex items-center gap-2 text-xs transition-colors",
                                active
                                  ? "bg-primary/12 text-primary font-medium"
                                  : "text-foreground/85 hover:bg-muted",
                              )}
                            >
                              {renderDocIcon(docMat.title)}
                              <span className="truncate flex-1">{docMat.title}</span>
                            </button>
                          );
                        })}

                        {extraSubjectDocs.map((d) => renderVaultDocRow(d))}

                        {/* Subject Videos / Playlists */}
                        {videoItems.map((vidMat) => (
                          <button
                            key={vidMat.id}
                            type="button"
                            onClick={() => onSelectLecture?.(vidMat, sub)}
                            className="w-full text-left rounded-md px-2 py-1.5 flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            title="Play lecture inside Studio Companion"
                          >
                            {vidMat.playlist_id ? (
                              <ListVideo className="h-3.5 w-3.5 text-primary shrink-0" />
                            ) : (
                              <PlayCircle className="h-3.5 w-3.5 text-primary shrink-0" />
                            )}
                            <span className="truncate flex-1">{vidMat.title}</span>
                          </button>
                        ))}

                        {docItems.length === 0 &&
                          extraSubjectDocs.length === 0 &&
                          videoItems.length === 0 && (
                            <p className="px-2 py-1 text-[11px] text-muted-foreground italic">
                              No materials yet
                            </p>
                          )}

                        <Link
                          to="/subjects/$subjectId"
                          params={{ subjectId: sub.id }}
                          className="flex items-center gap-1.5 px-2 pt-1 text-[10.5px] font-medium text-primary hover:underline"
                        >
                          <BookOpen className="h-3 w-3" />
                          <span>Open {sub.name} binder →</span>
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Unassigned PC Vault Documents */}
        {unassignedDocs.length > 0 && (
          <section className="space-y-1.5 pt-2 border-t border-border">
            <p className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              PC Vault Files ({unassignedDocs.length})
            </p>
            <div className="space-y-0.5">{unassignedDocs.map(renderVaultDocRow)}</div>
          </section>
        )}
      </div>
    </aside>
  );
}
