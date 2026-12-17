import { useState, useEffect } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCreateMaterial } from "@/lib/atheneum";
import { uploadDocument } from "@/lib/documents";
import { isViewableDocumentName } from "@/lib/viewer";
import { isGoogleDriveUrl, parseYouTubeUrl, fetchYouTubeMetadata } from "@/lib/youtube";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Mode = "youtube" | "document" | "upload";

export function AddMaterialDialog({
  subjectId,
  trigger,
}: {
  subjectId: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("youtube");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [detectedChannel, setDetectedChannel] = useState<string | null>(null);
  const create = useCreateMaterial(subjectId);

  // Auto-detect YouTube metadata when a valid YouTube URL is typed/pasted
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
        if (active && meta && meta.title) {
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const cleanUrl = url.trim();
    const cleanTitle = title.trim();

    try {
      if (mode === "upload") {
        if (!file) {
          toast.error("Choose a study file first.");
          return;
        }
        if (!isViewableDocumentName(file.name)) {
          toast.error(
            "Unsupported file type. Please upload a PDF, Word, PowerPoint, Excel, or Text document.",
          );
          return;
        }
        setUploading(true);
        const [doc] = await uploadDocument(file, { subjectId });
        if (!doc) throw new Error("Upload failed to produce a document record.");
        await create.mutateAsync({
          kind: "document",
          title: cleanTitle || file.name,
          url: doc.id,
          youtube_id: null,
          playlist_id: null,
        });
      } else if (mode === "youtube") {
        if (!cleanUrl || !cleanTitle) return;
        const parsed = parseYouTubeUrl(cleanUrl);
        if (!parsed) {
          toast.error("That does not look like a YouTube video or playlist link.");
          return;
        }
        await create.mutateAsync({
          kind: parsed.kind,
          title: cleanTitle,
          url: cleanUrl,
          youtube_id: parsed.videoId,
          playlist_id: parsed.playlistId,
        });
      } else {
        if (!cleanUrl || !cleanTitle) return;
        if (!isGoogleDriveUrl(cleanUrl)) {
          toast.error("Please provide a Google Drive, Docs, or web document link.");
          return;
        }
        await create.mutateAsync({
          kind: "document",
          title: cleanTitle,
          url: cleanUrl,
          youtube_id: null,
          playlist_id: null,
        });
      }
      toast.success("Material added");
      setTitle("");
      setUrl("");
      setFile(null);
      setDetectedChannel(null);
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add material");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">Add material</DialogTitle>
          <DialogDescription>
            Add a YouTube lecture or playlist, a Google Drive link, or upload a PDF, Word,
            PowerPoint, Excel, or Text file to read inside Atheneum.
          </DialogDescription>
        </DialogHeader>
        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList className="w-full">
            <TabsTrigger value="youtube" className="flex-1">
              YouTube
            </TabsTrigger>
            <TabsTrigger value="document" className="flex-1">
              Drive link
            </TabsTrigger>
            <TabsTrigger value="upload" className="flex-1">
              Upload file
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <form onSubmit={submit} className="space-y-4 pt-2">
          {mode === "youtube" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="material-url">YouTube video or playlist link</Label>
                {fetchingMeta && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground animate-pulse">
                    <Loader2 className="h-3 w-3 animate-spin text-primary" /> Auto-detecting info…
                  </span>
                )}
              </div>
              <Input
                id="material-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=… or /playlist?list=…"
                required
              />
            </div>
          ) : mode === "document" ? (
            <div className="space-y-2">
              <Label htmlFor="material-url">Document link</Label>
              <Input
                id="material-url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://drive.google.com/file/d/…"
                required
              />
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="material-title">Title</Label>
              {detectedChannel && (
                <span className="text-[11px] text-muted-foreground">
                  Channel: <strong className="text-foreground">{detectedChannel}</strong>
                </span>
              )}
            </div>
            <Input
              id="material-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === "youtube"
                  ? "Lecture title (auto-detected when pasting link)"
                  : mode === "upload"
                    ? "Optional — defaults to the file name"
                    : "Seminar reading list"
              }
              required={mode !== "upload"}
            />
          </div>

          {mode === "upload" && (
            <div className="space-y-2">
              <Label htmlFor="material-file">Document file (PDF, DOCX, PPTX, XLSX, TXT, CSV)</Label>
              <Input
                id="material-file"
                type="file"
                accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,text/csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
              <p className="text-xs text-muted-foreground">
                Uploaded seamlessly to your personal Google Drive <strong>Atheneum Vault</strong>{" "}
                and readable directly in the built-in Atheneum viewer.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="submit" disabled={create.isPending || uploading}>
              {uploading
                ? "Uploading to your Drive…"
                : create.isPending
                  ? "Adding…"
                  : "Add material"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
