import { useState, useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useSubjects, useAllMaterials } from "@/lib/atheneum";
import { openAiAssistant } from "@/lib/aiAssistantEvents";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { useDeviceTheme } from "@/lib/deviceTheme";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import {
  BookOpen,
  FileText,
  Play,
  ListVideo,
  Upload,
  Share2,
  Search,
  Sun,
  Moon,
  HardDrive,
  HelpCircle,
} from "lucide-react";

export function GlobalCommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const subjects = useSubjects();
  const materials = useAllMaterials();
  const { isDark, toggleDarkMode } = useDeviceTheme();

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleSelect = (callback: () => void) => {
    setOpen(false);
    callback();
  };

  const subjectList = subjects.data ?? [];
  const materialList = materials.data ?? [];

  const videoList = materialList.filter(
    (m) =>
      m.kind === "video" ||
      m.kind === "playlist" ||
      Boolean(m.youtube_id) ||
      Boolean(m.playlist_id),
  );
  const docList = materialList.filter((m) => m.kind === "document");

  return (
    <>
      {/* Desktop fluid search bar */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg border border-border/70 bg-card/60 hover:bg-card hover:border-primary/40 text-xs text-muted-foreground transition-all cursor-pointer shadow-2xs group select-none min-w-0 max-w-[180px] lg:max-w-[240px] shrink-0"
        title="Search subjects, documents and lectures (Cmd+K)"
      >
        <Search className="h-3.5 w-3.5 group-hover:text-primary transition-colors shrink-0" />
        <span className="text-muted-foreground group-hover:text-foreground font-sans truncate text-xs">
          Search Atheneum…
        </span>
        <kbd className="pointer-events-none hidden lg:inline-flex h-4.5 select-none items-center gap-0.5 rounded border border-border/80 bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground shrink-0 ml-auto">
          <span className="text-xs">⌘</span>K
        </kbd>
      </button>

      {/* Mobile & Tablet compact search icon trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex md:hidden h-8 w-8 items-center justify-center rounded-lg border border-border/70 bg-card/60 hover:bg-card hover:border-primary/40 text-muted-foreground hover:text-foreground transition-all cursor-pointer shadow-2xs shrink-0"
        title="Search Atheneum"
        aria-label="Search"
      >
        <Search className="h-3.5 w-3.5" />
      </button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search all subjects, lectures, documents & commands…" />
        <CommandList className="max-h-[380px] overflow-y-auto">
          <CommandEmpty className="py-6 text-center text-xs text-muted-foreground">
            No scholarly nodes or commands found.
          </CommandEmpty>

          {/* Quick AI & Actions */}
          <CommandGroup heading="Atelier Workspace">
            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  navigate({
                    to: "/viewer",
                    search: {
                      path: undefined,
                      url: undefined,
                      name: undefined,
                      subjectId: undefined,
                      token: undefined,
                    },
                  });
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <FileText className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Open Atelier PDF Reader</span>
                <span className="text-[10px] text-muted-foreground">
                  Open any PDF from your PC with marginalia &amp; page resume
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  openAiAssistant();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center shrink-0">
                <AthenAiLogo size={18} />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Ask AthenAI Study Assistant</span>
                <span className="text-[10px] text-muted-foreground">
                  Open sliding study intelligence drawer
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  openVaultStash();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <HardDrive className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">PC Vault &amp; Data Backup</span>
                <span className="text-[10px] text-muted-foreground">
                  Export JSON vault backup or manage local PC storage
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  toggleDarkMode();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">
                  Switch to {isDark ? "Atelier Paper (Light)" : "Atelier Charcoal (Dark)"}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  Toggle unified Atelier editorial &amp; PDF reading surface
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  navigate({ to: "/how-to-use" as unknown as "/" });
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <HelpCircle className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">How To Use Atheneum</span>
                <span className="text-[10px] text-muted-foreground">
                  Complete study guide to playlists, documents, timestamps &amp; AI
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  navigate({ to: "/shared" as unknown as "/" });
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Share2 className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Shared Library</span>
                <span className="text-[10px] text-muted-foreground">
                  Browse collaborative &amp; shared curricula
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  navigate({ to: "/documents/upload" });
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Upload className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Import Files to PC Vault</span>
                <span className="text-[10px] text-muted-foreground">
                  Add PDF, Word, PowerPoint, or text notes to your PC vault
                </span>
              </div>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          {/* Subjects */}
          {subjectList.length > 0 && (
            <CommandGroup heading="Subjects">
              {subjectList.map((subject) => {
                const category = inferSubjectCategory(subject.name, subject.description);
                const CategoryIcon = category.Icon;
                return (
                  <CommandItem
                    key={subject.id}
                    onSelect={() =>
                      handleSelect(() => {
                        navigate({
                          to: "/subjects/$subjectId",
                          params: { subjectId: subject.id },
                        });
                      })
                    }
                    className="cursor-pointer gap-2"
                  >
                    <div
                      className="flex h-6 w-6 items-center justify-center rounded-md text-white shrink-0"
                      style={{ backgroundColor: subject.color }}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex flex-1 items-center justify-between min-w-0">
                      <span className="font-medium text-sm truncate">{subject.name}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-medium border shrink-0 ${category.badgeBg} ${category.badgeBorder} ${category.badgeText}`}
                      >
                        {category.name}
                      </span>
                    </div>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}

          <CommandSeparator />

          {videoList.length > 0 && (
            <CommandGroup heading="Video Lectures & Playlists">
              {videoList.map((video) => (
                <CommandItem
                  key={video.id}
                  onSelect={() =>
                    handleSelect(() => {
                      navigate({
                        to: "/subjects/$subjectId",
                        params: { subjectId: video.subject_id },
                      });
                    })
                  }
                  className="cursor-pointer gap-2"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-500/10 text-rose-600 shrink-0">
                    {video.playlist_id ? (
                      <ListVideo className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-medium text-sm truncate">{video.title}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {video.playlist_id ? "YouTube Playlist" : "Video Lecture"}
                    </span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          <CommandSeparator />

          {docList.length > 0 && (
            <CommandGroup heading="Documents & PDFs">
              {docList.map((doc) => (
                <CommandItem
                  key={doc.id}
                  onSelect={() =>
                    handleSelect(() => {
                      navigate({
                        to: "/viewer",
                        search: {
                          url: doc.url,
                          name: doc.title,
                          subjectId: doc.subject_id,
                        },
                      });
                    })
                  }
                  className="cursor-pointer gap-2"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 shrink-0">
                    <FileText className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-medium text-sm truncate">{doc.title}</span>
                    <span className="text-[10px] text-muted-foreground">Academic Document</span>
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          <CommandSeparator />

          {materialList.filter((m) => Boolean(m.notes && m.notes.trim().length > 0)).length > 0 && (
            <CommandGroup heading="Notes & Marginalia">
              {materialList
                .filter((m) => Boolean(m.notes && m.notes.trim().length > 0))
                .map((mat) => {
                  const preview = mat.notes
                    .replace(/^[#\s\-*]+/gm, "")
                    .replace(/\n+/g, " ")
                    .slice(0, 90);
                  return (
                    <CommandItem
                      key={`note-${mat.id}`}
                      value={`${mat.title} ${mat.notes}`}
                      onSelect={() =>
                        handleSelect(() => {
                          navigate({
                            to: "/subjects/$subjectId",
                            params: { subjectId: mat.subject_id },
                          });
                        })
                      }
                      className="cursor-pointer gap-2"
                    >
                      <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 shrink-0">
                        <FileEdit className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span className="font-medium text-sm truncate">Notes on: {mat.title}</span>
                        <span className="text-[10px] text-muted-foreground line-clamp-1 italic">
                          "{preview}…"
                        </span>
                      </div>
                    </CommandItem>
                  );
                })}
            </CommandGroup>
          )}
        </CommandList>
      </CommandDialog>
    </>
  );
}
