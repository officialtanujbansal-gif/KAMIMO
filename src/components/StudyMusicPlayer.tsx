import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { soundscapes } from "@/lib/ambientSoundscapes";
import {
  OPEN_MUSIC_PLAYER_EVENT,
  PRESET_STATIONS,
  normalizeMusicUrl,
  type MusicPlatform,
  type StudyStation,
} from "@/lib/musicPlayerEvents";
import { cn } from "@/lib/utils";
import {
  Headphones,
  Volume2,
  VolumeX,
  Play,
  Pause,
  CloudRain,
  Waves,
  Trees,
  Coffee,
  Disc,
  Radio,
  ExternalLink,
  Plus,
  Trash2,
  Sparkles,
  X,
  Minimize2,
  Maximize2,
  Sliders,
  Music2,
} from "lucide-react";
import { toast } from "sonner";

const STORAGE_CUSTOM_STATIONS = "atheneum_custom_music_stations";
const STORAGE_ACTIVE_STATION = "atheneum_active_music_station";

export function StudyMusicPlayer() {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<"ambient" | "streaming">("ambient");

  // Nature Sounds State
  const [activeSounds, setActiveSounds] = useState<{
    rain: boolean;
    waves: boolean;
    brown: boolean;
    binaural: boolean;
    cafe: boolean;
    vinyl: boolean;
  }>({
    rain: false,
    waves: false,
    brown: false,
    binaural: false,
    cafe: false,
    vinyl: false,
  });

  const [soundVolumes, setSoundVolumes] = useState<{ [key: string]: number }>({
    rain: 0.5,
    waves: 0.5,
    brown: 0.5,
    binaural: 0.4,
    cafe: 0.45,
    vinyl: 0.4,
  });

  const [masterVolume, setMasterVolume] = useState(0.6);
  const [isMuted, setIsMuted] = useState(false);

  // Streaming Stations State
  const [stations, setStations] = useState<StudyStation[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_CUSTOM_STATIONS);
      if (stored) {
        return [...PRESET_STATIONS, ...JSON.parse(stored)];
      }
    } catch {
      // ignore
    }
    return PRESET_STATIONS;
  });

  const [activeStation, setActiveStation] = useState<StudyStation | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_STATION);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {
      // ignore
    }
    return PRESET_STATIONS[0];
  });

  const [isStreamPlaying, setIsStreamPlaying] = useState(false);

  // Custom link adder state
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newPlatform, setNewPlatform] = useState<MusicPlatform>("spotify");
  const [showAddForm, setShowAddForm] = useState(false);

  // Listen for global open event
  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener(OPEN_MUSIC_PLAYER_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_MUSIC_PLAYER_EVENT, handleOpen);
  }, []);

  const handleToggleSound = (id: "rain" | "waves" | "brown" | "binaural" | "cafe" | "vinyl") => {
    const vol = soundVolumes[id] ?? 0.5;
    let nowActive = false;

    if (id === "rain") nowActive = soundscapes.toggleRain(vol);
    if (id === "waves") nowActive = soundscapes.toggleWaves(vol);
    if (id === "brown") nowActive = soundscapes.toggleBrownNoise(vol);
    if (id === "binaural") nowActive = soundscapes.toggleBinauralDrone(vol);
    if (id === "cafe") nowActive = soundscapes.toggleCafe(vol);
    if (id === "vinyl") nowActive = soundscapes.toggleVinyl(vol);

    setActiveSounds((prev) => ({ ...prev, [id]: nowActive }));

    if (nowActive) {
      toast.success(`Soundscape active: ${id.toUpperCase()}`, {
        description: "Synthesized live in-browser using Web Audio API.",
      });
    }
  };

  const handleVolumeChange = (id: string, val: number) => {
    setSoundVolumes((prev) => ({ ...prev, [id]: val }));
    soundscapes.setSoundVolume(id, val);
  };

  const handleMasterVolumeChange = (val: number) => {
    setMasterVolume(val);
    soundscapes.setMasterVolume(val);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    soundscapes.setMuted(nextMuted);
  };

  const handleStopAllNature = () => {
    soundscapes.stopAll();
    setActiveSounds({
      rain: false,
      waves: false,
      brown: false,
      binaural: false,
      cafe: false,
      vinyl: false,
    });
    toast.info("All ambient nature sounds stopped.");
  };

  const handleSelectStation = (st: StudyStation) => {
    setActiveStation(st);
    setIsStreamPlaying(true);
    try {
      localStorage.setItem(STORAGE_ACTIVE_STATION, JSON.stringify(st));
    } catch {
      // ignore
    }
    toast.success(`Switched music station: ${st.title}`, {
      description: `Platform: ${st.platform.toUpperCase()}`,
    });
  };

  const handleAddCustomStation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newUrl.trim()) {
      toast.error("Please provide both station title and streaming URL.");
      return;
    }

    const { embedUrl, directUrl } = normalizeMusicUrl(newUrl, newPlatform);

    const newStation: StudyStation = {
      id: "custom-" + Date.now(),
      title: newTitle.trim(),
      creator: "Personal Scholar",
      platform: newPlatform,
      url: directUrl,
      embedUrl,
      badge: `${newPlatform.toUpperCase()} STREAM`,
      icon:
        newPlatform === "spotify"
          ? "🟢"
          : newPlatform === "youtube"
            ? "🔴"
            : newPlatform === "apple"
              ? "🍎"
              : "📦",
      color: "#3b82f6",
    };

    const customOnly = stations.filter((s) => s.id.startsWith("custom-"));
    const updatedCustom = [...customOnly, newStation];
    setStations([...PRESET_STATIONS, ...updatedCustom]);

    try {
      localStorage.setItem(STORAGE_CUSTOM_STATIONS, JSON.stringify(updatedCustom));
    } catch {
      // ignore
    }

    setNewTitle("");
    setNewUrl("");
    setShowAddForm(false);
    handleSelectStation(newStation);
    toast.success("Custom streaming station saved!");
  };

  const handleDeleteStation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = stations.filter((s) => s.id !== id);
    setStations(updated);
    const customOnly = updated.filter((s) => s.id.startsWith("custom-"));
    try {
      localStorage.setItem(STORAGE_CUSTOM_STATIONS, JSON.stringify(customOnly));
    } catch {
      // ignore
    }
    if (activeStation?.id === id) {
      setActiveStation(PRESET_STATIONS[0]);
    }
    toast.info("Station removed.");
  };

  const anyAmbientActive = Object.values(activeSounds).some(Boolean);

  return (
    <>
      {/* Floating Bottom-Center/Right Music Launcher: Shows headphone icon initially, reveals text on hover */}
      {!isOpen && (
        <div className="fixed bottom-6 right-24 z-40 animate-lossless-reveal">
          <Button
            type="button"
            onClick={() => setIsOpen(true)}
            className="group relative flex h-12 w-12 hover:w-auto items-center justify-center rounded-full p-0 hover:px-4 shadow-xl transition-all duration-300 hover:scale-105 border border-emerald-500/40 hover:border-emerald-500/80 bg-card/95 hover:bg-card text-foreground font-sans font-semibold text-xs tracking-tight lossless-press cursor-pointer backdrop-blur-md overflow-hidden"
            aria-label="Open Background Music & Nature Sounds Player"
            title="Study Music & Nature Sounds"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-500 transition-transform duration-200 group-hover:scale-110 shrink-0">
              <Headphones className="h-4 w-4" />
            </div>
            <div className="flex items-center max-w-0 overflow-hidden whitespace-nowrap opacity-0 group-hover:max-w-40 group-hover:opacity-100 group-hover:ml-2 transition-all duration-300 ease-out font-bold">
              <span className="bg-gradient-to-r from-emerald-500 to-teal-600 bg-clip-text text-transparent">
                Study Beats
              </span>
              {anyAmbientActive && (
                <span className="ml-1.5 flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </div>

            {/* Active Sound Indicator Dot */}
            {anyAmbientActive && (
              <span className="absolute top-1 right-1 flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
            )}
          </Button>
        </div>
      )}

      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 transition-opacity animate-in fade-in-0 duration-200"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Slide-out Music Drawer (Docked Right) */}
      <div
        className={cn(
          "fixed top-0 right-0 bottom-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl border-l border-border/80 shadow-2xl transition-all duration-300 ease-in-out",
          isOpen ? "translate-x-0 opacity-100" : "translate-x-full opacity-0 pointer-events-none",
          isExpanded ? "w-full md:w-[680px]" : "w-full sm:w-[480px]",
        )}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-border/80 px-4 py-3.5 bg-card/70 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shrink-0">
              <Headphones className="h-5 w-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-heading font-bold text-base text-foreground tracking-tight leading-none">
                  Study Beats &amp; Ambience
                </span>
                <span className="sticker-badge sticker-emerald text-[9px] py-0">FOCUS LAB 🎧</span>
              </div>
              <span className="gridscape-coord text-[9px] text-muted-foreground mt-0.5 truncate">
                NATURE SOUNDSCAPES // STREAMING AUDIO ENGINE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Expand Width Toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hidden sm:flex lossless-press cursor-pointer"
              aria-label={isExpanded ? "Narrow Drawer" : "Wide Drawer"}
            >
              {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>

            {/* Close Drawer: Highlighted cross button */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setIsOpen(false)}
              className="h-8 w-8 rounded-lg border-2 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-600 transition-all duration-200 shadow-xs cursor-pointer ml-1 group"
              aria-label="Close music player drawer"
              title="Close drawer"
            >
              <X className="h-4 w-4 transition-transform duration-200 group-hover:scale-125 stroke-[2.5]" />
            </Button>
          </div>
        </div>

        {/* Master Audio Controller Bar */}
        <div className="flex items-center justify-between border-b border-border/70 bg-muted/30 px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              title={isMuted ? "Unmute" : "Mute audio"}
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-destructive" />
              ) : (
                <Volume2 className="h-4 w-4 text-primary" />
              )}
            </button>
            <div className="w-24 sm:w-32">
              <Slider
                value={[masterVolume * 100]}
                min={0}
                max={100}
                step={1}
                onValueChange={(vals) => handleMasterVolumeChange(vals[0] / 100)}
                aria-label="Master volume"
              />
            </div>
            <span className="font-mono text-[10px] text-muted-foreground w-8">
              {Math.round(masterVolume * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {anyAmbientActive && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleStopAllNature}
                className="h-6 px-2 text-[10px] text-destructive hover:bg-destructive/10 border-destructive/30"
              >
                Mute Nature
              </Button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "ambient" | "streaming")}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="px-4 pt-3 border-b border-border/60 bg-card/40">
            <TabsList className="grid grid-cols-2 w-full h-9">
              <TabsTrigger value="ambient" className="text-xs gap-1.5 font-subhead font-semibold">
                <Trees className="h-3.5 w-3.5 text-emerald-500" />
                <span>Nature &amp; Ambient (Offline)</span>
              </TabsTrigger>
              <TabsTrigger value="streaming" className="text-xs gap-1.5 font-subhead font-semibold">
                <Music2 className="h-3.5 w-3.5 text-primary" />
                <span>Streaming Music Links</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Tab 1: Nature & Procedural Soundscapes */}
          <TabsContent value="ambient" className="flex-1 overflow-y-auto p-4 space-y-3.5 m-0">
            <div className="flex items-center justify-between pb-1">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider font-mono">
                🎛️ Procedural Synthesizer (Zero Latency)
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
                MIX MULTIPLE SOUNDS ⚡
              </span>
            </div>

            {/* Soundscape Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Rain */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.rain
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500">
                      <CloudRain className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Gentle Rain</h4>
                      <p className="text-[10px] text-muted-foreground">Pink noise rain shower</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.rain ? "default" : "outline"}
                    onClick={() => handleToggleSound("rain")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.rain ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.rain && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.rain * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("rain", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>

              {/* Ocean Waves */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.waves
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
                      <Waves className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Ocean Waves</h4>
                      <p className="text-[10px] text-muted-foreground">Rhythmic surf surge</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.waves ? "default" : "outline"}
                    onClick={() => handleToggleSound("waves")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.waves ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.waves && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.waves * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("waves", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>

              {/* Brown Noise */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.brown
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-600/10 text-amber-600">
                      <Radio className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Brown Noise</h4>
                      <p className="text-[10px] text-muted-foreground">
                        Deep soothing focus static
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.brown ? "default" : "outline"}
                    onClick={() => handleToggleSound("brown")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.brown ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.brown && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.brown * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("brown", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>

              {/* Binaural 432Hz Drone */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.binaural
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">432Hz Alpha Beat</h4>
                      <p className="text-[10px] text-muted-foreground">Harmonic drone flow state</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.binaural ? "default" : "outline"}
                    onClick={() => handleToggleSound("binaural")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.binaural ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.binaural && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.binaural * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("binaural", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>

              {/* Cosy Cafe Murmur */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.cafe
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/10 text-orange-500">
                      <Coffee className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Cosy Cafe</h4>
                      <p className="text-[10px] text-muted-foreground">Warm study shop ambient</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.cafe ? "default" : "outline"}
                    onClick={() => handleToggleSound("cafe")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.cafe ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.cafe && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.cafe * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("cafe", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>

              {/* Lo-Fi Vinyl Crackle */}
              <div
                className={cn(
                  "p-3 rounded-xl border transition-all space-y-2.5",
                  activeSounds.vinyl
                    ? "bg-primary/10 border-primary shadow-xs ring-1 ring-primary/30"
                    : "bg-card/70 border-border/80 hover:border-border",
                )}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-500">
                      <Disc className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">Vinyl Crackle</h4>
                      <p className="text-[10px] text-muted-foreground">Vintage needle warmth</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeSounds.vinyl ? "default" : "outline"}
                    onClick={() => handleToggleSound("vinyl")}
                    className="h-7 px-2.5 text-xs font-semibold"
                  >
                    {activeSounds.vinyl ? "Playing" : "Play"}
                  </Button>
                </div>
                {activeSounds.vinyl && (
                  <div className="pt-1 flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">Vol</span>
                    <Slider
                      value={[soundVolumes.vinyl * 100]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={(vals) => handleVolumeChange("vinyl", vals[0] / 100)}
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 rounded-lg border border-border/60 bg-muted/20 text-[11px] text-muted-foreground flex items-center justify-between">
              <span>
                💡 You can keep nature sounds playing while watching video lectures or reading!
              </span>
              <span className="sticker-badge sticker-holo text-[8px] py-0">100% OFFLINE</span>
            </div>
          </TabsContent>

          {/* Tab 2: Streaming Music Player (Spotify, YT Music, Apple, Amazon) */}
          <TabsContent value="streaming" className="flex-1 overflow-y-auto p-4 space-y-4 m-0">
            {/* Active Station Display */}
            {activeStation && (
              <div className="rounded-xl border border-border/80 bg-card p-3.5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center text-lg shadow-2xs">
                      {activeStation.icon}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">{activeStation.title}</h4>
                      <p className="text-[10px] text-muted-foreground">{activeStation.creator}</p>
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[9px] uppercase font-mono">
                    {activeStation.badge}
                  </Badge>
                </div>

                {/* Embedded Player or Direct Launch */}
                {activeStation.embedUrl ? (
                  <div className="rounded-lg overflow-hidden border border-border/70 bg-black aspect-video max-h-48 w-full">
                    <iframe
                      src={activeStation.embedUrl}
                      title={activeStation.title}
                      width="100%"
                      height="100%"
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                      className="border-0 w-full h-full"
                    />
                  </div>
                ) : (
                  <div className="p-4 rounded-lg border border-dashed text-center text-xs text-muted-foreground">
                    <p className="mb-2">Player link active</p>
                    <Button asChild size="sm" variant="outline" className="text-xs gap-1">
                      <a href={activeStation.url} target="_blank" rel="noopener noreferrer">
                        <span>Open on {activeStation.platform.toUpperCase()}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </Button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 text-xs">
                  <Button
                    asChild
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[11px] gap-1 text-muted-foreground hover:text-foreground"
                  >
                    <a href={activeStation.url} target="_blank" rel="noopener noreferrer">
                      <span>Open in {activeStation.platform.toUpperCase()} Web</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                </div>
              </div>
            )}

            {/* Stations Directory & Custom Station Adder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider font-mono">
                  🎧 Manageable Study Stations
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddForm((p) => !p)}
                  className="h-6 px-2 text-[10px] gap-1"
                >
                  <Plus className="h-3 w-3" />
                  <span>{showAddForm ? "Cancel" : "Add Link"}</span>
                </Button>
              </div>

              {/* Add Custom Station Form */}
              {showAddForm && (
                <form
                  onSubmit={handleAddCustomStation}
                  className="p-3 rounded-xl border border-primary/40 bg-card/90 space-y-2.5 animate-in fade-in-0"
                >
                  <div className="text-xs font-bold text-foreground">
                    Add Spotify, YT Music, Apple, or Amazon Music Link:
                  </div>
                  <Input
                    placeholder="Station / Playlist Title (e.g. My Focus Beats)"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="h-8 text-xs"
                    required
                  />
                  <Input
                    placeholder="https://open.spotify.com/playlist/... or music.youtube.com/..."
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    className="h-8 text-xs font-mono"
                    required
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-[11px] text-muted-foreground">Platform:</span>
                      <select
                        value={newPlatform}
                        onChange={(e) => setNewPlatform(e.target.value as MusicPlatform)}
                        className="text-xs rounded border border-border bg-background px-2 py-1 font-medium"
                      >
                        <option value="spotify">Spotify</option>
                        <option value="youtube">YouTube Music</option>
                        <option value="apple">Apple Music</option>
                        <option value="amazon">Amazon Music</option>
                      </select>
                    </div>
                    <Button type="submit" size="sm" className="h-7 px-3 text-xs">
                      Save Station
                    </Button>
                  </div>
                </form>
              )}

              {/* Stations List */}
              <div className="space-y-1.5">
                {stations.map((st) => {
                  const isCur = activeStation?.id === st.id;
                  const isCustom = st.id.startsWith("custom-");

                  return (
                    <div
                      key={st.id}
                      onClick={() => handleSelectStation(st)}
                      className={cn(
                        "flex items-center justify-between p-2.5 rounded-lg border transition-all cursor-pointer text-xs",
                        isCur
                          ? "border-primary bg-primary/10 shadow-2xs font-semibold"
                          : "border-border/60 bg-card/60 hover:border-border hover:bg-card",
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base shrink-0">{st.icon}</span>
                        <div className="min-w-0">
                          <p className="font-medium text-foreground truncate">{st.title}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{st.creator}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="outline" className="text-[9px] uppercase px-1.5 py-0">
                          {st.platform}
                        </Badge>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteStation(st.id, e)}
                            className="p-1 text-muted-foreground hover:text-destructive transition-colors"
                            title="Remove custom station"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
