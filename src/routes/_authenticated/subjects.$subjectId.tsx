import { useState, useEffect, useMemo } from "react";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { AddMaterialDialog } from "@/components/AddMaterialDialog";
import { EditSubjectDialog } from "@/components/EditSubjectDialog";
import { LibraryBookshelf } from "@/components/LibraryBookshelf";
import { OpenBookSpread } from "@/components/OpenBookSpread";
import { BrassShelfPlaque } from "@/components/RealWoodShelf";
import { SubjectDeskBackdrop } from "@/components/SubjectDeskBackdrop";
import { SubjectDeskStage } from "@/components/SubjectDeskStage";
import { ShareDialog } from "@/components/ShareDialog";
import { BackButton } from "@/components/BackButton";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InlineEdit } from "@/components/InlineEdit";
import {
  type Material,
  type Subject,
  subjectProgress,
  useCreateMaterial,
  useDeleteMaterial,
  useDeleteSubject,
  useMaterials,
  useSubject,
  useUpdateMaterial,
  useUpdateSubject,
} from "@/lib/atheneum";
import { applyPrivateUserStateToMaterials } from "@/lib/userPrivateState";
import { uploadDocument } from "@/lib/documents";
import { storagePathFromUrl } from "@/lib/viewer";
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
import { inferSubjectCategory } from "@/lib/subjectCategories";
import {
  getPublishedSubjectMeta,
  getRetrievedSubject,
  isSubjectRetrieved,
  lookupSharedSubject,
  evaluateUserSubjectAccess,
  recordRecentAccess,
  addRetrievedSubject,
  recordCollaboratorAccess,
  getSubjectCollaborators,
  type SharedSubjectRecord,
} from "@/lib/sharedLibrary";
import { verifyShareLinkAccess } from "@/lib/shares";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import {
  Plus,
  Loader2,
  Pencil,
  Trash2,
  Share2,
  Users,
  UserX,
  ArrowUpDown,
  BookOpen,
  Monitor,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ShelfFilter = "all" | "pdfs" | "playlists";
type BookSortMode = "curated" | "title" | "recent";

interface SubjectRouteSearchParams {
  shared?: string;
  token?: string;
  code?: string;
  pack?: string;
  book?: string;
  chapter?: string;
}

export const Route = createFileRoute("/_authenticated/subjects/$subjectId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): SubjectRouteSearchParams => {
    return {
      shared: typeof search.shared === "string" ? search.shared : undefined,
      token: typeof search.token === "string" ? search.token : undefined,
      code: typeof search.code === "string" ? search.code : undefined,
      pack: typeof search.pack === "string" ? search.pack : undefined,
      book: typeof search.book === "string" ? search.book : undefined,
      chapter: typeof search.chapter === "string" ? search.chapter : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: "Subject Shelf — Kamimo" },
      {
        name: "description",
        content:
          "Browse PDFs and YouTube playlists standing as hardcover books on your wooden subject shelf, and open any book into a two-page chapter spread.",
      },
      { property: "og:title", content: "Subject Shelf — Kamimo" },
      {
        property: "og:description",
        content: "Real wooden subject shelves with hardcover books and chapters inside.",
      },
    ],
  }),
  component: SubjectShelfDetail,
});

