import { useState, useRef, useEffect, useMemo } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { AtelierLibraryRail, type AtelierLibrarySelection } from "@/components/AtelierLibraryRail";
import { AtelierCompanionDrawer, type CompanionTab } from "@/components/AtelierCompanionDrawer";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  cleanStoragePath,
  formatBytes,
  resolveDocumentResource,
  uploadDocument,
  useDocuments,
  type ResolvedDocumentResource,
} from "@/lib/documents";
import { type Material, type Subject, useCreateMaterial, useSubjects } from "@/lib/atheneum";
import { saveLocalFile } from "@/lib/file-store";
import { pickLocalDocumentFiles, saveBlobDirectlyToPc } from "@/lib/pcStorage";
import {
  docKind,
  embeddablePreviewUrl,
  googleViewerTabUrl,
  isGoogleDriveUrl,
  storagePathFromUrl,
} from "@/lib/viewer";
import { DocumentBody, SecureDocumentViewer, ViewerSpinner } from "@/components/DocumentViewer";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Cloud,
  ExternalLink as ExternalLinkIcon,
  FileText,
  FileUp,
  FolderOpen,
  Globe,
  HardDrive,
  Loader2,
  PanelLeft,
  PanelRight,
  RefreshCw,
  Share2,
  Upload,
} from "lucide-react";
import { InlineEdit } from "@/components/InlineEdit";
import { ShareDialog } from "@/components/ShareDialog";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleDrive } from "@/lib/google-drive";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ViewerSearch = {
  path?: string;
  url?: string;
  name?: string;
  subjectId?: string;
  token?: string;
};

