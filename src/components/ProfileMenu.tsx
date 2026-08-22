import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/hooks/useAuth";
import { useGoogleDrive, resetAllDriveRuntimeState } from "@/lib/google-drive";
import { useAdminAccess } from "@/lib/admin";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EditUsernameDialog } from "@/components/EditUsernameDialog";
import {
  HardDrive,
  Copy,
  Check,
  Edit3,
  Bell,
  Upload,
  LogOut,
  ChevronDown,
  FileText,
  BookOpen,
  Cloud,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Database,
} from "lucide-react";
import { toast } from "sonner";
import { openSupabaseDiagnostics } from "@/lib/supabaseDiagnosticsEvents";

export function ProfileMenu() {
  const {
    userId,
    email,
    displayName,
    formattedStoredBytes,
    totalDocuments,
    totalSubjects,
    totalMaterials,
    updateUsername,
  } = useUserProfile();

  const { data: adminAccess } = useAdminAccess();
  const drive = useGoogleDrive();
  const { signOut } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleCopyId = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!userId) return;
    void navigator.clipboard.writeText(userId);
    setCopiedId(true);
    toast.success("User ID copied to clipboard");
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleConnectDrive = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await drive.connect();
      toast.success("Google Drive connected: Atheneum Vault ready");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not connect Google Drive");
    }
  };

  const handleSignOut = async () => {
    resetAllDriveRuntimeState();
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut();
    navigate({ to: "/auth", replace: true, search: { redirect: undefined } });
  };

  // Generate 1-2 letter initial
  const initials =
    displayName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "U";

  // Truncated display for user ID
  const truncatedId = userId ? `${userId.slice(0, 8)}…${userId.slice(-6)}` : "No ID";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="flex items-center gap-1.5 lg:gap-2 p-1 lg:px-2.5 lg:py-1.5 h-8 lg:h-9 rounded-full border border-border/60 hover:border-border hover:bg-accent/50 transition-all text-left shadow-2xs shrink-0"
            aria-label="Open profile menu"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground select-none shrink-0 shadow-xs">
              {initials}
            </div>
            <span className="max-w-[130px] truncate text-xs font-medium hidden lg:inline-block">
              {displayName}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0 opacity-70 hidden lg:inline-block" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-80 p-0 shadow-xl border-border bg-popover">
          {/* Top Profile Card Header */}
          <div className="p-4 bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border-b border-border/50">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <h3 className="font-serif text-sm font-semibold text-foreground truncate">
                    {displayName}
                  </h3>
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1.5 py-0 border-primary/30 text-primary shrink-0"
                  >
                    Scholar
                  </Badge>
                </div>
                {email && (
                  <p className="text-xs text-muted-foreground truncate mt-0.5" title={email}>
                    {email}
                  </p>
                )}

                {/* User ID with Copy action */}
                <div className="mt-2 flex items-center justify-between gap-1.5 rounded bg-background/80 border border-border/60 px-2 py-1 text-[11px]">
                  <span
                    className="text-muted-foreground font-mono text-[10px] truncate"
                    title={userId}
                  >
                    ID: {truncatedId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    className="inline-flex items-center gap-1 text-[10px] font-medium text-primary hover:text-primary/80 transition-colors p-0.5 rounded shrink-0"
                    title="Copy full User ID"
                  >
                    {copiedId ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-500" />
                        <span className="text-emerald-500">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Data Stored Amount & Usage Summary */}
          <div className="p-3 border-b border-border/50 bg-muted/20">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-medium text-muted-foreground flex items-center gap-1.5 text-[11px]">
                <HardDrive className="h-3.5 w-3.5 text-primary" /> Data Storage & Vault
              </span>
              <span className="font-semibold font-mono text-foreground text-xs">
                {formattedStoredBytes}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
              <div className="rounded border bg-background/60 p-1.5">
                <div className="font-bold text-foreground text-xs">{totalDocuments}</div>
                <div className="text-muted-foreground flex items-center justify-center gap-1">
                  <FileText className="h-2.5 w-2.5" /> Docs
                </div>
              </div>
              <div className="rounded border bg-background/60 p-1.5">
                <div className="font-bold text-foreground text-xs">{totalSubjects}</div>
                <div className="text-muted-foreground flex items-center justify-center gap-1">
                  <BookOpen className="h-2.5 w-2.5" /> Subjects
                </div>
              </div>
              <div className="rounded border bg-background/60 p-1.5">
                <div className="font-bold text-foreground text-xs">{totalMaterials}</div>
                <div className="text-muted-foreground">Items</div>
              </div>
            </div>

            {/* Visual Indicator: Storage: Connected to Google Drive */}
            <div className="mt-2.5 pt-2 border-t border-border/40">
              {drive.isConnected ? (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-2 text-[11px] text-emerald-800 dark:text-emerald-300 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 truncate">
                      <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="font-semibold truncate">Personal Google Drive</span>
                    </div>
                    {drive.folderWebViewLink ? (
                      <a
                        href={drive.folderWebViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[10px] text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 font-medium"
                        title="Open your personal Atheneum Vault in Google Drive"
                      >
                        <span>Open Vault</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : (
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1 py-0 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shrink-0"
                      >
                        Vault Active
                      </Badge>
                    )}
                  </div>
                  {drive.account?.emailAddress ? (
                    <p className="text-[10px] text-emerald-700/90 dark:text-emerald-400/90 truncate font-mono">
                      {drive.account.emailAddress}
                    </p>
                  ) : (
                    <p className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
                      Storage: {drive.folderName}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                  <div className="flex items-center gap-1.5 truncate">
                    <Cloud className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span className="font-medium truncate">Connect Personal Drive</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    disabled={drive.isLoading}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary bg-background/80 hover:bg-background border border-border px-2 py-0.5 rounded shadow-2xs transition-colors shrink-0"
                  >
                    {drive.isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : "Sign in"}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Menu Actions */}
          <div className="p-1.5 space-y-0.5">
            <DropdownMenuItem
              onClick={() => setEditOpen(true)}
              className="cursor-pointer text-xs py-2 gap-2 font-medium"
            >
              <Edit3 className="h-4 w-4 text-muted-foreground" />
              <span>Edit Username</span>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className="cursor-pointer text-xs py-2 gap-2 font-medium">
              <Link to="/documents/upload">
                <Upload className="h-4 w-4 text-muted-foreground" />
                <span>Upload Documents</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem asChild className="cursor-pointer text-xs py-2 gap-2 font-medium">
              <Link to="/settings/notifications">
                <Bell className="h-4 w-4 text-muted-foreground" />
                <span>Notification Settings</span>
              </Link>
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={() => openSupabaseDiagnostics()}
              className="cursor-pointer text-xs py-2 gap-2 font-medium"
            >
              <Database className="h-4 w-4 text-muted-foreground" />
              <span>Supabase Diagnostics</span>
            </DropdownMenuItem>

            {adminAccess?.isAdmin && (
              <DropdownMenuItem
                asChild
                className="cursor-pointer text-xs py-2 gap-2 font-medium text-amber-600 dark:text-amber-400 focus:text-amber-600 focus:bg-amber-500/10"
              >
                <Link to="/admin">
                  <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>Admin Console</span>
                </Link>
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              onClick={() => void handleSignOut()}
              className="cursor-pointer text-xs py-2 gap-2 text-destructive focus:text-destructive focus:bg-destructive/10 font-medium"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Username Edit Modal Dialog */}
      <EditUsernameDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        currentUsername={displayName}
        onSave={async (newName) => {
          await updateUsername(newName);
        }}
      />
    </>
  );
}
