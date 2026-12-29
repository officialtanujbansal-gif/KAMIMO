import { useState, useEffect, useRef } from "react";
import { createFileRoute, Link, useBlocker, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { UnsavedNavigationDialog } from "@/components/UnsavedNavigationDialog";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { BackButton } from "@/components/BackButton";
import { useAuth } from "@/hooks/useAuth";
import { useUserProfile, userProfileKey } from "@/hooks/useUserProfile";
import { useSubjects, useAllMaterials } from "@/lib/atheneum";
import { useDocuments, formatBytes } from "@/lib/documents";
import { useGoogleDrive, resetAllDriveRuntimeState } from "@/lib/google-drive";
import {
  getDriveVaultLastSyncAt,
  retrieveUserDataFromGoogleDrive,
  scanSameUserDriveVault,
  syncUserVaultToGoogleDrive,
  type DriveVaultScanResult,
} from "@/lib/driveSync";
import { auth, updatePassword } from "@/lib/firebase";
import {
  getConnectedPcFolderInfo,
  connectPcVaultFolder,
  disconnectPcVaultFolder,
  syncVaultSnapshotToPcFolder,
  type PcFolderInfo,
} from "@/lib/pcStorage";
import {
  exportUserData,
  importUserVaultBackup,
  deleteUserAccountAndData,
} from "@/lib/userDataExport";
import { openVaultStash } from "@/lib/vaultStashEvents";
import { toast } from "sonner";
import {
  User,
  ShieldCheck,
  Database,
  Cloud,
  HardDrive,
  ExternalLink,
  Loader2,
  Mail,
  Download,
  Upload,
  Trash2,
  KeyRound,
  LogOut,
  AlertTriangle,
  Check,
  Share2,
  Copy,
  BookOpen,
  FolderOpen,
  RefreshCw,
} from "lucide-react";

export type SettingsTab = "profile" | "storage" | "sharing" | "data";

const SCHOLAR_AVATARS = [
  { id: "athena", label: "Owl of Wisdom", icon: "🦉" },
  { id: "scroll", label: "Ancient Scroll", icon: "📜" },
  { id: "temple", label: "Athenian Column", icon: "🏛️" },
  { id: "quill", label: "Scholar Quill", icon: "✒️" },
  { id: "atlas", label: "Cosmic Globe", icon: "🌐" },
  { id: "book", label: "Open Codex", icon: "📖" },
  { id: "candle", label: "Library Beacon", icon: "🕯️" },
  { id: "alchemy", label: "Alchemist Glass", icon: "⚗️" },
];

export const Route = createFileRoute("/_authenticated/settings/")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab } => {
    const tab = search.tab as string;
    if (["profile", "storage", "sharing", "data"].includes(tab)) {
      return { tab: tab as SettingsTab };
    }
    return { tab: "profile" };
  },
  head: () => ({
    meta: [
      { title: "Settings — Kamimo" },
      {
        name: "description",
        content:
          "Manage your scholar profile, PC vault storage, audio preferences, sharing defaults, and JSON backups in Kamimo.",
      },
      { property: "og:title", content: "Settings — Kamimo" },
      {
        property: "og:description",
        content:
          "Control scholar identity, local PC vault storage, optional Google Drive mirror, and data portability.",
      },
    ],
  }),
  component: AccountSettingsPage,
});

function AccountSettingsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const activeTab: SettingsTab = search.tab || "profile";

  const setTab = (tab: SettingsTab) => {
    void navigate({ to: "/settings", search: { tab } });
  };

  const { user, signOut, resetPassword } = useAuth();
  const queryClient = useQueryClient();
  const { displayName, updateUsername, userId, formattedStoredBytes } = useUserProfile();

  const subjectsQuery = useSubjects();
  const materialsQuery = useAllMaterials();
  const documentsQuery = useDocuments();

  // Profile Form state
  const [nameInput, setNameInput] = useState(displayName);
  const [selectedAvatar, setSelectedAvatar] = useState("🦉");
  const [bioInput, setBioInput] = useState("");
  const [savedAvatar, setSavedAvatar] = useState("🦉");
  const [savedBio, setSavedBio] = useState("");
  const [profileNameError, setProfileNameError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Security Form state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isSendingResetEmail, setIsSendingResetEmail] = useState(false);
  const [isSigningOutAll, setIsSigningOutAll] = useState(false);

  // Data Form state
  const [deleteConfirmationInput, setDeleteConfirmationInput] = useState("");
  const [isWipingData, setIsWipingData] = useState(false);
  const [isExportingData, setIsExportingData] = useState(false);
  const [isImportingData, setIsImportingData] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Storage & PC Folder State
  const drive = useGoogleDrive();
  const [pcFolder, setPcFolder] = useState<PcFolderInfo | null>(null);
  const [isPcFolderBusy, setIsPcFolderBusy] = useState(false);

  // Same-user Google Drive Vault Sync & Retrieval State
  const [driveScanResult, setDriveScanResult] = useState<DriveVaultScanResult | null>(null);
  const [selectedDriveSnapshotId, setSelectedDriveSnapshotId] = useState<string>("");
  const [isScanningDrive, setIsScanningDrive] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [isRetrievingDrive, setIsRetrievingDrive] = useState(false);
  const [confirmDriveSaveOpen, setConfirmDriveSaveOpen] = useState(false);
  const [confirmDriveRetrieveOpen, setConfirmDriveRetrieveOpen] = useState(false);
  const [lastDriveSyncAt, setLastDriveSyncAt] = useState<string | null>(null);

  // Sharing Preferences State
  const [savedDefaultShareRole, setSavedDefaultShareRole] = useState<
    "viewer" | "contributor" | "editor"
  >(() => {
    const stored = localStorage.getItem("atheneum_default_share_role");
    if (stored === "viewer" || stored === "contributor" || stored === "editor") {
      return stored;
    }
    return "viewer";
  });
  const [defaultShareRole, setDefaultShareRole] = useState<"viewer" | "contributor" | "editor">(
    savedDefaultShareRole,
  );
  const [savedPublicDiscovery, setSavedPublicDiscovery] = useState<boolean>(() => {
    return localStorage.getItem("atheneum_public_discovery") !== "false";
  });
  const [publicDiscovery, setPublicDiscovery] = useState<boolean>(savedPublicDiscovery);

  // Load existing local profile attributes
  useEffect(() => {
    setNameInput(displayName);
    setProfileNameError(null);
    if (!userId) return;
    try {
      const raw = localStorage.getItem(`atheneum_profile_${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { avatar?: string; bio?: string };
        if (parsed.avatar) {
          setSelectedAvatar(parsed.avatar);
          setSavedAvatar(parsed.avatar);
        }
        if (typeof parsed.bio === "string") {
          setBioInput(parsed.bio);
          setSavedBio(parsed.bio);
        }
      }
    } catch {
      // ignore local profile read errors
    }
  }, [userId, displayName]);

  // Track unsaved edits across Settings tabs
  const isProfileDirty =
    nameInput !== displayName || selectedAvatar !== savedAvatar || bioInput !== savedBio;
  const isPasswordDirty = newPassword.length > 0 || confirmPassword.length > 0;
  const isSharingDirty =
    defaultShareRole !== savedDefaultShareRole || publicDiscovery !== savedPublicDiscovery;
  const hasUnsavedChanges =
    !isSigningOutAll && !isWipingData && (isProfileDirty || isPasswordDirty || isSharingDirty);

  const blocker = useBlocker({
    shouldBlockFn: () => hasUnsavedChanges,
    enableBeforeUnload: hasUnsavedChanges,
    withResolver: true,
  });

  // Load connected PC folder metadata & Drive sync timestamp
  useEffect(() => {
    void getConnectedPcFolderInfo()
      .then(setPcFolder)
      .catch(() => undefined);
    if (userId) {
      setLastDriveSyncAt(getDriveVaultLastSyncAt(userId));
    }
  }, [userId]);

  // Handle Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNameError(null);
    if (!nameInput.trim()) {
      setProfileNameError("Display name is required.");
      return;
    }
    if (nameInput.trim().length < 2) {
      setProfileNameError("Display name must be at least 2 characters.");
      return;
    }
    setIsSavingProfile(true);
    try {
      const trimmedName = nameInput.trim();
      const trimmedBio = bioInput.trim();
      await updateUsername(trimmedName);
      if (userId) {
        localStorage.setItem(
          `atheneum_profile_${userId}`,
          JSON.stringify({
            avatar: selectedAvatar,
            bio: trimmedBio,
            updatedAt: new Date().toISOString(),
          }),
        );
      }
      setNameInput(trimmedName);
      setBioInput(trimmedBio);
      setSavedAvatar(selectedAvatar);
      setSavedBio(trimmedBio);
      await queryClient.invalidateQueries({ queryKey: userProfileKey(userId) });
      toast.success("Scholar profile saved to your PC vault.");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setProfileNameError(`Failed to update profile: ${message}`);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Handle Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewPasswordError(null);
    setConfirmPasswordError(null);
    setPasswordFormError(null);

    if (!auth.currentUser || auth.currentUser.isAnonymous) {
      setPasswordFormError(
        "Password changes apply to verified email/password accounts. Local PC Vault profiles do not require a password.",
      );
      return;
    }

    let invalid = false;
    if (newPassword.length < 8) {
      setNewPasswordError("Password must be at least 8 characters long.");
      invalid = true;
    }
    if (confirmPassword !== newPassword) {
      setConfirmPasswordError("Passwords do not match.");
      invalid = true;
    }
    if (invalid) return;

    setIsUpdatingPassword(true);
    try {
      await updatePassword(auth.currentUser, newPassword);
      toast.success("Password updated successfully.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      const code = String((err as { code?: string })?.code || "");
      if (code === "auth/requires-recent-login") {
        setPasswordFormError(
          "Please sign out and sign back in recently before updating your password.",
        );
      } else {
        const message = err instanceof Error ? err.message : "Unknown error";
        setPasswordFormError(`Password update failed: ${message}`);
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Handle Forgot-Password Reset Email
  const handleSendPasswordReset = async () => {
    if (!user?.email) {
      toast.error("Local PC Vault profiles do not have an account email.");
      return;
    }
    setIsSendingResetEmail(true);
    try {
      const res = await resetPassword(user.email);
      toast.success(res.message);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Reset email failed: ${message}`);
    } finally {
      setIsSendingResetEmail(false);
    }
  };

  // Handle Sign Out
  const handleSignOutAllSessions = async () => {
    setIsSigningOutAll(true);
    try {
      resetAllDriveRuntimeState();
      await signOut();
      toast.success("Signed out cleanly.");
      void navigate({ to: "/auth" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Sign out failed: ${message}`);
    } finally {
      setIsSigningOutAll(false);
    }
  };

  // PC Vault Folder actions
  const handleConnectPcFolder = async () => {
    setIsPcFolderBusy(true);
    try {
      const info = await connectPcVaultFolder();
      setPcFolder(info);
      if (userId) {
        await syncVaultSnapshotToPcFolder(userId);
      }
      const refreshed = await getConnectedPcFolderInfo();
      setPcFolder(refreshed);
      toast.success(`Linked PC folder "${info.folderName}" for live library backups.`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not link PC folder.");
    } finally {
      setIsPcFolderBusy(false);
    }
  };

  const handleSyncPcFolderNow = async () => {
    if (!userId) return;
    setIsPcFolderBusy(true);
    try {
      const synced = await syncVaultSnapshotToPcFolder(userId);
      const refreshed = await getConnectedPcFolderInfo();
      setPcFolder(refreshed);
      if (synced) {
        toast.success("PC vault snapshot synced to your linked folder.");
      } else {
        toast.error("Could not write to the linked folder. Please reconnect folder permissions.");
      }
    } finally {
      setIsPcFolderBusy(false);
    }
  };

  const handleDisconnectPcFolder = async () => {
    setIsPcFolderBusy(true);
    try {
      await disconnectPcVaultFolder();
      const refreshed = await getConnectedPcFolderInfo();
      setPcFolder(refreshed);
      toast.success("PC folder unlinked. Your browser vault remains intact.");
    } finally {
      setIsPcFolderBusy(false);
    }
  };

  // Handle Sharing Preferences Save
  const handleSaveSharing = () => {
    localStorage.setItem("atheneum_default_share_role", defaultShareRole);
    localStorage.setItem("atheneum_public_discovery", String(publicDiscovery));
    setSavedDefaultShareRole(defaultShareRole);
    setSavedPublicDiscovery(publicDiscovery);
    toast.success("Sharing preferences saved on your PC.");
  };

  // Handle Data Export (Full JSON backup to PC)
  const handleExportData = async () => {
    if (!userId) {
      toast.error("Sign in or continue locally first to export your vault.");
      return;
    }
    setIsExportingData(true);
    try {
      const res = await exportUserData(userId);
      toast.success(`Exported ${res.filename} (${formatBytes(res.size)}) to your PC.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message !== "Save cancelled.") {
        toast.error(`Export failed: ${message}`);
      }
    } finally {
      setIsExportingData(false);
    }
  };

  // Handle Data Import (Restore JSON backup from PC)
  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !userId) return;

    setIsImportingData(true);
    try {
      const res = await importUserVaultBackup(userId, file);
      await queryClient.invalidateQueries();
      void syncVaultSnapshotToPcFolder(userId);
      toast.success(
        `Restored ${res.subjectsCount} subjects, ${res.materialsCount} materials, ${res.docsCount} document records, and ${res.filesCount} files.`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not import backup file.");
    } finally {
      setIsImportingData(false);
    }
  };

  // Same-user Google Drive Scan, Save, and Retrieve handlers
  const handleScanSameUserDrive = async (promptAccountSelect = false) => {
    setIsScanningDrive(true);
    try {
      const scan = await scanSameUserDriveVault({
        expectedUserEmail: user?.email || null,
        promptAccountSelect,
      });
      setDriveScanResult(scan);
      setSelectedDriveSnapshotId(scan.snapshots[0]?.id || "");
      await drive.refresh();
      toast.success(
        `Verified ${scan.account.emailAddress || "your Google Drive"}: found ${scan.snapshots.length} backup(s) and ${scan.studyFiles.length} study file(s).`,
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not scan your Google Drive files.");
    } finally {
      setIsScanningDrive(false);
    }
  };

  const handleRequestSaveToDrive = async () => {
    if (!userId) {
      toast.error("Sign in first to back up your vault to Google Drive.");
      return;
    }
    if (!driveScanResult) {
      setIsScanningDrive(true);
      try {
        const scan = await scanSameUserDriveVault({
          expectedUserEmail: user?.email || null,
        });
        setDriveScanResult(scan);
        setSelectedDriveSnapshotId(scan.snapshots[0]?.id || "");
        await drive.refresh();
      } catch (err: unknown) {
        toast.error(
          err instanceof Error ? err.message : "Could not verify your Google Drive account.",
        );
        return;
      } finally {
        setIsScanningDrive(false);
      }
    }
    setConfirmDriveSaveOpen(true);
  };

  const handleConfirmSaveToDrive = async () => {
    if (!userId) return;
    setConfirmDriveSaveOpen(false);
    setIsSyncingDrive(true);
    try {
      const existingCanonical = driveScanResult?.snapshots.find(
        (s) => s.name === "kamimo-user-vault.json",
      );
      const res = await syncUserVaultToGoogleDrive({
        userId,
        email: user?.email || null,
        displayName,
        existingSnapshotId: existingCanonical?.id || null,
      });
      setLastDriveSyncAt(getDriveVaultLastSyncAt(userId));
      await drive.refresh();
      const refreshedScan = await scanSameUserDriveVault({
        expectedUserEmail: user?.email || null,
      });
      setDriveScanResult(refreshedScan);
      setSelectedDriveSnapshotId(refreshedScan.snapshots[0]?.id || res.file.id);
      toast.success(
        res.updated
          ? `Updated ${res.file.name} in ${res.account.emailAddress || "your Google Drive"}.`
          : `Saved ${res.file.name} to ${res.account.emailAddress || "your Google Drive"}.`,
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save vault snapshot to Google Drive.",
      );
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleConfirmRetrieveFromDrive = async () => {
    if (!userId) return;
    setConfirmDriveRetrieveOpen(false);
    setIsRetrievingDrive(true);
    try {
      const res = await retrieveUserDataFromGoogleDrive({
        userId,
        expectedUserEmail: user?.email || null,
        snapshotFileId: selectedDriveSnapshotId || null,
        importFolderFiles: true,
      });
      setLastDriveSyncAt(getDriveVaultLastSyncAt(userId));
      await queryClient.invalidateQueries();
      void syncVaultSnapshotToPcFolder(userId);
      toast.success(
        `Retrieved from ${res.account.emailAddress || "Google Drive"}: ${res.subjectsCount} subjects, ${res.materialsCount} materials, ${res.driveFilesImported} new Drive files.`,
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : "Failed to retrieve data from Google Drive.",
      );
    } finally {
      setIsRetrievingDrive(false);
    }
  };

  // Handle Complete Data Wipe
  const handleWipeAllData = async () => {
    if (deleteConfirmationInput.trim() !== "DELETE") {
      toast.error("Please type DELETE to confirm.");
      return;
    }
    if (!userId) return;

    setIsWipingData(true);
    try {
      await deleteUserAccountAndData(userId);
      await queryClient.clear();
      toast.success("All local PC vault study data cleared.");
      void navigate({ to: "/" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Reset failed: ${message}`);
    } finally {
      setIsWipingData(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-4xl mx-auto">
        <div className="mb-2">
          <BackButton label="Back to Previous Page" fallback="/dashboard" className="mb-0" />
        </div>
        <header className="atheneum-bento-card overflow-hidden">
          <div aria-hidden="true" className="atheneum-prismatic-rule h-[2.5px] w-full" />
          <div className="p-6 sm:p-7 space-y-2">
            <p className="text-[11px] font-mono text-primary uppercase tracking-[0.16em]">
              Scholar Preferences
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Settings
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Manage your scholar identity, PC-first storage vault, optional Google Drive mirror,
              and portable JSON backups.
            </p>
          </div>
        </header>

        {/* Tab Navigation: Profile, Storage, Music, Sharing, Data */}
        <div className="flex items-center gap-1.5 border-b border-border/80 pb-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "profile"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <User className="h-4 w-4" />
            <span>Profile</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("storage")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "storage"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <HardDrive className="h-4 w-4" />
            <span>PC Storage</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("sharing")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "sharing"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Share2 className="h-4 w-4" />
            <span>Sharing</span>
          </button>

          <button
            type="button"
            onClick={() => setTab("data")}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "data"
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Data</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: PROFILE */}
        {/* ======================================================== */}
        {activeTab === "profile" && (
          <div className="space-y-6">
            <Card className="border-border/80">
              <CardHeader>
                <CardTitle className="font-serif text-xl flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" /> Scholar Profile
                </CardTitle>
                <CardDescription>
                  Your scholar name, academic insignia, and study focus saved locally on this PC.
                </CardDescription>
              </CardHeader>
              <form onSubmit={handleSaveProfile} noValidate>
                <CardContent className="space-y-6">
                  {/* Avatar Picker */}
                  <div className="space-y-2.5">
                    <Label className="text-xs font-semibold">Scholar Insignia</Label>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      {SCHOLAR_AVATARS.map((av) => {
                        const isSelected = selectedAvatar === av.icon;
                        return (
                          <button
                            key={av.id}
                            type="button"
                            onClick={() => setSelectedAvatar(av.icon)}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-all cursor-pointer ${
                              isSelected
                                ? "border-primary bg-primary/10 text-foreground font-semibold"
                                : "border-border/70 hover:border-border hover:bg-muted/40 text-muted-foreground"
                            }`}
                            title={av.label}
                          >
                            <span className="text-lg">{av.icon}</span>
                            <span className="text-xs">{av.label}</span>
                            {isSelected && <Check className="h-3 w-3 text-primary ml-auto" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Separator />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="display-name">Display Name</Label>
                      <Input
                        id="display-name"
                        value={nameInput}
                        onChange={(e) => {
                          setNameInput(e.target.value);
                          if (profileNameError) setProfileNameError(null);
                        }}
                        placeholder="e.g. Hypatia of Alexandria"
                        required
                        aria-invalid={Boolean(profileNameError)}
                        aria-describedby={profileNameError ? "display-name-error" : undefined}
                        className="bg-background"
                      />
                      {profileNameError && (
                        <p
                          id="display-name-error"
                          className="text-xs font-medium text-destructive"
                          role="alert"
                        >
                          {profileNameError}
                        </p>
                      )}
                      <p className="text-[11px] text-muted-foreground">
                        Shown across your reading room, lecture outlines, and notes.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="email-addr">Account Mode</Label>
                      <div className="flex items-center gap-2">
                        <Input
                          id="email-addr"
                          value={user?.email || "Local PC Vault Profile"}
                          disabled
                          title="Account mode cannot be changed inline; manage sign-in from Account Security below."
                          className="bg-muted/40 cursor-not-allowed font-mono text-xs"
                        />
                        <Badge
                          variant="outline"
                          className="text-[10px] border-border shrink-0 font-mono uppercase"
                        >
                          {user?.provider === "google"
                            ? "Google"
                            : user?.provider === "email"
                              ? "Verified Email"
                              : "Local PC"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {user?.email
                          ? "Verified login identity; your subjects, PDFs, and notes are stored on this device."
                          : "Stored directly on this device without requiring email credentials."}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="scholar-bio">Academic Focus &amp; Goals</Label>
                    <Textarea
                      id="scholar-bio"
                      value={bioInput}
                      onChange={(e) => setBioInput(e.target.value)}
                      placeholder="e.g. Reviewing real analysis, distributed systems, and primary manuscripts."
                      rows={3}
                      className="bg-background text-xs resize-none"
                    />
                  </div>
                </CardContent>

                <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-4 sm:px-6 py-4">
                  <div className="text-xs text-muted-foreground">
                    Vault ID:{" "}
                    <code className="font-mono text-[11px] text-foreground bg-muted px-1.5 py-0.5 rounded">
                      {userId ? `${userId.slice(0, 12)}…` : "Active"}
                    </code>
                    {isProfileDirty && (
                      <span className="ml-2 text-amber-700 dark:text-amber-300 font-medium">
                        · Unsaved changes
                      </span>
                    )}
                  </div>
                  <Button
                    type="submit"
                    disabled={isSavingProfile}
                    title={isSavingProfile ? "Saving profile…" : undefined}
                    className="gap-2"
                  >
                    {isSavingProfile ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>Save Profile</span>
                  </Button>
                </CardFooter>
              </form>
            </Card>

            {/* Account Security & Credentials Card */}
            <Card className="border-border/80">
              <CardHeader>
                <CardTitle className="font-serif text-xl flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-primary" /> Account Security &amp; Session
                </CardTitle>
                <CardDescription>
                  Manage email/password credentials or sign out of this browser session.
                </CardDescription>
              </CardHeader>
              <form onSubmit={handleChangePassword} noValidate>
                <CardContent className="space-y-4">
                  {(!auth.currentUser || auth.currentUser.isAnonymous) && (
                    <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      Password options are disabled because you are using a Local PC Vault profile
                      without an email password.
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="new-password">New Password</Label>
                      <Input
                        id="new-password"
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          if (newPasswordError) setNewPasswordError(null);
                          if (passwordFormError) setPasswordFormError(null);
                        }}
                        placeholder="At least 8 characters"
                        className="bg-background"
                        disabled={!auth.currentUser || auth.currentUser.isAnonymous}
                        aria-invalid={Boolean(newPasswordError)}
                        aria-describedby={newPasswordError ? "new-password-error" : undefined}
                      />
                      {newPasswordError && (
                        <p
                          id="new-password-error"
                          className="text-xs font-medium text-destructive"
                          role="alert"
                        >
                          {newPasswordError}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="confirm-password">Confirm New Password</Label>
                      <Input
                        id="confirm-password"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (confirmPasswordError) setConfirmPasswordError(null);
                          if (passwordFormError) setPasswordFormError(null);
                        }}
                        placeholder="Re-enter password"
                        className="bg-background"
                        disabled={!auth.currentUser || auth.currentUser.isAnonymous}
                        aria-invalid={Boolean(confirmPasswordError)}
                        aria-describedby={
                          confirmPasswordError ? "confirm-password-error" : undefined
                        }
                      />
                      {confirmPasswordError && (
                        <p
                          id="confirm-password-error"
                          className="text-xs font-medium text-destructive"
                          role="alert"
                        >
                          {confirmPasswordError}
                        </p>
                      )}
                    </div>
                  </div>
                  {passwordFormError && (
                    <p className="text-xs font-medium text-destructive" role="alert">
                      {passwordFormError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleSendPasswordReset()}
                      disabled={isSendingResetEmail || !user?.email}
                      title={
                        !user?.email
                          ? "Local PC Vault profiles do not have an account email"
                          : isSendingResetEmail
                            ? "Sending reset link…"
                            : undefined
                      }
                      className="text-xs gap-1.5"
                    >
                      {isSendingResetEmail ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Mail className="h-3.5 w-3.5 text-primary" />
                      )}
                      <span>Send reset link to email</span>
                    </Button>

                    <Button
                      type="submit"
                      disabled={
                        isUpdatingPassword ||
                        !newPassword ||
                        !auth.currentUser ||
                        auth.currentUser.isAnonymous
                      }
                      title={
                        !auth.currentUser || auth.currentUser.isAnonymous
                          ? "Requires a verified email/password account"
                          : !newPassword
                            ? "Enter a new password first"
                            : isUpdatingPassword
                              ? "Updating password…"
                              : undefined
                      }
                      className="text-xs gap-1.5"
                    >
                      {isUpdatingPassword ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      <span>Update Password</span>
                    </Button>
                  </div>

                  <Separator />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div>
                      <h4 className="text-sm font-semibold text-foreground">Current Session</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Sign out cleanly while keeping your Local PC Vault study library intact on
                        this computer.
                      </p>
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isSigningOutAll}
                          className="gap-1.5 text-xs self-start sm:self-auto"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Sign Out</span>
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Sign out of Kamimo?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Your local PC files and notes stay saved on this device. You can sign
                            back in or resume locally anytime.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => void handleSignOutAllSessions()}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Sign Out
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </form>
            </Card>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: PC STORAGE */}
        {/* ======================================================== */}
        {activeTab === "storage" && (
          <div className="space-y-6">
            <div className="rounded-xl border border-border bg-card p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-foreground flex items-center gap-2">
                    <HardDrive className="h-5 w-5 text-primary" /> PC-First Document Storage
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Documents, PDFs, marginalia, and reading positions save locally on your PC by
                    default, with optional Google Drive sync.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-mono text-foreground self-start sm:self-auto">
                  {drive.activeProvider === "google_drive" && drive.isConnected
                    ? "Target: PC Vault + Google Drive"
                    : "Target: Local PC Vault"}
                </span>
              </div>

              {/* Quota Warning Banner if Drive is Full or Near Full */}
              {drive.isConnected && drive.quotaWarning && (
                <div
                  className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                    drive.isFull
                      ? "bg-destructive/10 border-destructive/30 text-destructive"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                  }`}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {drive.isFull ? "Google Drive Storage Full" : "Storage Alert"}
                    </p>
                    <p className="leading-relaxed">{drive.quotaWarning}</p>
                  </div>
                </div>
              )}

              {/* Two Storage Options Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Option 1: Local PC Vault + Linked PC Folder */}
                <div
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-4 ${
                    drive.activeProvider === "atheneum"
                      ? "border-primary bg-primary/5"
                      : "border-border/80 bg-card hover:border-border"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                          <HardDrive className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-serif font-semibold text-sm text-foreground">
                            Local PC Vault
                          </h4>
                          <span className="text-[11px] text-muted-foreground">
                            IndexedDB + Linked PC Folder
                          </span>
                        </div>
                      </div>
                      {drive.activeProvider === "atheneum" && (
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-primary/10 text-primary border-primary/30"
                        >
                          Default Active
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      PDFs, manuscripts, reading positions, and marginalia are stored directly on
                      your computer in high-capacity IndexedDB. Link a local PC folder below to
                      mirror copies and JSON snapshots straight onto disk.
                    </p>

                    <div className="rounded-lg bg-muted/40 border border-border/60 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Linked PC Folder</span>
                        <span className="font-mono text-[11px] font-medium text-foreground">
                          {pcFolder?.connected ? pcFolder.folderName || "Connected" : "Not linked"}
                        </span>
                      </div>
                      {pcFolder?.lastSyncedAt && (
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>Last Sync</span>
                          <span className="font-mono tabular-nums">
                            {new Date(pcFolder.lastSyncedAt).toLocaleString()}
                          </span>
                        </div>
                      )}
                      {!pcFolder?.supported && (
                        <p className="text-[11px] text-muted-foreground">
                          Live folder linking requires Chrome, Edge, or Brave. IndexedDB vault and
                          JSON backups remain active.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {pcFolder?.connected ? (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleSyncPcFolderNow()}
                            disabled={isPcFolderBusy}
                            className="text-xs h-8 gap-1.5"
                          >
                            {isPcFolderBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            <span>Sync Snapshot</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleDisconnectPcFolder()}
                            disabled={isPcFolderBusy}
                            className="text-xs h-8 text-muted-foreground"
                          >
                            Unlink
                          </Button>
                        </>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleConnectPcFolder()}
                          disabled={isPcFolderBusy || !pcFolder?.supported}
                          title={
                            !pcFolder?.supported
                              ? "Your browser does not support folder linking (requires Chrome, Edge, or Brave)"
                              : isPcFolderBusy
                                ? "Linking folder…"
                                : undefined
                          }
                          className="text-xs h-8 gap-1.5"
                        >
                          {isPcFolderBusy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FolderOpen className="h-3 w-3" />
                          )}
                          <span>Link PC Folder</span>
                        </Button>
                      )}
                    </div>

                    {drive.activeProvider !== "atheneum" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void drive.switchProvider("atheneum")}
                        disabled={drive.isLoading}
                        className="text-xs h-8"
                      >
                        Set as Active
                      </Button>
                    )}
                  </div>
                </div>

                {/* Option 2: My Google Drive */}
                <div
                  className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-4 ${
                    drive.activeProvider === "google_drive" && drive.isConnected
                      ? "border-primary bg-primary/5"
                      : "border-border/80 bg-card hover:border-border"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-muted text-foreground flex items-center justify-center">
                          <Cloud className="h-4 w-4" />
                        </div>
                        <div>
                          <h4 className="font-serif font-semibold text-sm text-foreground">
                            My Google Drive
                          </h4>
                          <span className="text-[11px] text-muted-foreground">
                            Optional personal cloud mirror
                          </span>
                        </div>
                      </div>
                      {drive.isConnected ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-border text-foreground"
                        >
                          {drive.activeProvider === "google_drive" ? "Active" : "Connected"}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Optional
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Optionally mirror documents into an isolated{" "}
                      <strong>&ldquo;Kamimo&rdquo;</strong> folder inside your personal Google Drive
                      while keeping fast local copies on your PC.
                    </p>

                    {drive.isConnected && (
                      <div className="rounded-lg bg-muted/40 border border-border/60 p-3 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">Drive Folder:</span>
                          <span className="font-medium font-mono text-[11px]">
                            {drive.folderName}
                          </span>
                        </div>
                        {drive.account?.emailAddress && (
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-muted-foreground">Account:</span>
                            <span className="font-mono text-[11px] truncate max-w-[180px]">
                              {drive.account.emailAddress}
                            </span>
                          </div>
                        )}
                        {drive.storageUsage !== null && drive.storageLimit !== null && (
                          <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[10px] text-muted-foreground">
                            <span>Drive Usage:</span>
                            <span className="font-mono font-medium text-foreground tabular-nums">
                              {formatBytes(drive.storageUsage)} / {formatBytes(drive.storageLimit)}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2">
                    {drive.isConnected ? (
                      <>
                        <div className="flex items-center gap-1.5">
                          {drive.activeProvider !== "google_drive" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void drive.switchProvider("google_drive")}
                              disabled={drive.isLoading}
                              className="text-xs h-8"
                            >
                              Set as Active
                            </Button>
                          )}
                          {drive.folderWebViewLink && (
                            <Button
                              asChild
                              size="sm"
                              variant="ghost"
                              className="text-xs h-8 text-primary"
                            >
                              <a
                                href={drive.folderWebViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <ExternalLink className="h-3 w-3 mr-1" />
                                <span>Open Folder</span>
                              </a>
                            </Button>
                          )}
                        </div>

                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={drive.isLoading}
                              className="text-xs h-8 text-destructive hover:bg-destructive/10"
                            >
                              Disconnect
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle className="font-serif">
                                Disconnect Google Drive?
                              </AlertDialogTitle>
                              <AlertDialogDescription className="text-xs space-y-2">
                                <span>
                                  This revokes browser Drive access for this session. Local PC Vault
                                  documents remain stored on your computer.
                                </span>
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                              <AlertDialogCancel className="text-xs">Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => void drive.disconnect({ deleteDocuments: false })}
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90 text-xs"
                              >
                                Disconnect &amp; Keep Records
                              </AlertDialogAction>
                              <AlertDialogAction
                                onClick={() => void drive.disconnect({ deleteDocuments: true })}
                                className="bg-destructive/80 text-destructive-foreground hover:bg-destructive text-xs"
                              >
                                Disconnect &amp; Remove Links
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void drive.connect(user?.email || undefined)}
                        disabled={drive.isLoading}
                        className="gap-1.5 text-xs h-8 w-full sm:w-auto"
                      >
                        {drive.isLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Cloud className="h-3.5 w-3.5" />
                        )}
                        <span>Connect Google Drive</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Explicit Privacy Note */}
              <div className="rounded-lg border border-border/80 bg-muted/20 p-3.5 text-xs text-muted-foreground space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                  <span>Privacy &amp; Least-Privilege Drive Scope</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  Google Drive uses the least-privilege <code>drive.file</code> scope so Kamimo only
                  touches the dedicated &ldquo;Kamimo&rdquo; folder or files you explicitly pick.
                  Your PC Vault works even without connecting any cloud account.
                </p>
              </div>
            </div>

            {/* Storage Usage Metrics */}
            <Card className="border-border/80">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="font-serif text-xl flex items-center gap-2">
                      <HardDrive className="h-5 w-5 text-primary" /> Library Storage Breakdown
                    </CardTitle>
                    <CardDescription>
                      Inventory of study items saved in your Local PC Vault ({formattedStoredBytes}
                      ).
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openVaultStash()}
                    className="text-xs gap-1.5 shrink-0"
                  >
                    <span>View Vault Stash</span>
                    <ExternalLink className="h-3 w-3" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-border/70 bg-card/60">
                    <span className="text-[11px] text-muted-foreground font-mono uppercase tracking-wider">
                      Subjects Enrolled
                    </span>
                    <p className="text-2xl font-bold font-serif text-foreground mt-1 tabular-nums">
                      {subjectsQuery.data?.length ?? 0}
                    </p>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">
                      Active curricula
                    </span>
                  </div>

                  <div className="p-4 rounded-xl border border-border/70 bg-card/60">
                    <span className="text-[11px] text-muted-foreground font-mono uppercase tracking-wider">
                      Study Materials
                    </span>
                    <p className="text-2xl font-bold font-serif text-foreground mt-1 tabular-nums">
                      {materialsQuery.data?.length ?? 0}
                    </p>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">
                      Lectures, playlists &amp; readings
                    </span>
                  </div>

                  <div className="p-4 rounded-xl border border-border/70 bg-card/60">
                    <span className="text-[11px] text-muted-foreground font-mono uppercase tracking-wider">
                      Documents &amp; PDFs
                    </span>
                    <p className="text-2xl font-bold font-serif text-foreground mt-1 tabular-nums">
                      {documentsQuery.data?.length ?? 0}
                    </p>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block tabular-nums">
                      {formattedStoredBytes} on PC
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: SHARING */}
        {/* ======================================================== */}
        {activeTab === "sharing" && (
          <div className="space-y-6">
            <Card className="border-border/80">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="font-serif text-xl flex items-center gap-2">
                      <Share2 className="h-5 w-5 text-primary" /> Sharing &amp; Study Packs
                    </CardTitle>
                    <CardDescription>
                      Default access controls and discovery settings for shared subject packs.
                    </CardDescription>
                  </div>
                  <Button asChild variant="outline" size="sm" className="text-xs gap-1.5">
                    <Link to="/shared">
                      <BookOpen className="h-3.5 w-3.5 text-primary" />
                      <span>Community Library</span>
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="default-share-role" className="text-sm font-semibold">
                    Default Collaborator Permission
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Initial access level assigned when sharing a subject link with peers.
                  </p>
                  <Select
                    value={defaultShareRole}
                    onValueChange={(v) =>
                      setDefaultShareRole(v as "viewer" | "contributor" | "editor")
                    }
                  >
                    <SelectTrigger id="default-share-role" className="sm:w-64">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="viewer">Viewer (Read notes &amp; watch)</SelectItem>
                      <SelectItem value="contributor">Contributor (Can append lectures)</SelectItem>
                      <SelectItem value="editor">Editor (Full edit &amp; reorder)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <Separator />

                <div className="flex items-start justify-between gap-6">
                  <div className="space-y-1">
                    <Label htmlFor="public-discovery-toggle" className="text-sm font-semibold">
                      Public Collection Discovery
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Allow your published study packs to appear in the community library search.
                    </p>
                  </div>
                  <Switch
                    id="public-discovery-toggle"
                    checked={publicDiscovery}
                    onCheckedChange={setPublicDiscovery}
                    aria-label="Enable public discovery"
                  />
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label className="text-sm font-semibold">Your Scholar Identifier</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={user?.id || "Signed In"}
                      className="bg-muted/40 font-mono text-xs sm:max-w-md"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        if (user?.id) {
                          void navigator.clipboard.writeText(user.id);
                          toast.success("Scholar ID copied!");
                        }
                      }}
                      className="gap-1.5 text-xs"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </Button>
                  </div>
                </div>

                <div className="pt-2">
                  <Button onClick={handleSaveSharing} className="gap-2">
                    <Check className="h-4 w-4" />
                    <span>Save Sharing Defaults</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 5: DATA */}
        {/* ======================================================== */}
        {activeTab === "data" && (
          <div className="space-y-6">
            {/* JSON Export & Import Card */}
            <Card className="border-border/80">
              <CardHeader>
                <CardTitle className="font-serif text-xl flex items-center gap-2">
                  <Download className="h-5 w-5 text-primary" /> PC Vault Backup &amp; Restore (JSON)
                </CardTitle>
                <CardDescription>
                  Export an offline snapshot of your subjects, lectures, marginalia, and reading
                  progress straight to your PC, or restore from a saved JSON backup.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Everything you create belongs on your computer. Exporting compiles all subjects,
                  playlists, quizzes, flashcards, notes, reading positions, and your stored files
                  into a portable ZIP file.
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => void handleExportData()}
                    disabled={isExportingData}
                    className="gap-2 text-xs"
                  >
                    {isExportingData ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>Export PC Vault Backup (ZIP)</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => importInputRef.current?.click()}
                    disabled={isImportingData}
                    className="gap-2 text-xs"
                  >
                    {isImportingData ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>Import / Restore Backup</span>
                  </Button>

                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".zip,.json,application/zip,application/json"
                    className="hidden"
                    onChange={(e) => void handleImportJsonFile(e)}
                  />
                </div>
              </CardContent>
            </Card>

            {/* Same-User Google Drive Sync & Retrieval Card */}
            <Card className="border-border/80">
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <CardTitle className="font-serif text-xl flex items-center gap-2">
                      <Cloud className="h-5 w-5 text-primary" /> Same-User Google Drive Retrieval
                    </CardTitle>
                    <CardDescription>
                      Save an encrypted-to-you snapshot (<code>kamimo-user-vault.json</code>) in
                      your own Google Drive and retrieve your subjects, notes, playlists, and
                      documents on any device using the same verified Google account.
                    </CardDescription>
                  </div>
                  {user?.email && (
                    <Badge variant="outline" className="font-mono text-[10px] self-start">
                      Verified: {user.email}
                    </Badge>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {driveScanResult && (
                  <div className="rounded-lg border border-border/80 bg-muted/30 p-3.5 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-foreground">
                        Drive Account:{" "}
                        <span className="font-mono text-primary">
                          {driveScanResult.account.emailAddress || "Verified"}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {driveScanResult.snapshots.length} backup(s) ·{" "}
                        {driveScanResult.studyFiles.length} study file(s)
                      </span>
                    </div>

                    {driveScanResult.snapshots.length > 0 && (
                      <div className="space-y-1.5">
                        <Label htmlFor="drive-snapshot-select" className="text-[11px]">
                          Select Drive Backup Snapshot to Retrieve
                        </Label>
                        <Select
                          value={selectedDriveSnapshotId}
                          onValueChange={setSelectedDriveSnapshotId}
                        >
                          <SelectTrigger id="drive-snapshot-select" className="h-8 text-xs bg-card">
                            <SelectValue placeholder="Choose a vault snapshot" />
                          </SelectTrigger>
                          <SelectContent>
                            {driveScanResult.snapshots.map((snap) => (
                              <SelectItem key={snap.id} value={snap.id}>
                                {snap.name}
                                {snap.modifiedTime
                                  ? ` · ${new Date(snap.modifiedTime).toLocaleString()}`
                                  : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                )}

                {lastDriveSyncAt && (
                  <p className="text-[11px] font-mono text-muted-foreground">
                    Last Drive sync / retrieval: {new Date(lastDriveSyncAt).toLocaleString()}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleScanSameUserDrive(false)}
                    disabled={isScanningDrive || isSyncingDrive || isRetrievingDrive}
                    className="gap-2 text-xs"
                  >
                    {isScanningDrive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4" />
                    )}
                    <span>Scan My Google Drive</span>
                  </Button>

                  <Button
                    type="button"
                    onClick={() => void handleRequestSaveToDrive()}
                    disabled={isScanningDrive || isSyncingDrive || isRetrievingDrive}
                    className="gap-2 text-xs"
                  >
                    {isSyncingDrive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>Save Vault Backup to Drive</span>
                  </Button>

                  <Button
                    type="button"
                    variant="secondary"
                    disabled={
                      isScanningDrive ||
                      isSyncingDrive ||
                      isRetrievingDrive ||
                      !driveScanResult ||
                      (driveScanResult.snapshots.length === 0 &&
                        driveScanResult.studyFiles.length === 0)
                    }
                    title={
                      isScanningDrive || isSyncingDrive || isRetrievingDrive
                        ? "Wait for the active Google Drive operation to finish"
                        : !driveScanResult
                          ? "Click Scan My Google Drive first to check available backups"
                          : driveScanResult.snapshots.length === 0 &&
                              driveScanResult.studyFiles.length === 0
                            ? "No Kamimo backups or study files found in your Google Drive"
                            : undefined
                    }
                    onClick={() => setConfirmDriveRetrieveOpen(true)}
                    className="gap-2 text-xs"
                  >
                    {isRetrievingDrive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>Retrieve Data from Drive</span>
                  </Button>
                </div>

                {/* Explicit confirmation before writing/overwriting Drive snapshot */}
                <AlertDialog open={confirmDriveSaveOpen} onOpenChange={setConfirmDriveSaveOpen}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Save vault snapshot to your Google Drive?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {driveScanResult?.snapshots.some((s) => s.name === "kamimo-user-vault.json")
                          ? `This will overwrite your existing kamimo-user-vault.json backup in ${driveScanResult?.account.emailAddress || "your Google Drive"} with your current local subjects, notes, quizzes, flashcards, playlists, and documents list.`
                          : `This will create kamimo-user-vault.json inside the Atheneum folder of ${driveScanResult?.account.emailAddress || "your Google Drive"}.`}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void handleConfirmSaveToDrive()}>
                        Confirm &amp; Save to Drive
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>

                {/* Explicit confirmation before restoring Drive data into local device vault */}
                <AlertDialog
                  open={confirmDriveRetrieveOpen}
                  onOpenChange={setConfirmDriveRetrieveOpen}
                >
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Retrieve user data from Google Drive?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Kamimo will verify the backup belongs to{" "}
                        {driveScanResult?.account.emailAddress || user?.email || "your account"},
                        restore subjects, study materials, notes, and playlists onto this device
                        {driveScanResult?.studyFiles.length
                          ? `, and link ${driveScanResult.studyFiles.length} Drive study file(s)`
                          : ""}
                        .
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => void handleConfirmRetrieveFromDrive()}>
                        Retrieve to This Device
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>

            {/* Permanent Local Vault Reset Card */}
            <Card className="border-destructive/30 bg-destructive/5">
              <CardHeader>
                <CardTitle className="font-serif text-xl text-destructive flex items-center gap-2">
                  <Trash2 className="h-5 w-5" /> Reset &amp; Clear Local Vault Data
                </CardTitle>
                <CardDescription className="text-destructive/80">
                  Permanently clear all local subjects, cached documents, notes, and reading history
                  from this browser.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-destructive/20 bg-background/80 p-4 text-xs space-y-2">
                  <div className="flex items-center gap-2 text-destructive font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Irreversible Local Wipe</span>
                  </div>
                  <p className="text-muted-foreground">
                    Export a backup above first if you wish to keep a copy. Files saved outside the
                    browser in a linked PC folder or personal Google Drive remain untouched.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="delete-confirm" className="text-xs text-destructive font-medium">
                    Type <strong>DELETE</strong> to confirm:
                  </Label>
                  <Input
                    id="delete-confirm"
                    value={deleteConfirmationInput}
                    onChange={(e) => setDeleteConfirmationInput(e.target.value)}
                    placeholder="DELETE"
                    className="bg-background sm:max-w-xs border-destructive/40 font-mono text-xs"
                  />
                </div>

                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="destructive"
                      disabled={deleteConfirmationInput.trim() !== "DELETE" || isWipingData}
                      title={
                        deleteConfirmationInput.trim() !== "DELETE"
                          ? "Type DELETE in the confirmation box above to enable clearing"
                          : isWipingData
                            ? "Clearing local vault…"
                            : undefined
                      }
                      className="gap-2 text-xs"
                    >
                      {isWipingData ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      <span>Clear Local Vault &amp; Sign Out</span>
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle className="text-destructive">
                        Clear all local PC vault data?
                      </AlertDialogTitle>
                      <AlertDialogDescription>
                        This removes your local subjects, lecture progress, notes, and IndexedDB
                        cached PDFs on this browser. This action cannot be undone without a backup.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => void handleWipeAllData()}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      >
                        Permanently Clear Local Vault
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </CardContent>
            </Card>
          </div>
        )}

        <UnsavedNavigationDialog
          open={blocker.status === "blocked"}
          title="Discard unsaved settings?"
          description="You have unsaved changes in Settings. Leaving or switching tabs now will lose those edits."
          stayLabel="Keep editing"
          leaveLabel="Discard & continue"
          onStay={() => blocker.reset?.()}
          onLeave={() => blocker.proceed?.()}
        />
      </div>
    </AppShell>
  );
}