export const Route = createFileRoute("/_authenticated/viewer")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): ViewerSearch => ({
    path: typeof search["path"] === "string" ? search["path"] : undefined,
    url: typeof search["url"] === "string" ? search["url"] : undefined,
    name: typeof search["name"] === "string" ? search["name"] : undefined,
    subjectId: typeof search["subjectId"] === "string" ? search["subjectId"] : undefined,
    token: typeof search["token"] === "string" ? search["token"] : undefined,
  }),

  head: () => ({
    meta: [
      { title: "Atelier PDF Studio — Atheneum" },
      {
        name: "description",
        content:
          "Read PDFs, Word, PowerPoint, and manuscripts directly from your PC alongside lectures, marginalia, and AthenAI.",
      },
      { property: "og:title", content: "Atelier PDF Studio — Atheneum" },
      {
        property: "og:description",
        content: "Integrated Atelier PDF reading studio with PC Vault, lectures, and marginalia.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ViewerPage,
});

function ViewerPage() {
  const { path, url, name: initialName, subjectId, token } = Route.useSearch();
  const [localFile, setLocalFile] = useState<{
    file: File;
    blobUrl: string;
    name: string;
  } | null>(null);
  const [docName, setDocName] = useState(initialName || "Document");
  const [resolvedViewUrl, setResolvedViewUrl] = useState<string | null>(null);
  const [targetSubjectId, setTargetSubjectId] = useState<string>(subjectId || "none");
  const [isSavingToLibrary, setIsSavingToLibrary] = useState(false);
  const [savedToLibrary, setSavedToLibrary] = useState(false);
  const [isDropOver, setIsDropOver] = useState(false);

  // Optional Companion Panes stay collapsed by default until toggled
  const [leftRailOpen, setLeftRailOpen] = useState<boolean>(false);
  const [rightDrawerOpen, setRightDrawerOpen] = useState<boolean>(false);
  const [companionTab, setCompanionTab] = useState<CompanionTab>("marginalia");
  const [selectedLecture, setSelectedLecture] = useState<Material | null>(null);

  // Live PDF reading telemetry fed into Companion Drawer
  const [pageInfo, setPageInfo] = useState<{ current: number; total: number }>({
    current: 1,
    total: 1,
  });
  const [extractedPageText, setExtractedPageText] = useState("");
  const [shareDialogOpen, setShareDialogOpen] = useState(false);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const subjectsQuery = useSubjects();
  const documentsQuery = useDocuments();
  const createMaterial = useCreateMaterial();

  useEffect(() => {
    if (initialName) {
      setDocName(initialName);
    }
  }, [initialName]);

  useEffect(() => {
    if (subjectId) {
      setTargetSubjectId(subjectId);
    }
  }, [subjectId]);

  useEffect(() => {
    return () => {
      if (localFile?.blobUrl) {
        URL.revokeObjectURL(localFile.blobUrl);
      }
    };
  }, [localFile?.blobUrl]);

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

  const hasActiveDocument = Boolean(localFile || effectivePath || fallbackUrl);
  const allowDownload = true;

  const activeSubject: Subject | undefined = useMemo(() => {
    const id = targetSubjectId !== "none" ? targetSubjectId : subjectId;
    if (!id) return undefined;
    return (subjectsQuery.data ?? []).find((s) => s.id === id);
  }, [subjectsQuery.data, targetSubjectId, subjectId]);

  const openPickedLocalFile = async (file?: File) => {
    let selected = file;
    if (!selected) {
      const files = await pickLocalDocumentFiles();
      selected = files[0];
    }
    if (!selected) return;

    if (localFile?.blobUrl) {
      URL.revokeObjectURL(localFile.blobUrl);
    }
    const blobUrl = URL.createObjectURL(selected);
    setLocalFile({ file: selected, blobUrl, name: selected.name });
    setDocName(selected.name);
    setSavedToLibrary(false);
    setResolvedViewUrl(blobUrl);
    setPageInfo({ current: 1, total: 1 });
    setExtractedPageText("");
    toast.success(`Opened "${selected.name}" in Atelier PDF`);
  };

  const handleSelectLibraryDocument = (sel: AtelierLibrarySelection) => {
    if (localFile?.blobUrl) {
      URL.revokeObjectURL(localFile.blobUrl);
    }
    setLocalFile(null);
    setResolvedViewUrl(null);
    setSavedToLibrary(false);
    setPageInfo({ current: 1, total: 1 });
    setExtractedPageText("");
    if (sel.subjectId) {
      setTargetSubjectId(sel.subjectId);
    }
    setDocName(sel.name);
    void navigate({
      to: "/viewer",
      search: {
        path: sel.path,
        url: sel.url,
        name: sel.name,
        subjectId: sel.subjectId,
        token: undefined,
      },
    });
  };

  const handleSelectLecture = (mat: Material, sub?: Subject) => {
    setSelectedLecture(mat);
    if (sub) {
      setTargetSubjectId(sub.id);
    }
    setCompanionTab("lectures");
    setRightDrawerOpen(true);
  };

  const handleSaveCopyToPc = async () => {
    try {
      if (localFile?.file) {
        await saveBlobDirectlyToPc(localFile.file, docName || localFile.name);
        toast.success("Saved a copy directly to your PC");
        return;
      }
      const targetUrl = resolvedViewUrl || fallbackUrl;
      if (!targetUrl) {
        toast.error("No document loaded to save.");
        return;
      }
      const resp = await fetch(targetUrl);
      if (!resp.ok) throw new Error("Could not fetch file contents");
      const blob = await resp.blob();
      await saveBlobDirectlyToPc(blob, docName || "document.pdf");
      toast.success("Saved a copy directly to your PC");
    } catch (err) {
      if (err instanceof Error && err.message === "Save cancelled.") return;
      toast.error(err instanceof Error ? err.message : "Could not save file to PC.");
    }
  };

  const handleSaveToSubjectLibrary = async () => {
    if (!localFile?.file) return;
    setIsSavingToLibrary(true);
    try {
      const chosenSubId = targetSubjectId !== "none" ? targetSubjectId : undefined;
      const [docRow] = await uploadDocument(localFile.file, { subjectId: chosenSubId });
      if (docRow && chosenSubId) {
        await createMaterial.mutateAsync({
          subject_id: chosenSubId,
          kind: "document",
          title: docName || localFile.name,
          url: docRow.id,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["documents"] });
      await queryClient.invalidateQueries({ queryKey: ["materials"] });
      setSavedToLibrary(true);
      toast.success(
        chosenSubId
          ? "Saved to your PC vault and linked to subject."
          : "Saved to your PC documents vault.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save to library");
    } finally {
      setIsSavingToLibrary(false);
    }
  };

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

  const activeTitle = localFile
    ? docName
    : effectivePath || fallbackUrl
      ? docName
      : "Atelier PDF Studio";

  const activeDocKey = localFile
    ? localFile.name
    : effectivePath || fallbackUrl || activeSubject?.id || "atelier_studio";

  const activeFormat = hasActiveDocument
    ? docKind(activeTitle || effectivePath || fallbackUrl || "pdf").toUpperCase()
    : "STUDIO";

  return (
    <AppShell variant="studio">
      <div
        className="relative flex flex-col h-full w-full overflow-hidden bg-background"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setIsDropOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) {
            setIsDropOver(false);
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files?.length > 0) {
            e.preventDefault();
            setIsDropOver(false);
            const file = e.dataTransfer.files[0];
            if (file) void openPickedLocalFile(file);
          }
        }}
      >
        {/* Global Drag-Over Studio Overlay */}
        {isDropOver && (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-background/85 backdrop-blur-xs border-2 border-dashed border-primary m-3 rounded-xl">
            <div className="text-center space-y-2">
              <FileUp className="mx-auto h-9 w-9 text-primary" />
              <p className="font-serif text-xl font-semibold text-foreground">
                Drop PDF or manuscript to open in Atelier
              </p>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* Compact Atelier Reader Strip (only shown when a file is open)  */}
        {/* ============================================================== */}
        {hasActiveDocument && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-1.5 shrink-0">
            {/* Left: Rail Toggle, Back, Editable Document Title & Type */}
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Button
                type="button"
                variant={leftRailOpen ? "secondary" : "ghost"}
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => setLeftRailOpen((v) => !v)}
                title={leftRailOpen ? "Hide Study Library rail" : "Show Study Library rail"}
                aria-label="Toggle Study Library rail"
              >
                <PanelLeft className="h-4 w-4" />
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground hidden sm:inline-flex shrink-0"
                onClick={handleBack}
              >
                <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden />
                {subjectId ? "Subject" : "Back"}
              </Button>

              <div className="h-4 w-px bg-border hidden sm:block shrink-0" />

              {hasActiveDocument ? (
                <div className="flex items-center gap-2 min-w-0">
                  <InlineEdit
                    value={activeTitle}
                    label="Document title"
                    className="font-serif text-sm sm:text-base text-foreground font-medium hover:bg-muted/40 px-1.5 py-0.5 rounded truncate max-w-[190px] sm:max-w-[320px] md:max-w-[420px]"
                    inputClassName="font-serif text-sm sm:text-base max-w-sm"
                    onSave={(next) => {
                      setDocName(next);
                      toast.success("Document title updated");
                    }}
                  />
                  <span className="hidden md:inline font-mono text-[10px] uppercase tracking-wider text-primary shrink-0">
                    · {activeFormat}
                  </span>
                  {activeSubject && (
                    <Link
                      to="/subjects/$subjectId"
                      params={{ subjectId: activeSubject.id }}
                      className="hidden lg:inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground hover:text-foreground truncate max-w-[160px]"
                    >
                      <span>·</span>
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: activeSubject.color }}
                      />
                      <span className="truncate">{activeSubject.name}</span>
                    </Link>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-serif text-base font-semibold text-foreground truncate">
                    Atelier PDF Studio
                  </span>
                  <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    · PC-FIRST READING DESK
                  </span>
                </div>
              )}
            </div>

            {/* Right: Local PC Actions, Subject Save, Share & Companion Toggle */}
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              {localFile && (
                <div className="hidden xl:flex items-center gap-1.5 pr-1.5 border-r border-border">
                  <Select value={targetSubjectId} onValueChange={setTargetSubjectId}>
                    <SelectTrigger className="h-7.5 w-44 text-xs bg-background">
                      <SelectValue placeholder="Assign to Subject" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">PC Vault only</SelectItem>
                      {(subjectsQuery.data ?? []).map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Button
                    size="sm"
                    disabled={isSavingToLibrary || savedToLibrary}
                    onClick={() => void handleSaveToSubjectLibrary()}
                    className="h-7.5 gap-1.5 px-2.5 text-xs"
                  >
                    {isSavingToLibrary ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : savedToLibrary ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5" />
                    )}
                    <span>{savedToLibrary ? "Saved" : "Save to Vault"}</span>
                  </Button>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void openPickedLocalFile()}
                className="h-7.5 gap-1.5 px-2.5 text-xs bg-background hover:border-primary/50"
              >
                <FolderOpen className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Open PDF from PC</span>
              </Button>

              {hasActiveDocument && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleSaveCopyToPc()}
                  className="h-7.5 gap-1.5 px-2.5 text-xs bg-background hover:border-primary/50 hidden md:inline-flex"
                >
                  <HardDrive className="h-3.5 w-3.5 text-primary" />
                  <span>Save Copy</span>
                </Button>
              )}

              {(effectivePath || fallbackUrl) && !localFile && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShareDialogOpen(true)}
                    className="h-7.5 px-2 text-xs hidden sm:inline-flex"
                    title="Share document link"
                  >
                    <Share2 className="h-3.5 w-3.5 text-primary" />
                  </Button>
                  {allowDownload && (
                    <Button
                      asChild
                      variant="ghost"
                      size="sm"
                      className="h-7.5 px-2 text-xs hidden lg:inline-flex"
                      title="Open source in browser tab"
                    >
                      <a href={currentTabUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  )}
                </>
              )}

              <Button
                type="button"
                variant={rightDrawerOpen ? "secondary" : "outline"}
                size="sm"
                onClick={() => setRightDrawerOpen((v) => !v)}
                className={cn(
                  "h-7.5 gap-1.5 px-2.5 text-xs",
                  rightDrawerOpen && "border-primary/40 bg-primary/10 text-primary",
                )}
                title="Toggle Companion Drawer (Marginalia · Lectures · AthenAI)"
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Companion</span>
              </Button>
            </div>
          </div>
        )}

        {/* Local File Mobile/Tablet Save Bar */}
        {localFile && (
          <div className="xl:hidden flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-1.5 text-xs shrink-0">
            <span className="truncate font-mono text-[11px] text-muted-foreground">
              {localFile.name} · {formatBytes(localFile.file.size)}
            </span>
            <div className="flex items-center gap-2">
              <Select value={targetSubjectId} onValueChange={setTargetSubjectId}>
                <SelectTrigger className="h-7 w-40 text-xs bg-background">
                  <SelectValue placeholder="Assign to Subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">PC Vault only</SelectItem>
                  {(subjectsQuery.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={isSavingToLibrary || savedToLibrary}
                onClick={() => void handleSaveToSubjectLibrary()}
                className="h-7 text-xs px-2.5"
              >
                {savedToLibrary ? "Saved" : "Save"}
              </Button>
            </div>
          </div>
        )}

        <ShareDialog
          open={shareDialogOpen}
          onOpenChange={setShareDialogOpen}
          resourceType="document"
          resourceId={effectivePath || fallbackUrl || "doc"}
          resourceTitle={docName}
        />

        {/* ============================================================== */}
        {/* 3-Pane Atelier PDF Studio Body                                 */}
        {/* ============================================================== */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {hasActiveDocument && leftRailOpen && (
            <AtelierLibraryRail
              activePath={effectivePath}
              activeUrl={fallbackUrl}
              activeName={localFile?.name || docName}
              activeSubjectId={activeSubject?.id}
              onOpenLocalFile={() => void openPickedLocalFile()}
              onSelectDocument={handleSelectLibraryDocument}
              onSelectLecture={handleSelectLecture}
            />
          )}

          {/* Center Reading Desk Canvas */}
          <div className="flex-1 min-w-0 h-full overflow-auto bg-[#EFECE6] dark:bg-[#0D0D0F]">
            {localFile ? (
              <DocumentBody
                src={localFile.blobUrl}
                name={docName}
                kind={docKind(localFile.name)}
                subjectName={activeSubject?.name}
                className="h-full rounded-none border-0"
                allowDownload
                hideEmbeddedNotes
                onOpenLocalFile={() => void openPickedLocalFile()}
                onSaveCopyToPc={() => void handleSaveCopyToPc()}
                onSaveToLibrary={() => void handleSaveToSubjectLibrary()}
                onExtractedPageText={(txt) => setExtractedPageText(txt)}
                onPageChange={(page, total) => setPageInfo({ current: page, total })}
              />
            ) : effectivePath ? (
              <StoredFileViewer
                path={effectivePath}
                fallbackUrl={fallbackUrl}
                name={docName}
                subjectName={activeSubject?.name}
                shareToken={token}
                allowDownload={allowDownload}
                onResolvedUrl={setResolvedViewUrl}
                onOpenLocalFile={() => void openPickedLocalFile()}
                onSaveCopyToPc={() => void handleSaveCopyToPc()}
                onExtractedPageText={(txt) => setExtractedPageText(txt)}
                onPageChange={(page, total) => setPageInfo({ current: page, total })}
              />
            ) : fallbackUrl ? (
              <LinkViewer
                url={fallbackUrl}
                name={docName}
                subjectName={activeSubject?.name}
                allowDownload={allowDownload}
                onOpenLocalFile={() => void openPickedLocalFile()}
                onExtractedPageText={(txt) => setExtractedPageText(txt)}
                onPageChange={(page, total) => setPageInfo({ current: page, total })}
              />
            ) : (
              <div className="h-full overflow-y-auto p-6 sm:p-12 bg-background flex flex-col justify-center">
                <div className="w-full max-w-2xl mx-auto space-y-8">
                  {/* Minimal Zero-State File Opener */}
                  <div className="rounded-xl border border-dashed border-border bg-card p-8 sm:p-12 text-center hover:border-primary/60 transition-colors">
                    <div
                      className="flex items-center justify-center gap-1.5 mb-5"
                      aria-hidden="true"
                    >
                      <span className="h-1 w-5 bg-[#DC2626] dark:bg-[#F87171]" />
                      <span className="h-1 w-5 bg-[#EAB308] dark:bg-[#FACC15]" />
                      <span className="h-1 w-5 bg-[#2563EB] dark:bg-[#3B82F6]" />
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-foreground">
                      Atelier PDF Reader
                    </h2>
                    <p className="mt-2 max-w-md mx-auto text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      Drop or open a PDF from your computer. The reader toolbar, page thumbnails,
                      and in-document search appear as soon as a file opens.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <Button
                        size="default"
                        onClick={() => void openPickedLocalFile()}
                        className="gap-2 text-xs sm:text-sm"
                      >
                        <FolderOpen className="h-4 w-4" />
                        <span>Open PDF from PC</span>
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="default"
                        className="gap-2 text-xs sm:text-sm bg-background"
                      >
                        <Link to="/documents/upload">
                          <Upload className="h-4 w-4 text-primary" />
                          <span>Import to Vault</span>
                        </Link>
                      </Button>
                    </div>
                  </div>

                  {/* Quick Recent PC Vault Documents */}
                  {(documentsQuery.data ?? []).length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-border pb-2">
                        <h3 className="font-serif text-base font-semibold text-foreground">
                          Saved on This PC
                        </h3>
                        <Link to="/documents" className="text-xs text-primary hover:underline">
                          View All →
                        </Link>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(documentsQuery.data ?? []).slice(0, 6).map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() =>
                              handleSelectLibraryDocument({
                                path: d.storage_path || d.id,
                                name: d.name,
                                subjectId: d.subject_id || undefined,
                              })
                            }
                            className="group text-left rounded-lg border border-border bg-card p-3.5 flex items-center justify-between gap-3 hover:border-primary/60 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-sm text-foreground truncate group-hover:text-primary transition-colors">
                                {d.name}
                              </p>
                              <p className="text-[11px] font-mono text-muted-foreground mt-0.5 tabular-nums">
                                {docKind(d.name).toUpperCase()} · {formatBytes(d.size_bytes)}
                              </p>
                            </div>
                            <FileText className="h-4 w-4 text-primary shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {hasActiveDocument && rightDrawerOpen && (
            <AtelierCompanionDrawer
              activeTab={companionTab}
              onTabChange={setCompanionTab}
              docTitle={activeTitle}
              docKey={activeDocKey}
              currentPage={pageInfo.current}
              totalPages={pageInfo.total}
              extractedPageText={extractedPageText}
              subject={activeSubject}
              selectedLecture={selectedLecture}
              onSelectLecture={(m) => setSelectedLecture(m)}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}

function StoredFileViewer({
  path,
  fallbackUrl,
  name,
  subjectName,
  shareToken,
  allowDownload = true,
  onResolvedUrl,
  onOpenLocalFile,
  onSaveCopyToPc,
  onExtractedPageText,
  onPageChange,
}: {
  path: string;
  fallbackUrl?: string;
  name: string;
  subjectName?: string;
  shareToken?: string;
  allowDownload?: boolean;
  onResolvedUrl?: (url: string) => void;
  onOpenLocalFile?: () => void;
  onSaveCopyToPc?: () => void;
  onExtractedPageText?: (text: string, pageNumber: number) => void;
  onPageChange?: (page: number, totalPages: number) => void;
}) {
  const { user } = useAuth();
  const drive = useGoogleDrive();
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [activeTab, setActiveTab] = useState<"loader" | "scholarly">("loader");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resource = useQuery({
    queryKey: ["document-resource", path, fallbackUrl, name, shareToken],
    queryFn: async () => {
      try {
        const res = await resolveDocumentResource(path, name, shareToken);
        if (res.viewUrl && onResolvedUrl) onResolvedUrl(res.viewUrl);
        return res;
      } catch (err) {
        if (fallbackUrl) {
          const res = await resolveDocumentResource(fallbackUrl, name, shareToken);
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

  if (resource.isLoading) {
    return (
      <div className="p-6">
        <ViewerSpinner label="Preparing your document…" name={name} />
      </div>
    );
  }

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
      <div className="max-w-2xl mx-auto p-6 my-4">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h2 className="font-serif text-xl font-semibold text-foreground">
                {(resource.error as Error | null)?.message?.includes("Reconnect Drive")
                  ? "Google Drive Authorization Required"
                  : "Attach File from PC"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                {(resource.error as Error | null)?.message ??
                  "This file is not stored in this browser's PC vault yet. Attach it directly from your computer to read immediately."}
              </p>
              {(resource.error as Error | null)?.message?.includes("Reconnect Drive") && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    className="gap-2 text-xs"
                    disabled={drive.isLoading}
                    onClick={() =>
                      void drive
                        .connect(user?.email || undefined)
                        .then(() => {
                          toast.success("Google Drive reconnected!");
                          void resource.refetch();
                        })
                        .catch((err) => {
                          toast.error(
                            err instanceof Error ? err.message : "Failed to reconnect Drive",
                          );
                        })
                    }
                  >
                    <Cloud className="h-3.5 w-3.5" />
                    <span>Reconnect Drive Now</span>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="gap-2 text-xs">
                    <Link to="/settings" search={{ tab: "storage" }}>
                      <span>Storage Settings</span>
                    </Link>
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2 border-b pb-3 text-xs">
            <button
              type="button"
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
              type="button"
              onClick={() => setActiveTab("scholarly")}
              className={`font-medium px-3 py-1.5 rounded-md transition-colors ${
                activeTab === "scholarly"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookOpen className="inline-block mr-1.5 h-3.5 w-3.5" /> Study Briefing
            </button>
          </div>

          {activeTab === "loader" ? (
            <div className="mt-4 space-y-4">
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
                  Supports PDF, Word (DOCX), Excel, PowerPoint, Text &amp; Markdown files
                </p>
                <Button size="sm" variant="secondary" className="mt-3 text-xs pointer-events-none">
                  <Upload className="mr-1.5 h-3.5 w-3.5" /> Browse from PC
                </Button>
              </div>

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
                <h3 className="font-serif text-lg font-medium text-foreground">{name}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Reference:{" "}
                  <code className="text-[11px] bg-muted px-1 py-0.5 rounded">{path}</code>
                </p>
                <div className="mt-3 pt-3 border-t grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Status:</span> PC Vault Reference
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Type:</span>{" "}
                    {docKind(path || name).toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button asChild size="sm" variant="outline" className="text-xs">
                  <a href={googleTabUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="mr-1.5 h-3.5 w-3.5" /> Search Web Reference
                  </a>
                </Button>
                <Button size="sm" className="text-xs" onClick={() => fileInputRef.current?.click()}>
                  <FileUp className="mr-1.5 h-3.5 w-3.5" /> Attach File from PC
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
    if (res.blob) {
      void saveBlobDirectlyToPc(res.blob, res.filename || name);
      return;
    }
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
    <DocumentBody
      src={src}
      name={name}
      kind={determinedKind}
      subjectName={subjectName}
      className="h-full rounded-none border-0"
      allowDownload={allowDownload}
      hideEmbeddedNotes
      onOpenLocalFile={onOpenLocalFile}
      onSaveCopyToPc={onSaveCopyToPc || handleDownload}
      onExtractedPageText={onExtractedPageText}
      onPageChange={onPageChange}
    />
  );
}

function LinkViewer({
  url,
  name,
  subjectName,
  allowDownload = true,
  onOpenLocalFile,
  onExtractedPageText,
  onPageChange,
}: {
  url: string;
  name: string;
  subjectName?: string;
  allowDownload?: boolean;
  onOpenLocalFile?: () => void;
  onExtractedPageText?: (text: string, pageNumber: number) => void;
  onPageChange?: (page: number, totalPages: number) => void;
}) {
  const isGDrive = isGoogleDriveUrl(url);
  const preview = embeddablePreviewUrl(url);

  if (isGDrive) {
    return (
      <SecureDocumentViewer
        src={preview || url}
        name={name}
        subjectName={subjectName}
        className="h-full rounded-none border-0"
        allowDownload={allowDownload}
        hideEmbeddedNotes
        fallbackUrl={allowDownload ? url : undefined}
        initialViewMode="embed"
        onOpenLocalFile={onOpenLocalFile}
        onExtractedPageText={onExtractedPageText}
        onPageChange={onPageChange}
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
        subjectName={subjectName}
        docType="pdf"
        className="h-full rounded-none border-0"
        initialViewMode="canvas"
        allowDownload={allowDownload}
        hideEmbeddedNotes
        fallbackUrl={allowDownload ? url : undefined}
        onOpenLocalFile={onOpenLocalFile}
        onExtractedPageText={onExtractedPageText}
        onPageChange={onPageChange}
      />
    );
  }

  if (preview) {
    return (
      <SecureDocumentViewer
        src={preview || url}
        name={name}
        subjectName={subjectName}
        className="h-full rounded-none border-0"
        allowDownload={allowDownload}
        hideEmbeddedNotes
        fallbackUrl={allowDownload ? url : undefined}
        onOpenLocalFile={onOpenLocalFile}
        onExtractedPageText={onExtractedPageText}
        onPageChange={onPageChange}
      />
    );
  }

  if (kind !== "other") {
    return (
      <div className="p-4 bg-background h-full overflow-auto">
        <DocumentBody
          src={url}
          name={name}
          kind={kind}
          subjectName={subjectName}
          allowDownload={allowDownload}
          onOpenLocalFile={onOpenLocalFile}
          onExtractedPageText={onExtractedPageText}
          onPageChange={onPageChange}
        />
      </div>
    );
  }

  const googleTabUrl = googleViewerTabUrl(url, name);

  return (
    <div className="max-w-xl mx-auto p-6 my-6">
      <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-muted-foreground">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10 text-primary mb-3">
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
            className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground"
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