function SubjectShelfDetail() {
  const { subjectId } = Route.useParams();
  const searchParams = useSearch({ from: "/_authenticated/subjects/$subjectId" });
  const navigate = useNavigate();
  const { user } = useAuth();
  const { displayName, email } = useUserProfile();

  const dbSubject = useSubject(subjectId);
  const dbMaterials = useMaterials(subjectId);
  const updateSubject = useUpdateSubject();
  const removeSubject = useDeleteSubject();
  const createBook = useCreateMaterial(subjectId);
  const updateMaterial = useUpdateMaterial();
  const deleteMaterial = useDeleteMaterial();

  const [editSubjectOpen, setEditSubjectOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [addBookOpen, setAddBookOpen] = useState(false);
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>("all");
  const [bookSort, setBookSort] = useState<BookSortMode>("curated");
  const [shelfViewMode, setShelfViewMode] = useState<"desk" | "shelf">("desk");
  const [activeBookId, setActiveBookId] = useState<string | null>(
    searchParams.book || searchParams.chapter || null,
  );
  const [isDragOverDropzone, setIsDragOverDropzone] = useState(false);
  const [isUploadingDropped, setIsUploadingDropped] = useState(false);

  const retrievedRecord = useMemo(() => getRetrievedSubject(subjectId), [subjectId]);
  const publishedRecord = useMemo(() => getPublishedSubjectMeta(subjectId), [subjectId]);
  const [fetchedSharedRecord, setFetchedSharedRecord] = useState<SharedSubjectRecord | null>(null);
  const [isFetchingShared, setIsFetchingShared] = useState(false);
  const [shareLinkError, setShareLinkError] = useState<string | null>(null);

  // Sync URL book/chapter param when navigating from bookmarks or command palette
  useEffect(() => {
    const target = searchParams.book || searchParams.chapter;
    if (target) {
      setActiveBookId(target);
    }
  }, [searchParams.book, searchParams.chapter]);

  // Resolve shared subject record locally (or from portable ?pack= payload) and check token revocation
  useEffect(() => {
    if (!subjectId) return;
    const isOwnerLocally =
      Boolean(dbSubject.data) && (!user?.id || dbSubject.data?.user_id === user.id);

    if (!isOwnerLocally && searchParams.token) {
      const check = verifyShareLinkAccess("subject", subjectId, searchParams.token, [
        searchParams.code || "",
      ]);
      if (!check.valid) {
        setShareLinkError(
          check.reason === "expired"
            ? "This share link has expired."
            : "This share link has been revoked by the owner.",
        );
        return;
      }
    }

    setShareLinkError(null);
    if (dbSubject.data && isOwnerLocally) return;

    let cancelled = false;
    setIsFetchingShared(true);

    const lookupTarget =
      typeof window !== "undefined" &&
      (searchParams.pack || searchParams.code || searchParams.token)
        ? window.location.href
        : subjectId;

    lookupSharedSubject(lookupTarget)
      .then((rec) => {
        if (cancelled) return;
        if (rec) {
          setFetchedSharedRecord(rec);
          addRetrievedSubject(rec);
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof Error) {
          setShareLinkError(err.message);
        }
      })
      .finally(() => {
        if (!cancelled) setIsFetchingShared(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    subjectId,
    searchParams.token,
    searchParams.code,
    searchParams.pack,
    dbSubject.data,
    user?.id,
  ]);

  const sharedCandidate = fetchedSharedRecord || retrievedRecord || publishedRecord;

  const accessEvaluation = useMemo(() => {
    if (dbSubject.data && (!user?.id || dbSubject.data.user_id === user.id || !sharedCandidate)) {
      return {
        isOwner: true,
        hasAccess: true,
        isRevoked: false,
        role: "editor" as const,
        isReadOnly: false,
      };
    }
    if (sharedCandidate) {
      const evaluated = evaluateUserSubjectAccess(sharedCandidate, {
        id: user?.id,
        email: user?.email || email,
        displayName,
      });
      if (!evaluated.isOwner && !evaluated.isRevoked && !evaluated.hasAccess) {
        return {
          isOwner: false,
          hasAccess: true,
          isRevoked: false,
          role: sharedCandidate.defaultAccessRole || ("viewer" as const),
          isReadOnly: (sharedCandidate.defaultAccessRole || "viewer") === "viewer",
        };
      }
      return evaluated;
    }
    return {
      isOwner: Boolean(dbSubject.data),
      hasAccess: Boolean(dbSubject.data),
      isRevoked: false,
      role: "viewer" as const,
      isReadOnly: !dbSubject.data,
    };
  }, [dbSubject.data, sharedCandidate, user?.id, user?.email, email, displayName]);

  const activeSubject: Subject | null = useMemo(() => {
    if (accessEvaluation.isRevoked && !accessEvaluation.isOwner) return null;
    if (dbSubject.data) return dbSubject.data;
    if (sharedCandidate) {
      return {
        id: sharedCandidate.id,
        user_id: sharedCandidate.ownerId,
        name: sharedCandidate.name,
        description: sharedCandidate.description,
        color: sharedCandidate.color,
        created_at: sharedCandidate.sharedAt,
      };
    }
    return null;
  }, [dbSubject.data, sharedCandidate, accessEvaluation.isRevoked, accessEvaluation.isOwner]);

  const isReceiver = useMemo(() => {
    if (dbSubject.data && accessEvaluation.isOwner) return false;
    if (searchParams.shared === "1" || Boolean(searchParams.token)) return true;
    if (isSubjectRetrieved(subjectId)) return true;
    if (fetchedSharedRecord) return true;
    if (activeSubject && user?.id && activeSubject.user_id !== user.id) return true;
    return false;
  }, [
    dbSubject.data,
    accessEvaluation.isOwner,
    searchParams.shared,
    searchParams.token,
    subjectId,
    fetchedSharedRecord,
    activeSubject,
    user?.id,
  ]);

  const collaboratorsCount = useMemo(() => {
    if (!subjectId) return 0;
    return getSubjectCollaborators(subjectId).filter((c) => c.status !== "revoked").length;
  }, [subjectId]);

  useEffect(() => {
    if (isReceiver && subjectId && (user?.id || user?.email || displayName)) {
      recordCollaboratorAccess(subjectId, {
        userId: user?.id,
        userName: displayName || user?.email?.split("@")[0] || "Peer Scholar",
        userEmail: user?.email || email,
      });
    }
  }, [isReceiver, subjectId, user?.id, user?.email, email, displayName]);

  const isReadOnly =
    accessEvaluation.isReadOnly || (isReceiver && accessEvaluation.role === "viewer");

  const ownerName = useMemo(() => {
    if (fetchedSharedRecord?.ownerName) return fetchedSharedRecord.ownerName;
    if (retrievedRecord?.ownerName) return retrievedRecord.ownerName;
    if (publishedRecord?.ownerName) return publishedRecord.ownerName;
    return displayName || "Scholar";
  }, [fetchedSharedRecord, retrievedRecord, publishedRecord, displayName]);

  const books = useMemo(() => {
    if (dbMaterials.data && dbMaterials.data.length > 0) return dbMaterials.data;
    const shared = retrievedRecord || fetchedSharedRecord || publishedRecord;
    if (shared?.materials && shared.materials.length > 0) {
      return applyPrivateUserStateToMaterials(shared.materials, user?.id);
    }
    return dbMaterials.data ?? [];
  }, [dbMaterials.data, retrievedRecord, fetchedSharedRecord, publishedRecord, user?.id]);

  useEffect(() => {
    if (activeSubject) {
      recordRecentAccess({
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        subjectColor: activeSubject.color,
      });
    }
  }, [activeSubject]);

  const sortedBooks = useMemo(() => {
    if (bookSort === "title") {
      return [...books].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }
    if (bookSort === "recent") {
      return [...books].sort((a, b) => {
        const tA = new Date(a.updated_at || a.created_at || 0).getTime();
        const tB = new Date(b.updated_at || b.created_at || 0).getTime();
        return tB - tA;
      });
    }
    return books;
  }, [books, bookSort]);

  const filteredBooks = useMemo(() => {
    if (shelfFilter === "pdfs") return sortedBooks.filter((m) => m.kind === "document");
    if (shelfFilter === "playlists") {
      return sortedBooks.filter(
        (m) =>
          m.kind === "video" ||
          m.kind === "playlist" ||
          Boolean(m.playlist_id) ||
          Boolean(m.youtube_id),
      );
    }
    return sortedBooks;
  }, [sortedBooks, shelfFilter]);

  const activeBook = useMemo(() => {
    if (!activeBookId) return null;
    return sortedBooks.find((m) => m.id === activeBookId) || null;
  }, [sortedBooks, activeBookId]);

  const activeBookIndex = activeBook ? sortedBooks.findIndex((m) => m.id === activeBook.id) : -1;

  const progress = subjectProgress(books);
  const totalChapters = books.reduce((sum, b) => sum + 1 + (b.chapters?.length ?? 0), 0);
  const category = inferSubjectCategory(activeSubject?.name || "", activeSubject?.description);

  const isDirectDocumentBook = (book: Material) =>
    book.kind === "document" && !book.playlist_id && !book.youtube_id;

  const navigateToDocumentViewer = (book: Material, replace = false) => {
    const rawUrl = (book.url || "").trim();
    const isDirectWebUrl =
      rawUrl.startsWith("http://") ||
      rawUrl.startsWith("https://") ||
      rawUrl.startsWith("blob:") ||
      rawUrl.startsWith("data:");
    const storedPath = !isDirectWebUrl
      ? storagePathFromUrl(rawUrl) || rawUrl || undefined
      : undefined;
    void navigate({
      to: "/viewer",
      search: {
        path: storedPath,
        url: isDirectWebUrl ? rawUrl : undefined,
        name: book.title || "Document",
        subjectId,
        token: searchParams.token,
      },
      replace,
    });
  };

  // If a document book was deep-linked via ?book= or ?chapter=, open it straight in the full PDF viewer
  useEffect(() => {
    if (!activeBook) return;
    if (isDirectDocumentBook(activeBook)) {
      setActiveBookId(null);
      navigateToDocumentViewer(activeBook, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBook?.id]);

  const openBook = (book: Material) => {
    if (activeSubject) {
      recordRecentAccess({
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        subjectColor: activeSubject.color,
        materialId: book.id,
      });
    }
    if (isDirectDocumentBook(book)) {
      navigateToDocumentViewer(book);
      return;
    }
    setActiveBookId(book.id);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Drag-and-drop external PDFs/files directly onto this subject shelf as new hardcover books
  const handleFileDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverDropzone(false);
    if (isReadOnly) {
      toast.error("Shared read-only shelves cannot be modified.");
      return;
    }

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    setIsUploadingDropped(true);
    toast.loading(
      `Binding ${droppedFiles.length} ${droppedFiles.length === 1 ? "book" : "books"} onto shelf…`,
      { id: "drop-book-upload" },
    );

    try {
      let added = 0;
      let skipped = 0;
      for (const file of droppedFiles) {
        try {
          const [doc] = await uploadDocument(file, { subjectId });
          if (doc) {
            await createBook.mutateAsync({
              kind: "document",
              title: file.name.replace(/\.[^.]+$/, ""),
              url: doc.id,
              youtube_id: null,
              playlist_id: null,
            });
            added++;
          }
        } catch (fileErr) {
          skipped++;
          toast.error(fileErr instanceof Error ? fileErr.message : `Could not add ${file.name}`);
        }
      }
      if (added > 0) {
        toast.success(
          `Placed ${added} ${added === 1 ? "book" : "books"} on “${activeSubject?.name || "shelf"}”${skipped > 0 ? ` (${skipped} skipped)` : ""}.`,
          { id: "drop-book-upload" },
        );
      } else {
        toast.dismiss("drop-book-upload");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save dropped files", {
        id: "drop-book-upload",
      });
    } finally {
      setIsUploadingDropped(false);
    }
  };

  if ((dbSubject.isLoading || isFetchingShared) && !activeSubject) {
    return (
      <AppShell>
        <Skeleton className="h-44 w-full rounded-xl" />
      </AppShell>
    );
  }

  if ((accessEvaluation.isRevoked || shareLinkError) && !accessEvaluation.isOwner) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto my-12 rounded-xl border border-destructive/30 bg-card p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
            <UserX className="h-6 w-6" />
          </div>
          <h2 className="font-serif text-xl font-semibold text-foreground">
            {shareLinkError ? "Share Link Unavailable" : "Access Revoked"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {shareLinkError ||
              `The owner of this shared shelf (${ownerName}) has restricted your access.`}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild variant="outline">
              <Link to="/shared">Back to Shared Library</Link>
            </Button>
            <Button asChild>
              <Link to="/dashboard">Back to Library Vault</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!activeSubject) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto my-16 text-center space-y-4">
          <h1 className="font-serif text-3xl font-semibold">Shelf not found</h1>
          <p className="text-sm text-muted-foreground">
            This subject shelf may have been removed or the share link expired.
          </p>
          <Button asChild className="mt-2">
            <Link to="/dashboard">Back to Library Vault</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const pdfBooksCount = sortedBooks.filter((m) => m.kind === "document").length;
  const playlistBooksCount = sortedBooks.filter(
    (m) =>
      m.kind === "video" ||
      m.kind === "playlist" ||
      Boolean(m.playlist_id) ||
      Boolean(m.youtube_id),
  ).length;

  const isActiveVideoBook = Boolean(
    activeBook &&
    (activeBook.kind === "playlist" ||
      activeBook.kind === "video" ||
      Boolean(activeBook.playlist_id) ||
      Boolean(activeBook.youtube_id)),
  );
  const isFullDeskView = !activeBook && shelfViewMode === "desk";
  const isFullbleedPage = isFullDeskView || isActiveVideoBook;
  const parentBackTo = isReceiver ? "/shared" : "/dashboard";
  const parentBackLabel = isReceiver ? "Back to Shared Library" : "Back to Library Vault";

  const sharedActionControls = (
    <div className="flex flex-wrap items-center gap-2 shrink-0">
      {/* Desk vs. Wood Shelf switcher */}
      <div className="flex items-center gap-1 rounded-[7px] border border-white/15 bg-black/45 p-0.5 backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setShelfViewMode("desk")}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-[5px] px-2.5 text-[10px] transition-all cursor-pointer",
            shelfViewMode === "desk"
              ? "comic-caption-box-subtle text-[#120e08]"
              : "text-white/75 hover:text-white hover:bg-white/10",
          )}
        >
          <Monitor className="h-3 w-3" />
          <span>Desk</span>
        </button>
        <button
          type="button"
          onClick={() => setShelfViewMode("shelf")}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-[5px] px-2.5 text-[10px] transition-all cursor-pointer",
            shelfViewMode === "shelf"
              ? "comic-caption-box-subtle text-[#120e08]"
              : "text-white/75 hover:text-white hover:bg-white/10",
          )}
        >
          <BookOpen className="h-3 w-3" />
          <span>Shelf</span>
        </button>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={() => setShareDialogOpen(true)}
        className="h-8 gap-1.5 text-[11px] border-white/20 bg-black/40 text-white hover:bg-white/20 cursor-pointer backdrop-blur-xs"
      >
        <Share2 className="h-3.5 w-3.5 text-[#67e8f9]" />
        <span className="hidden sm:inline">Share</span>
      </Button>

      {!isReadOnly && (
        <>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditSubjectOpen(true)}
            className="h-8 gap-1.5 text-[11px] border-white/20 bg-black/40 text-white hover:bg-white/20 cursor-pointer backdrop-blur-xs"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Plaque</span>
          </Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-[11px] border-red-400/35 bg-red-500/20 text-red-200 hover:bg-red-500/35 hover:text-white cursor-pointer backdrop-blur-xs"
                aria-label="Remove shelf"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove “{activeSubject.name}” shelf?</AlertDialogTitle>
                <AlertDialogDescription>
                  This permanently removes this shelf and all {books.length}{" "}
                  {books.length === 1 ? "book" : "books"} inside it.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={async () => {
                    try {
                      await removeSubject.mutateAsync(subjectId);
                      toast.success("Shelf removed from library");
                      void navigate({ to: "/dashboard" });
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed to remove shelf");
                    }
                  }}
                >
                  Remove shelf
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <button
            type="button"
            onClick={() => setAddBookOpen(true)}
            className="comic-caption-box inline-flex h-8 items-center gap-1.5 px-3.5 text-[11px] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.6]" />
            <span>Add Book</span>
          </button>
        </>
      )}
    </div>
  );

  return (
    <AppShell variant={isFullbleedPage ? "fullbleed" : "default"}>
      {/* Only mount blurred duplicate backdrop for shelf or open-book views, NEVER behind the full-screen desk or monitor playlist viewer! */}
      {!isFullbleedPage && <SubjectDeskBackdrop intensity={activeBook ? "reader" : "shelf"} />}

      {isFullDeskView ? (
        <div className="comic-vault relative flex w-full flex-1 flex-col">
          <SubjectDeskStage
            subjectId={subjectId}
            subjectName={activeSubject.name}
            books={filteredBooks}
            allBooksCount={sortedBooks.length}
            pdfCount={pdfBooksCount}
            playlistCount={playlistBooksCount}
            shelfFilter={shelfFilter}
            onShelfFilterChange={setShelfFilter}
            bookSort={bookSort}
            onBookSortChange={setBookSort}
            readOnly={isReadOnly}
            isDirectDocumentBook={isDirectDocumentBook}
            onAddBook={!isReadOnly ? () => setAddBookOpen(true) : undefined}
            onOpenBook={openBook}
            isDragOverDropzone={isDragOverDropzone}
            isUploadingDropped={isUploadingDropped}
            onFileDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) {
                e.preventDefault();
                setIsDragOverDropzone(true);
              }
            }}
            onFileDragLeave={() => setIsDragOverDropzone(false)}
            onFileDrop={handleFileDrop}
            headerSlot={
              <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BackButton
                    label={parentBackLabel}
                    to={parentBackTo}
                    className="comic-caption-box-subtle mb-0 px-2.5 py-1.5 text-[11px] hover:brightness-105 shrink-0"
                  />
                  <div className="flex items-center gap-2 min-w-0 rounded-[8px] border border-white/15 bg-[rgba(12,10,22,0.72)] px-2.5 py-1 backdrop-blur-md">
                    <BrassShelfPlaque
                      label={isReceiver ? "Borrowed Shelf" : "Subject Shelf"}
                      accentColor={activeSubject.color}
                    />
                    {isReadOnly ? (
                      <h1 className="comic-shelf-title text-sm sm:text-base font-bold text-[#fdf7ec] truncate max-w-[180px] lg:max-w-[260px]">
                        {activeSubject.name}
                      </h1>
                    ) : (
                      <InlineEdit
                        value={activeSubject.name}
                        label="Shelf title"
                        className="comic-shelf-title text-sm sm:text-base font-bold text-[#fdf7ec] hover:bg-white/10 px-1.5 py-0.5 rounded truncate max-w-[180px] lg:max-w-[260px]"
                        inputClassName="comic-input-clean font-serif text-base max-w-xs"
                        onSave={async (nextName) => {
                          if (!nextName || nextName === activeSubject.name) return;
                          await updateSubject.mutateAsync({ id: subjectId, name: nextName });
                          toast.success("Shelf plaque updated");
                        }}
                      />
                    )}
                    <span className="hidden xl:inline font-mono text-[10px] text-[#f3e6cf]/80 tabular-nums shrink-0">
                      {books.length} {books.length === 1 ? "book" : "books"}
                      {books.length > 0 ? ` · ${progress.percent}%` : ""}
                    </span>
                  </div>
                </div>

                {sharedActionControls}
              </div>
            }
            onDeleteBook={
              !isReadOnly
                ? async (id) => {
                    await deleteMaterial.mutateAsync(id);
                  }
                : undefined
            }
            onToggleWatched={
              !isReadOnly
                ? async (book) => {
                    await updateMaterial.mutateAsync({
                      id: book.id,
                      watched: !book.watched,
                    });
                    toast.success(!book.watched ? "Book stamped READ" : "Marked unread");
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div className="relative z-10">
          {/* Top Return Breadcrumb (shown when on wood shelf; OpenBook/Hologram have their own return button) */}
          {!activeBook && (
            <div className="comic-vault flex items-center justify-between gap-3 mb-4 flex-wrap">
              <BackButton
                label={parentBackLabel}
                to={parentBackTo}
                className="comic-caption-box-subtle mb-0 px-3 py-1.5 text-[11px] hover:brightness-105"
              />

              <div className="flex items-center gap-2 text-xs font-mono text-[#f5ecd9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                {isReceiver ? (
                  <span>
                    Shared by <strong className="text-[#fde047]">{ownerName}</strong> ·{" "}
                    {accessEvaluation.role}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span>{category.name}</span>
                    {collaboratorsCount > 0 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Users className="h-3 w-3" />
                          {collaboratorsCount}
                        </span>
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* LEVEL 3: OPEN BOOK SPREAD OR HOLOGRAM PLAYLIST SCREEN */}
          {activeBook ? (
            <OpenBookSpread
              book={activeBook}
              bookColor={
                activeBook.kind === "playlist" || activeBook.playlist_id
                  ? "#DC2626"
                  : activeBook.kind === "video" || activeBook.youtube_id
                    ? "#EAB308"
                    : activeSubject.color || "#2563EB"
              }
              bookNumber={Math.max(1, activeBookIndex + 1)}
              subjectId={subjectId}
              subjectName={activeSubject.name}
              shareToken={searchParams.token}
              readOnly={isReadOnly}
              backLabel={shelfViewMode === "desk" ? "Back to Study Desk" : "Back to Subject Shelf"}
              onClose={() => {
                setActiveBookId(null);
                void navigate({
                  to: "/subjects/$subjectId",
                  params: { subjectId },
                  search: searchParams.token ? { token: searchParams.token } : {},
                  replace: true,
                });
              }}
            />
          ) : (
            /* LEVEL 2B: CLASSIC WOOD BOOKSHELF VIEW */
            <div className="comic-vault space-y-5 animate-lossless-reveal">
              <section className="rounded-[12px] border-2 border-[#0b0d14] bg-[rgba(18,16,30,0.78)] backdrop-blur-md px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_14px_34px_-16px_rgba(0,0,0,0.88)]">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <BrassShelfPlaque
                        label={isReceiver ? "Borrowed Shelf" : "Subject Shelf"}
                        accentColor={activeSubject.color}
                      />
                      <span className="text-[11px] text-[#f3e6cf]/90 tabular-nums">
                        {books.length} {books.length === 1 ? "book" : "books"} · {totalChapters} ch.
                      </span>
                      {books.length > 0 && (
                        <span className="text-[11px] text-[#67e8f9] tabular-nums">
                          · {progress.watched}/{progress.total} read ({progress.percent}%)
                        </span>
                      )}
                    </div>

                    {isReadOnly ? (
                      <h1 className="comic-shelf-title text-2xl sm:text-3xl font-bold text-[#fdf7ec] pt-0.5 truncate">
                        {activeSubject.name}
                      </h1>
                    ) : (
                      <InlineEdit
                        value={activeSubject.name}
                        label="Shelf title"
                        className="comic-shelf-title text-2xl sm:text-3xl font-bold text-[#fdf7ec] hover:bg-white/10 px-2 py-0.5 -ml-2 rounded-lg block truncate"
                        inputClassName="comic-input-clean font-serif text-2xl max-w-xl"
                        onSave={async (nextName) => {
                          if (!nextName || nextName === activeSubject.name) return;
                          await updateSubject.mutateAsync({ id: subjectId, name: nextName });
                          toast.success("Shelf plaque updated");
                        }}
                      />
                    )}

                    {isReadOnly ? (
                      <p className="comic-keep-clean max-w-2xl text-xs text-[#e7dcc5]/85 leading-relaxed line-clamp-1">
                        {activeSubject.description || "No shelf description added yet."}
                      </p>
                    ) : (
                      <InlineEdit
                        value={activeSubject.description || ""}
                        label="Shelf note"
                        placeholder="Add a short syllabus note or shelf description…"
                        multiline
                        className="comic-keep-clean max-w-2xl text-xs text-[#e7dcc5]/85 hover:bg-white/10 px-2 py-0.5 -ml-2 rounded-lg block"
                        inputClassName="comic-input-clean text-xs max-w-2xl"
                        onSave={async (nextDesc) => {
                          await updateSubject.mutateAsync({
                            id: subjectId,
                            description: nextDesc || null,
                          });
                          toast.success("Shelf note updated");
                        }}
                      />
                    )}

                    {books.length > 0 && (
                      <div className="pt-1 max-w-xs">
                        <Progress
                          value={progress.percent}
                          className="h-1.5 bg-white/15 [&>div]:bg-[linear-gradient(90deg,#06b6d4_0%,#fde047_52%,#ec4899_100%)]"
                        />
                      </div>
                    )}
                  </div>

                  {sharedActionControls}
                </div>
              </section>
              {/* Classic wood shelf view & dropzone */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 rounded-[8px] border border-white/15 bg-[rgba(16,14,28,0.75)] backdrop-blur-md">
                    <button
                      type="button"
                      onClick={() => setShelfFilter("all")}
                      className={cn(
                        "px-3 py-1 text-xs rounded-[5px] transition-colors cursor-pointer",
                        shelfFilter === "all"
                          ? "comic-caption-box-subtle text-[#120e08]"
                          : "text-white/75 hover:text-white",
                      )}
                    >
                      All Books ({sortedBooks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShelfFilter("pdfs")}
                      className={cn(
                        "px-3 py-1 text-xs rounded-[5px] transition-colors cursor-pointer",
                        shelfFilter === "pdfs"
                          ? "comic-caption-box-subtle text-[#120e08]"
                          : "text-white/75 hover:text-white",
                      )}
                    >
                      PDFs &amp; Files ({pdfBooksCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShelfFilter("playlists")}
                      className={cn(
                        "px-3 py-1 text-xs rounded-[5px] transition-colors cursor-pointer",
                        shelfFilter === "playlists"
                          ? "comic-caption-box-subtle text-[#120e08]"
                          : "text-white/75 hover:text-white",
                      )}
                    >
                      Playlists &amp; Videos ({playlistBooksCount})
                    </button>
                  </div>

                  {books.length > 1 && (
                    <Select value={bookSort} onValueChange={(v) => setBookSort(v as BookSortMode)}>
                      <SelectTrigger className="h-8 w-[148px] text-xs bg-[rgba(16,14,28,0.8)] border-white/20 text-white">
                        <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-white/65 shrink-0" />
                        <SelectValue placeholder="Order" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="curated">Shelf Order</SelectItem>
                        <SelectItem value="title">Title (A–Z)</SelectItem>
                        <SelectItem value="recent">Recently Updated</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <LibraryBookshelf
                  books={filteredBooks}
                  shelfColor={activeSubject.color}
                  readOnly={isReadOnly}
                  onAddBook={!isReadOnly ? () => setAddBookOpen(true) : undefined}
                  onOpenBook={openBook}
                  onDeleteBook={
                    !isReadOnly
                      ? async (id) => {
                          await deleteMaterial.mutateAsync(id);
                        }
                      : undefined
                  }
                  onToggleWatched={
                    !isReadOnly
                      ? async (book) => {
                          await updateMaterial.mutateAsync({
                            id: book.id,
                            watched: !book.watched,
                          });
                          toast.success(!book.watched ? "Book stamped READ" : "Marked unread");
                        }
                      : undefined
                  }
                />
              </div>

              {/* Quiet Drag & Drop Shelf Dropzone Bar */}
              {!isReadOnly && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOverDropzone(true);
                  }}
                  onDragLeave={() => setIsDragOverDropzone(false)}
                  onDrop={handleFileDrop}
                  className={cn(
                    "rounded-xl border border-dashed px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 backdrop-blur-md transition-colors",
                    isDragOverDropzone
                      ? "border-[#fde047] bg-[#fde047]/15"
                      : "border-white/25 bg-[rgba(14,12,24,0.72)] hover:border-[#22d3ee]/70",
                  )}
                >
                  <div className="flex items-center gap-3 text-xs text-[#efe5d1]/90">
                    {isUploadingDropped ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#fde047] shrink-0" />
                        <span className="text-[#fde047] font-medium">
                          Binding dropped file as a book on this shelf…
                        </span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-[#67e8f9] shrink-0" />
                        <span>
                          Drop a{" "}
                          <strong className="text-[#fde047]">PDF, Word, or slide deck</strong> here
                          to shelve it straight onto this desk
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAddBookOpen(true)}
                    className="comic-caption-box-subtle h-8 px-3 text-[11px] gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Book</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Controlled Add Book Dialog (adds PDF/Playlist/Link as a book onto this shelf) */}
      {!isReadOnly && (
        <AddMaterialDialog subjectId={subjectId} open={addBookOpen} onOpenChange={setAddBookOpen} />
      )}

      {!isReadOnly && (
        <EditSubjectDialog
          id={subjectId}
          initialName={activeSubject.name}
          initialDescription={activeSubject.description}
          initialColor={activeSubject.color}
          open={editSubjectOpen}
          onOpenChange={setEditSubjectOpen}
        />
      )}

      <ShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        resourceType="subject"
        resourceId={subjectId}
        resourceTitle={activeSubject.name}
      />
    </AppShell>
  );
}
