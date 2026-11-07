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
import { openStudyScratchpad } from "@/lib/scratchpadEvents";
import { openOmniStudioMatrix } from "@/lib/omniStudioEvents";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { openDeviceThemeSelector } from "@/lib/deviceTheme";
import { openMusicPlayer } from "@/lib/musicPlayerEvents";
import { inferSubjectCategory } from "@/lib/subjectCategories";
import { AthenAiLogo } from "@/components/AtheneumLogo";
import {
  BookOpen,
  FileText,
  Play,
  ListVideo,
  Sparkles,
  Plus,
  Upload,
  Compass,
  Share2,
  Clock,
  Search,
  FileEdit,
  Layers,
  Laptop,
  HardDrive,
  HelpCircle,
  Headphones,
} from "lucide-react";

export function GlobalCommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const subjects = useSubjects();
  const materials = useAllMaterials();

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
          <CommandGroup heading="⚡ AthenAI & Core Actions">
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
                  openOmniStudioMatrix();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/10 text-sky-600">
                <Layers className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Omni Studio Architectural Matrix</span>
                <span className="text-[10px] text-muted-foreground">
                  Explore App Goals, Core Features, and 4-Step Process
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  openStudyScratchpad();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-500">
                <FileEdit className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Open Study Scratchpad</span>
                <span className="text-[10px] text-muted-foreground">
                  Markdown marginalia, video timestamp notes, & auto-sync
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
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600">
                <HardDrive className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-sm">My Vault Stash & Data Locker</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-bold">
                    YOUR DATA
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Export JSON stash, print lore receipt, or purge offline blobs
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  openDeviceThemeSelector();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/10 text-sky-600">
                <Laptop className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-sm">Device Specific Themes</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-sky-500/20 text-sky-700 dark:text-sky-300 font-bold">
                    AESTHETICS
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Creme Colour Family, Pitch Black OLED, Apple Glass, or Retro GameBoy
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
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
                <HelpCircle className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-sm">Core Work &amp; How To Use Guide</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold">
                    PLAYBOOK
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Complete 7-step guide to playlists, documents, live timestamps &amp; AI
                </span>
              </div>
            </CommandItem>

            <CommandItem
              onSelect={() =>
                handleSelect(() => {
                  openMusicPlayer();
                })
              }
              className="cursor-pointer gap-2"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-teal-500/10 text-teal-600">
                <Headphones className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-sm">Study Beats &amp; Nature Sounds</span>
                  <span className="text-[9px] px-1 py-0.2 rounded bg-teal-500/20 text-teal-700 dark:text-teal-300 font-bold">
                    AUDIO
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Procedural rain, waves, cafe &amp; streaming Spotify, YT Music, Apple, Amazon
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
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
                <Share2 className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-sm">Shared Lore & Library</span>
                <span className="text-[10px] text-muted-foreground">
                  Explore collaborative & community curricula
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
                <span className="font-medium text-sm">Drop Study Files (Upload)</span>
                <span className="text-[10px] text-muted-foreground">
                  Add PDF, Word, PowerPoint, or text notes to your vault
                </span>
              </div>
            </CommandItem>
          </CommandGroup>

          <CommandSeparator />

          {/* Subjects Matrix */}
          {subjectList.length > 0 && (
            <CommandGroup heading="📚 Subject Matrices">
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

          {/* Video Lectures & Playlists */}
          {videoList.length > 0 && (
            <CommandGroup heading="🎥 Video Lectures & Playlists">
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

          {/* Study Documents */}
          {docList.length > 0 && (
            <CommandGroup heading="📄 Study Documents & Readings">
              {docList.map((doc) => (
                <CommandItem
                  key={doc.id}
                  onSelect={() =>
                    handleSelect(() => {
                      navigate({
                        to: "/viewer",
                        search: {
                          file: doc.url,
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
        </CommandList>
      </CommandDialog>
    </>
  );
}
