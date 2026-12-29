import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import { useAddBookChapter, useCreateMaterial } from "@/lib/atheneum";
import { uploadDocument, validateDocumentFile } from "@/lib/documents";
import { isGoogleDriveUrl, parseYouTubeUrl, fetchYouTubeMetadata } from "@/lib/youtube";
import { FileText, Link2, Loader2, PlayCircle, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Mode = "upload" | "youtube" | "document";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AddMaterialDialog({
  subjectId,
  bookId,
  bookTitle,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onAdded,
}: {
  subjectId: string;
  bookId?: string;
  bookTitle?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onAdded?: (id: string) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? setControlledOpen || (() => {}) : setInternalOpen;

  const isChapterMode = Boolean(bookId);

  const [mode, setMode] = useState<Mode>("upload");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [detectedChannel, setDetectedChannel] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    file?: string;
    url?: string;
    title?: string;
  }>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createBook = useCreateMaterial(subjectId);
  const addChapter = useAddBookChapter();
  const isPending = createBook.isPending || addChapter.isPending || uploading;

  const isDirty = Boolean(open && (file || url.trim() || title.trim()));
  useUnsavedChangesWarning(isDirty && !isPending);

  // Auto-detect YouTube metadata when a valid YouTube URL is pasted
  useEffect(() => {
    if (mode !== "youtube") return;
    const clean = url.trim();
    if (!clean) {
      setDetectedChannel(null);
      return;
    }

    const parsed = parseYouTubeUrl(clean);
    if (!parsed) return;

    let active = true;
    const timer = setTimeout(async () => {
      setFetchingMeta(true);
      try {
        const meta = await fetchYouTubeMetadata(clean);
        if (active && meta?.title) {
          setTitle((prev) => (prev.trim() === "" ? meta.title : prev));
          setDetectedChannel(meta.channelTitle || null);
        }
      } catch {
        // silent fallback
      } finally {
        if (active) setFetchingMeta(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [url, mode]);

  const handleSelectFile = (selected: File | null) => {
    if (!selected) return;
    const check = validateDocumentFile(selected);
    if (!check.valid) {
      const msg = check.error || "Please choose a supported PDF, document, or image file.";
      setFieldErrors((prev) => ({ ...prev, file: msg }));
      toast.error(msg);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, file: undefined }));
    setFile(selected);
    if (!title.trim()) {
      setTitle(selected.name.replace(/\.[^.]+$/, ""));
    }
  };

  const resetForm = () => {
    setTitle("");
    setUrl("");
    setFile(null);
    setDetectedChannel(null);
    setIsDragOver(false);
    setFieldErrors({});
    setConfirmDiscard(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !isPending) {
      setConfirmDiscard(true);
      return;
    }
    setOpen(next);
    if (!next) resetForm();
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const cleanUrl = url.trim();
    const cleanTitle = title.trim();

    if (mode === "upload") {
      if (!file) {
        setFieldErrors({ file: "Please choose or drop a study file first." });
        return;
      }
      setFieldErrors({});
      try {
        setUploading(true);
        const [doc] = await uploadDocument(file, { subjectId });
        if (!doc) throw new Error("Could not store file in local vault.");

        if (isChapterMode && bookId) {
          const ch = await addChapter.mutateAsync({
            bookId,
            kind: "document",
            title: cleanTitle || file.name,
            url: doc.id,
            youtube_id: null,
            playlist_id: null,
          });
          toast.success("Chapter added inside book");
          onAdded?.(ch.id);
        } else {
          const mat = await createBook.mutateAsync({
            kind: "document",
            title: cleanTitle || file.name,
            url: doc.id,
            youtube_id: null,
            playlist_id: null,
          });
          toast.success("Book placed on shelf");
          onAdded?.(mat.id);
        }
        resetForm();
        setOpen(false);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : isChapterMode
              ? "Could not add chapter"
              : "Could not add book",
        );
      } finally {
        setUploading(false);
      }
      return;
    }

    if (mode === "youtube") {
      const nextErrors: { url?: string; title?: string } = {};
      const parsed = cleanUrl ? parseYouTubeUrl(cleanUrl) : null;
      if (!cleanUrl) {
        nextErrors.url = "Please paste a YouTube video or playlist URL.";
      } else if (!parsed) {
        nextErrors.url = "That does not look like a valid YouTube video or playlist link.";
      }
      if (!cleanTitle) {
        nextErrors.title = `Please enter a ${isChapterMode ? "chapter" : "book"} title.`;
      }
      if (nextErrors.url || nextErrors.title || !parsed) {
        setFieldErrors(nextErrors);
        document.getElementById(nextErrors.url ? "material-url" : "material-title")?.focus();
        return;
      }
      setFieldErrors({});
      try {
        if (isChapterMode && bookId) {
          const ch = await addChapter.mutateAsync({
            bookId,
            kind: parsed.kind,
            title: cleanTitle,
            url: cleanUrl,
            youtube_id: parsed.videoId,
            playlist_id: parsed.playlistId,
          });
          toast.success("Lecture chapter added inside book");
          onAdded?.(ch.id);
        } else {
          const mat = await createBook.mutateAsync({
            kind: parsed.kind,
            title: cleanTitle,
            url: cleanUrl,
            youtube_id: parsed.videoId,
            playlist_id: parsed.playlistId,
          });
          toast.success(
            parsed.kind === "playlist" ? "Playlist book placed on shelf" : "Lecture book shelved",
          );
          onAdded?.(mat.id);
        }
        resetForm();
        setOpen(false);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : isChapterMode
              ? "Could not add chapter"
              : "Could not add book",
        );
      }
      return;
    }

    // mode === "document"
    const nextErrors: { url?: string; title?: string } = {};
    const isHttp = cleanUrl.startsWith("http://") || cleanUrl.startsWith("https://");
    if (!cleanUrl) {
      nextErrors.url = "Please paste a reading or document URL.";
    } else if (!isChapterMode && !isGoogleDriveUrl(cleanUrl) && !isHttp) {
      nextErrors.url = "Please enter a valid Google Drive, Docs, or web URL (https://…).";
    } else if (isChapterMode && !isHttp) {
      nextErrors.url = "Please enter a valid http:// or https:// link.";
    }
    if (!cleanTitle) {
      nextErrors.title = `Please enter a ${isChapterMode ? "chapter" : "book"} title.`;
    }
    if (nextErrors.url || nextErrors.title) {
      setFieldErrors(nextErrors);
      document.getElementById(nextErrors.url ? "material-url" : "material-title")?.focus();
      return;
    }
    setFieldErrors({});

    try {
      if (isChapterMode && bookId) {
        const ch = await addChapter.mutateAsync({
          bookId,
          kind: isGoogleDriveUrl(cleanUrl) ? "document" : "link",
          title: cleanTitle,
          url: cleanUrl,
          youtube_id: null,
          playlist_id: null,
        });
        toast.success("Reading link added as chapter");
        onAdded?.(ch.id);
      } else {
        const mat = await createBook.mutateAsync({
          kind: "document",
          title: cleanTitle,
          url: cleanUrl,
          youtube_id: null,
          playlist_id: null,
        });
        toast.success("Reading book placed on shelf");
        onAdded?.(mat.id);
      }
      resetForm();
      setOpen(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : isChapterMode
            ? "Could not add chapter"
            : "Could not add book",
      );
    }
  }

  const SOURCE_OPTIONS: Array<{
    id: Mode;
    label: string;
    hint: string;
    icon: typeof Upload;
  }> = [
    { id: "upload", label: "PDF / File", hint: "Word, slides, notes", icon: Upload },
    { id: "youtube", label: "Playlist / Video", hint: "YouTube link", icon: PlayCircle },
    { id: "document", label: "Link", hint: "Drive or web doc", icon: Link2 },
  ];

  const disabledReason = uploading
    ? "Uploading file to local vault…"
    : isPending
      ? "Saving material…"
      : mode === "upload" && !file
        ? "Select or drop a study file above first"
        : undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-lg p-4 sm:p-6">
        <DialogHeader className="space-y-1 pr-8">
          <DialogTitle className="font-serif text-xl sm:text-2xl font-semibold">
            {isChapterMode ? "Add a Chapter" : "Add a Book to Shelf"}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            {isChapterMode
              ? `Attach another PDF, lecture, or reading link inside “${bookTitle || "this book"}”.`
              : "Bind a PDF, YouTube playlist, or reading link as a hardcover book on this shelf. You can add extra chapters inside it anytime."}
          </DialogDescription>
        </DialogHeader>

        {/* Clean 3-Card Source Picker */}
        <div className="grid grid-cols-1 xs:grid-cols-3 sm:grid-cols-3 gap-2 sm:gap-2.5 pt-1">
          {SOURCE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMode(opt.id);
                  setFieldErrors({});
                }}
                className={cn(
                  "min-w-0 rounded-lg border px-2.5 py-2.5 sm:px-3 sm:py-3 text-left transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-primary/8 text-foreground"
                    : "border-border bg-card hover:border-primary/40 text-muted-foreground",
                )}
              >
                <Icon className={cn("h-4 w-4 mb-1", active ? "text-primary" : "")} />
                <span className="block text-xs font-semibold text-foreground truncate">
                  {opt.label}
                </span>
                <span className="block text-[10px] text-muted-foreground mt-0.5 truncate">
                  {opt.hint}
                </span>
              </button>
            );
          })}
        </div>

        <form noValidate onSubmit={submit} className="space-y-4 pt-1">
          {confirmDiscard && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
            >
              <span className="font-medium">Discard your unsaved material details?</span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDiscard(false)}
                  className="h-7 px-2 text-xs"
                >
                  Keep editing
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    resetForm();
                    setOpen(false);
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  Discard
                </Button>
              </div>
            </div>
          )}

          {mode === "upload" ? (
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                id={isChapterMode ? "chapter-file-input" : "book-file-input"}
                type="file"
                className="sr-only"
                accept=".pdf,.docx,.doc,.rtf,.odt,.pptx,.ppt,.odp,.xlsx,.xls,.ods,.csv,.tsv,.txt,.md,.markdown,.json,image/*,application/pdf"
                onChange={(e) => {
                  handleSelectFile(e.target.files?.[0] ?? null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              />

              {file ? (
                <div className="flex items-center gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-card border border-border text-primary">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground truncate">{file.name}</p>
                    <p className="text-[11px] font-mono text-muted-foreground">
                      {formatFileSize(file.size)} · Ready to bind
                    </p>
                  </div>
                  <ActionTooltip label="Remove selected file">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                      onClick={() => {
                        setFile(null);
                        setFieldErrors((p) => ({ ...p, file: undefined }));
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      aria-label="Remove selected file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </ActionTooltip>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                  }}
                  onDragLeave={() => setIsDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  aria-describedby={fieldErrors.file ? "material-file-error" : undefined}
                  className={cn(
                    "rounded-xl border-2 border-dashed p-5 sm:p-7 text-center transition-colors cursor-pointer",
                    fieldErrors.file
                      ? "border-destructive bg-destructive/5"
                      : isDragOver
                        ? "border-primary bg-primary/8"
                        : "border-border hover:border-primary/50 bg-background/60",
                  )}
                >
                  <Upload className="mx-auto h-6 w-6 text-primary mb-2" />
                  <p className="text-sm font-medium text-foreground">
                    Click to choose a file or drag it here
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    PDF, Word, PowerPoint, Excel, or Text · Stored on your PC
                  </p>
                </div>
              )}

              {fieldErrors.file && (
                <p
                  id="material-file-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.file}
                </p>
              )}
            </div>
          ) : mode === "youtube" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="material-url" className="text-xs font-medium">
                  YouTube playlist or video link
                </Label>
                {fetchingMeta && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin text-primary" /> Detecting title…
                  </span>
                )}
              </div>
              <Input
                id="material-url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (fieldErrors.url) setFieldErrors((p) => ({ ...p, url: undefined }));
                }}
                placeholder="https://www.youtube.com/playlist?list=…"
                aria-invalid={Boolean(fieldErrors.url)}
                aria-describedby={fieldErrors.url ? "material-url-error" : undefined}
                className={cn(
                  "h-10 text-sm",
                  fieldErrors.url && "border-destructive focus-visible:ring-destructive",
                )}
              />
              {fieldErrors.url && (
                <p
                  id="material-url-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.url}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="material-url" className="text-xs font-medium">
                Reading or document link
              </Label>
              <Input
                id="material-url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (fieldErrors.url) setFieldErrors((p) => ({ ...p, url: undefined }));
                }}
                placeholder="https://drive.google.com/file/d/…"
                aria-invalid={Boolean(fieldErrors.url)}
                aria-describedby={fieldErrors.url ? "material-url-error" : undefined}
                className={cn(
                  "h-10 text-sm",
                  fieldErrors.url && "border-destructive focus-visible:ring-destructive",
                )}
              />
              {fieldErrors.url && (
                <p
                  id="material-url-error"
                  role="alert"
                  className="text-xs font-medium text-destructive"
                >
                  {fieldErrors.url}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="material-title" className="text-xs font-medium">
                {isChapterMode ? "Chapter Title" : "Book Title"}
              </Label>
              {detectedChannel && (
                <span className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                  {detectedChannel}
                </span>
              )}
            </div>
            <Input
              id="material-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined }));
              }}
              placeholder={
                mode === "upload"
                  ? "Optional — uses the file name"
                  : mode === "youtube"
                    ? "Auto-fills when you paste a link"
                    : isChapterMode
                      ? "e.g. Week 2 Seminar Reading"
                      : "e.g. Linear Algebra Textbook"
              }
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "material-title-error" : undefined}
              className={cn(
                "h-10 text-sm",
                fieldErrors.title && "border-destructive focus-visible:ring-destructive",
              )}
            />
            {fieldErrors.title && (
              <p
                id="material-title-error"
                role="alert"
                className="text-xs font-medium text-destructive"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          {mode === "upload" && !file && !fieldErrors.file && (
            <p id="add-material-hint" className="text-[11px] text-muted-foreground">
              Choose or drop a file above to enable submission.
            </p>
          )}

          <DialogFooter className="pt-2 gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={isPending}
              title={isPending ? "Saving material…" : undefined}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending || (mode === "upload" && !file)}
              title={disabledReason}
              aria-describedby={mode === "upload" && !file ? "add-material-hint" : undefined}
              className="px-5 cursor-pointer disabled:cursor-not-allowed"
            >
              {uploading
                ? "Saving…"
                : isPending
                  ? isChapterMode
                    ? "Adding…"
                    : "Shelving…"
                  : isChapterMode
                    ? "Add Chapter"
                    : "Place Book on Shelf"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
