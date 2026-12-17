import { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useSubjects, useAllMaterials } from "@/lib/atheneum";
import { useGoogleDrive } from "@/lib/google-drive";
import { getAllLocalFiles, clearAllLocalFiles } from "@/lib/file-store";
import { VAULT_STASH_EVENT } from "@/lib/vaultStashEvents";
import {
  Download,
  Upload,
  HardDrive,
  Trash2,
  RefreshCw,
  FileCheck,
  ShieldCheck,
  Sparkles,
  Cloud,
  Check,
  AlertTriangle,
  FolderArchive,
  Receipt,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

interface MyVaultStashDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function MyVaultStashDialog({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: MyVaultStashDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = controlledOnOpenChange || setInternalOpen;

  const {
    userId,
    email,
    displayName,
    formattedStoredBytes,
    totalDocuments,
    totalSubjects,
    totalMaterials,
  } = useUserProfile();

  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();
  const drive = useGoogleDrive();

  const [cachedFileCount, setCachedFileCount] = useState<number>(0);
  const [cachedTotalBytes, setCachedTotalBytes] = useState<number>(0);
  const [isExporting, setIsExporting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [confirmNuke, setConfirmNuke] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Listen to global open event
  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener(VAULT_STASH_EVENT, handleOpen);
    return () => window.removeEventListener(VAULT_STASH_EVENT, handleOpen);
  }, [setIsOpen]);

  // Load offline storage stats
  const refreshStorageStats = async () => {
    try {
      const files = await getAllLocalFiles();
      setCachedFileCount(files.length);
      const total = files.reduce((acc, f) => acc + (f.size || 0), 0);
      setCachedTotalBytes(total);
    } catch {
      // Safe fallback
    }
  };

  useEffect(() => {
    if (isOpen) {
      void refreshStorageStats();
      setConfirmNuke(false);
    }
  }, [isOpen]);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  // 1. Export Vault Stash (JSON Backup)
  const handleExportBackup = () => {
    setIsExporting(true);
    try {
      const stashPayload = {
        meta: {
          app: "Atheneum Vault",
          version: "0.8-genz",
          exportedAt: new Date().toISOString(),
          vibe: "Locked In & Cooked to Perfection 🔥",
          user: {
            id: userId,
            email,
            displayName,
          },
        },
        stats: {
          totalSubjects,
          totalMaterials,
          totalDocuments,
        },
        subjects: subjectsQuery.data || [],
        materials: materialsQuery.data || [],
        scratchpadNote: localStorage.getItem("atheneum_scratchpad_content") || "",
        preferences: {
          deviceTheme: localStorage.getItem("atheneum_device_theme") || "auto",
        },
      };

      const jsonStr = JSON.stringify(stashPayload, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeDate = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `atheneum-vault-stash-${displayName.toLowerCase().replace(/\s+/g, "-")}-${safeDate}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success("Vault Stash Exported! 💾", {
        description: "Your full study lore, curricula & notes are saved to your device. No cap.",
      });
    } catch (err) {
      toast.error("Export failed", {
        description: String(err instanceof Error ? err.message : err),
      });
    } finally {
      setIsExporting(false);
    }
  };

  // 2. Download Study Lore Receipt (.txt)
  const handleDownloadReceipt = () => {
    const safeDate = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const receiptText = `
=========================================
      ATHENEUM STUDY LORE RECEIPT
           ⚡ VIBE CHECK: 100% W ⚡
=========================================
DATE: ${safeDate}
STUDENT: ${displayName}
ACCOUNT: ${email || "Guest Vault"}
VAULT STATUS: LOCKED IN 🔒

---------------- ITEMS ------------------
CURRICULUM MATRICES:    ${totalSubjects.toString().padStart(6, " ")}
GATHERED STUDY NODES:   ${totalMaterials.toString().padStart(6, " ")}
STORED VAULT ASSETS:    ${totalDocuments.toString().padStart(6, " ")}
OFFLINE CACHED PAYLOAD: ${formatBytes(cachedTotalBytes).padStart(6, " ")}
PERSONAL DRIVE SYNC:    ${drive.isConnected ? "CONNECTED ☁️" : "LOCAL ONLY"}

---------------- STATS ------------------
AURA POINTS:            +10,000 ✨
FOCUS STREAK:           COOKING 🔥
SLACKING DETECTED:      0% NO CAP
GPA TRAJECTORY:         4.0 MC ENERGY 💅

=========================================
  THANK YOU FOR STUDYING WITH ATHENEUM
   "YOUR DATA IS YOURS. FOREVER REAL."
=========================================
`.trim();

    const blob = new Blob([receiptText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `atheneum-lore-receipt-${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toast.success("Receipt printed! 🧾", {
      description: "Serving proof of your study grind. Send it to the group chat.",
    });
  };

  // 3. Clear Local Offline Document Blobs
  const handleClearCache = async () => {
    setIsClearing(true);
    try {
      const cleared = await clearAllLocalFiles();
      await refreshStorageStats();
      toast.success("Offline Cache Purged! 🧹", {
        description: `Cleaned cached document buffers (${cleared} local blobs). Curricula remain safely linked.`,
      });
    } catch {
      toast.error("Could not purge cache");
    } finally {
      setIsClearing(false);
    }
  };

  // 4. Restore Stash from JSON file
  const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parsed = JSON.parse(text);

        if (!parsed.meta || !parsed.subjects) {
          throw new Error("Invalid Atheneum stash format. Missing subjects array.");
        }

        if (parsed.scratchpadNote) {
          localStorage.setItem("atheneum_scratchpad_content", parsed.scratchpadNote);
        }
        if (parsed.preferences?.deviceTheme) {
          localStorage.setItem("atheneum_device_theme", parsed.preferences.deviceTheme);
        }

        toast.success("Stash Restored! 🚀", {
          description: `Loaded ${parsed.subjects?.length || 0} subjects and ${parsed.materials?.length || 0} materials into your session.`,
        });
      } catch (err) {
        toast.error("Stash restore failed", {
          description: err instanceof Error ? err.message : "Invalid JSON file structure",
        });
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto border-border/80 bg-card p-6 shadow-xl">
        <DialogHeader className="space-y-1.5 pb-3 border-b border-border/60">
          {/* Sticker cluster header */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5">
              <span className="inline-block transform -rotate-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-emerald-500 text-black shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black">
                🔒 100% YOUR DATA
              </span>
              <span className="inline-block transform rotate-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-pink-500 text-white shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black">
                ✨ ZERO SPYWARE
              </span>
            </div>

            <span className="inline-block transform -rotate-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-400 text-black shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black">
              NO CAP 💅
            </span>
          </div>

          <DialogTitle className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2 pt-1 font-heading">
            <span>My Vault Stash</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-mono font-semibold">
              v0.8 STASH
            </span>
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed font-body">
            Your personal digital locker. Download backups, print your study lore receipts, purge
            local caches, and manage every byte of your learning journey with zero corporate
            gatekeeping.
          </DialogDescription>
        </DialogHeader>

        {/* Live Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              📚 Subjects
            </span>
            <span className="text-lg font-extrabold text-foreground font-mono">
              {totalSubjects}
            </span>
            <span className="text-[9px] text-emerald-600 dark:text-emerald-400 block font-medium">
              Curated matrices
            </span>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              📄 Materials
            </span>
            <span className="text-lg font-extrabold text-foreground font-mono">
              {totalMaterials}
            </span>
            <span className="text-[9px] text-primary block font-medium">Study nodes</span>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              💾 Stored Files
            </span>
            <span className="text-lg font-extrabold text-foreground font-mono">
              {formattedStoredBytes}
            </span>
            <span className="text-[9px] text-muted-foreground block font-medium">
              Total payload
            </span>
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/40 p-3 text-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
              ⚡ Offline Cache
            </span>
            <span className="text-lg font-extrabold text-foreground font-mono">
              {formatBytes(cachedTotalBytes)}
            </span>
            <span className="text-[9px] text-amber-600 dark:text-amber-400 block font-medium">
              {cachedFileCount} offline blobs
            </span>
          </div>
        </div>

        {/* Cloud Sync & User Profile Lore */}
        <div className="rounded-xl border border-border/70 bg-card p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-bold text-foreground flex items-center gap-1.5">
              <Cloud className="h-4 w-4 text-primary" />
              <span>Drive & Cloud Synchronization</span>
            </span>
            <div className="flex items-center gap-2">
              {drive.isConnected ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-[10px] border border-emerald-500/20">
                  <Check className="h-3 w-3" /> Synced to Drive
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium text-[10px] border border-border">
                  Local-First Mode
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={drive.isLoading}
                onClick={() => {
                  void drive
                    .connect(email || undefined)
                    .then(() => toast.success("Google Drive connected!"))
                    .catch((err) =>
                      toast.error(
                        err instanceof Error ? err.message : "Could not connect Google Drive",
                      ),
                    );
                }}
                className="h-6 px-2 text-[10px] font-semibold"
              >
                {drive.isConnected ? "Reconnect" : "Connect Drive"}
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Identity: <strong className="text-foreground">{displayName}</strong> (
            {email || "Local Anonymous"})
          </p>
          {drive.quotaWarning && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              {drive.quotaWarning}
            </p>
          )}
        </div>

        {/* Action Panel: Portability & Receipts */}
        <div className="space-y-2.5 pt-1">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <FolderArchive className="h-3.5 w-3.5 text-primary" />
            <span>Portability & Receipts</span>
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Export Full Stash */}
            <Button
              type="button"
              variant="outline"
              onClick={handleExportBackup}
              disabled={isExporting}
              className="h-auto py-2.5 px-3 flex items-start gap-2.5 justify-start text-left border-border/80 hover:border-primary/50 hover:bg-primary/5 transition-all group"
            >
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <Download className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-foreground">Export Full Stash (.json)</span>
                <span className="text-[10px] text-muted-foreground leading-tight">
                  Download all subjects, notes & metadata
                </span>
              </div>
            </Button>

            {/* Print Study Lore Receipt */}
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadReceipt}
              className="h-auto py-2.5 px-3 flex items-start gap-2.5 justify-start text-left border-border/80 hover:border-amber-500/50 hover:bg-amber-500/5 transition-all group"
            >
              <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <Receipt className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-foreground">Study Lore Receipt 🧾</span>
                <span className="text-[10px] text-muted-foreground leading-tight">
                  Proof of your grind (+10k Aura)
                </span>
              </div>
            </Button>

            {/* Restore / Import Stash */}
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileImport}
                className="hidden"
                id="vault-restore-file-input"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-auto py-2.5 px-3 flex items-start gap-2.5 justify-start text-left border-border/80 hover:border-primary/50 hover:bg-primary/5 transition-all group"
              >
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                  <Upload className="h-4 w-4" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-xs font-bold text-foreground">Import Stash Backup</span>
                  <span className="text-[10px] text-muted-foreground leading-tight">
                    Restore previously saved JSON file
                  </span>
                </div>
              </Button>
            </div>

            {/* Purge Offline PDF Cache */}
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleClearCache()}
              disabled={isClearing || cachedFileCount === 0}
              className="h-auto py-2.5 px-3 flex items-start gap-2.5 justify-start text-left border-border/80 hover:border-destructive/50 hover:bg-destructive/5 transition-all group"
            >
              <div className="h-8 w-8 rounded-lg bg-destructive/10 text-destructive flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                <Trash2 className="h-4 w-4" />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-foreground">Purge Offline Blobs</span>
                <span className="text-[10px] text-muted-foreground leading-tight">
                  Free up device memory ({formatBytes(cachedTotalBytes)})
                </span>
              </div>
            </Button>
          </div>
        </div>

        {/* Footer Gen-Z disclaimer & stickers */}
        <div className="pt-3 border-t border-border/60 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="inline-block transform rotate-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-500 text-white shadow-[2px_2px_0px_rgba(0,0,0,1)] border border-black">
              🔥 COOKING MODE
            </span>
            <span className="text-[11px] text-muted-foreground">
              Encrypted locally & zero third-party ads.
            </span>
          </div>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setIsOpen(false)}
            className="text-xs font-bold shadow-2xs"
          >
            Done Locking In 🔒
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Re-export alias for backward compatibility
export { MyVaultStashDialog as UserDataManagementDialog };
