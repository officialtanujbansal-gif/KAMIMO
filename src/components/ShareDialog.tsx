import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getActiveBearerShare,
  generateLocalShareKey,
  useResourceShares,
  useResourceShareActivity,
  useUpsertShare,
  useRevokeShare,
  type ResourceType,
  type ShareRole,
  type ShareRecord,
} from "@/lib/shares";
import { useMaterials, useSubject } from "@/lib/atheneum";
import {
  buildSubjectShareUrl,
  generateShareCode,
  getPublishedSubjectMeta,
  publishSharedSubject,
} from "@/lib/sharedLibrary";
import { useAuth } from "@/hooks/useAuth";
import { useUserProfile } from "@/hooks/useUserProfile";
import { toast } from "sonner";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import {
  Share2,
  Users,
  History,
  Copy,
  Check,
  UserPlus,
  ShieldAlert,
  Calendar,
  Trash2,
  Eye,
  Edit3,
  Download,
  Ban,
  Link2Off,
  KeyRound,
} from "lucide-react";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resourceType: ResourceType;
  resourceId: string;
  resourceTitle: string;
  aliasIds?: string[];
}

function validateEmailAddress(raw: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { valid: false, error: "Please enter a valid email address." };
  }
  return { valid: true, normalized };
}

export function ShareDialog({
  open,
  onOpenChange,
  resourceType,
  resourceId,
  resourceTitle,
  aliasIds = [],
}: ShareDialogProps) {
  useAuth();
  const { displayName } = useUserProfile();
  const [activeTab, setActiveTab] = useState<"people" | "activity">("people");

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState("");
  const [selectedRole, setSelectedRole] = useState<ShareRole>("viewer");
  const [canComment, setCanComment] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [canReshare, setCanReshare] = useState(false);
  const [canDownload, setCanDownload] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [expiresInDays, setExpiresInDays] = useState<string>("never");
  const [notifyUser, setNotifyUser] = useState(true);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [isMintingLink, setIsMintingLink] = useState(false);
  const [activeShareUrl, setActiveShareUrl] = useState("");
  const [activeShareKey, setActiveShareKey] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isDirty = Boolean(open && inviteEmail.trim());
  useUnsavedChangesWarning(isDirty);

  // Subject publication context when sharing a curriculum
  const subjectQuery = useSubject(resourceType === "subject" ? resourceId : "");
  const materialsQuery = useMaterials(resourceType === "subject" ? resourceId : "");

  // Queries & Mutations
  const sharesQuery = useResourceShares(resourceType, resourceId, aliasIds);
  const activityQuery = useResourceShareActivity(resourceType, resourceId, aliasIds);
  const upsertMutation = useUpsertShare();
  const revokeMutation = useRevokeShare();

  const shares = sharesQuery.data ?? [];
  const activities = activityQuery.data ?? [];
  const activeBearerLinks = shares.filter(
    (s) => !s.grantee_email && !s.grantee_id && !s.revoked_at && !s.is_blocked,
  );

  const buildTokenizedUrl = (token: string, keyCode?: string) => {
    if (typeof window === "undefined") return "";
    if (resourceType === "subject") {
      const existingMeta = getPublishedSubjectMeta(resourceId);
      return buildSubjectShareUrl({
        subjectId: resourceId,
        shareCode: keyCode || existingMeta?.shareCode || generateShareCode(resourceId),
        token,
        record: existingMeta,
      });
    }
    const params = new URLSearchParams();
    const isHttp = resourceId.startsWith("http://") || resourceId.startsWith("https://");
    if (isHttp) {
      params.set("url", resourceId);
    } else {
      params.set("path", resourceId);
    }
    params.set("name", resourceTitle);
    params.set("token", token);
    if (keyCode) {
      params.set("key", keyCode);
    }
    return `${window.location.origin}/viewer?${params.toString()}`;
  };

  useEffect(() => {
    if (!open || !resourceId) return;
    const activeBearer = getActiveBearerShare(resourceType, resourceId, aliasIds);
    const defaultKey =
      resourceType === "subject"
        ? generateShareCode(resourceId)
        : generateLocalShareKey(resourceType, resourceId);

    if (activeBearer?.share_token) {
      const resolvedKey = activeBearer.share_key || defaultKey;
      setActiveShareKey(resolvedKey);
      setActiveShareUrl(buildTokenizedUrl(activeBearer.share_token, resolvedKey));
    } else {
      setActiveShareKey(resourceType === "subject" ? defaultKey : "");
      setActiveShareUrl("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, resourceType, resourceId, shares.length]);

  const handleCopyLink = async () => {
    setIsMintingLink(true);
    try {
      let expiresAt: string | null = null;
      if (expiresInDays !== "never") {
        const days = parseInt(expiresInDays, 10);
        if (!isNaN(days) && days > 0) {
          expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
        }
      }
      const keyCode =
        resourceType === "subject"
          ? generateShareCode(resourceId)
          : generateLocalShareKey(resourceType, resourceId);

      const minted = await upsertMutation.mutateAsync({
        resourceType,
        resourceId,
        role: "viewer",
        canView: true,
        canComment: false,
        canEdit: false,
        canReshare: false,
        canDownload: false,
        isBlocked: false,
        expiresAt,
        mintLinkToken: true,
        shareKey: keyCode,
      });
      if (!minted.shareToken) {
        throw new Error("Could not generate a secure share link.");
      }

      if (resourceType === "subject" && subjectQuery.data) {
        publishSharedSubject(
          subjectQuery.data,
          materialsQuery.data ?? [],
          displayName || "Scholar",
          "viewer",
          minted.shareToken,
        );
      }

      const link = buildTokenizedUrl(minted.shareToken, minted.shareKey || keyCode);
      setActiveShareUrl(link);
      setActiveShareKey(minted.shareKey || keyCode);
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      toast.success("Share link & key minted and copied!");
      setTimeout(() => setCopiedLink(false), 2500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to generate share link.");
    } finally {
      setIsMintingLink(false);
    }
  };

  const handleCopyKey = async () => {
    const keyToCopy =
      activeShareKey ||
      (resourceType === "subject"
        ? generateShareCode(resourceId)
        : generateLocalShareKey(resourceType, resourceId));
    if (!keyToCopy) return;
    try {
      if (resourceType === "subject" && subjectQuery.data) {
        publishSharedSubject(
          subjectQuery.data,
          materialsQuery.data ?? [],
          displayName || "Scholar",
          "viewer",
        );
      }
      await navigator.clipboard.writeText(keyToCopy);
      setCopiedKey(true);
      toast.success(`Share key ${keyToCopy} copied!`);
      setTimeout(() => setCopiedKey(false), 2200);
    } catch {
      toast.error("Failed to copy share key.");
    }
  };

  const handleRevokeActiveLinks = async () => {
    try {
      await revokeMutation.mutateAsync({
        resourceType,
        resourceId,
        aliasIds,
      });
      setActiveShareUrl("");
      toast.success("All shared links for this resource were revoked immediately.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke shared links.");
    }
  };

  // Sync role defaults
  const handleRoleChange = (role: ShareRole) => {
    setSelectedRole(role);
    if (role === "editor") {
      setCanComment(true);
      setCanEdit(true);
      setCanDownload(true);
    } else if (role === "commenter") {
      setCanComment(true);
      setCanEdit(false);
      setCanDownload(false);
    } else {
      setCanComment(false);
      setCanEdit(false);
      setCanDownload(false);
    }
  };

  const handleInvite = async () => {
    const val = validateEmailAddress(inviteEmail);
    if (!val.valid || !val.normalized) {
      const msg = val.error || "Please enter a valid email address.";
      setEmailError(msg);
      document.getElementById("share-invite-email")?.focus();
      return;
    }
    setEmailError(null);

    let expiresAt: string | null = null;
    if (expiresInDays !== "never") {
      const days = parseInt(expiresInDays, 10);
      if (!isNaN(days) && days > 0) {
        expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      }
    }

    try {
      await upsertMutation.mutateAsync({
        resourceType,
        resourceId,
        granteeEmail: val.normalized,
        role: selectedRole,
        canView: !isBlocked,
        canComment: !isBlocked && (selectedRole === "editor" || canComment),
        canEdit: !isBlocked && (selectedRole === "editor" || canEdit),
        canReshare: !isBlocked && canReshare,
        canDownload: !isBlocked && canDownload,
        isBlocked,
        expiresAt,
        notifyGrantee: notifyUser,
      });

      toast.success(
        isBlocked
          ? `User ${val.normalized} has been blocked from accessing this resource.`
          : `Shared with ${val.normalized} (${selectedRole}).`,
      );

      // Reset invite fields
      setInviteEmail("");
      setSelectedRole("viewer");
      setCanComment(false);
      setCanEdit(false);
      setCanReshare(false);
      setCanDownload(false);
      setIsBlocked(false);
      setExpiresInDays("never");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to invite user.");
    }
  };

  const handleRevoke = async (share: ShareRecord) => {
    try {
      await revokeMutation.mutateAsync({
        shareId: share.id,
        resourceType,
        resourceId,
        granteeEmail: share.grantee_email,
        notifyRevocation: notifyUser,
      });

      toast.success(`Access revoked for ${share.grantee_email || "collaborator"}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke access.");
    }
  };

  const handleToggleBlock = async (share: ShareRecord) => {
    try {
      const nextBlocked = !share.is_blocked;
      await upsertMutation.mutateAsync({
        resourceType,
        resourceId,
        granteeEmail: share.grantee_email || "",
        role: share.role,
        canView: !nextBlocked && share.can_view,
        canComment: !nextBlocked && share.can_comment,
        canEdit: !nextBlocked && share.can_edit,
        canReshare: !nextBlocked && share.can_reshare,
        canDownload: !nextBlocked && share.can_download,
        isBlocked: nextBlocked,
        expiresAt: share.expires_at,
      });

      toast.success(
        nextBlocked
          ? `Blocked ${share.grantee_email}. Deny rule active.`
          : `Unblocked ${share.grantee_email}.`,
      );
    } catch {
      toast.error("Failed to update block state.");
    }
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !upsertMutation.isPending) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) {
      setEmailError(null);
      setConfirmDiscard(false);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <DialogTitle className="font-serif text-lg font-semibold">
                Share {resourceType === "subject" ? "Curriculum" : "Document"}
              </DialogTitle>
              <DialogDescription className="text-xs line-clamp-1">
                {resourceTitle}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Top: Mint Portable Share Link & Share Key + Instant Revocation */}
        <div className="p-3.5 rounded-lg bg-muted/40 border space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-foreground truncate">
                Shareable Link &amp; Access Key
              </p>
              <p className="text-muted-foreground text-[11px] truncate">
                Works across browsers &amp; Shared Library. Personal notes remain private.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {activeBearerLinks.length > 0 && (
                <ActionTooltip label="Immediately revoke all active bearer share links">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleRevokeActiveLinks}
                    disabled={revokeMutation.isPending}
                    title={
                      revokeMutation.isPending
                        ? "Revoking active share links…"
                        : "Immediately revoke all bearer share links"
                    }
                    className="h-8 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                  >
                    <Link2Off className="h-3.5 w-3.5" />
                    <span>Revoke Links</span>
                  </Button>
                </ActionTooltip>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={handleCopyLink}
                disabled={isMintingLink}
                title={isMintingLink ? "Generating a secure share link…" : undefined}
                className="shrink-0 gap-1.5 h-8 text-xs font-medium"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {isMintingLink ? "Minting…" : copiedLink ? "Copied" : "Mint & Copy Link"}
                </span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-8">
              <Input
                readOnly
                value={activeShareUrl || "Click Mint & Copy Link to generate a shareable URL"}
                className="h-8 text-[11px] font-mono bg-background select-all"
                onClick={(e) => (e.target as HTMLInputElement).select()}
                aria-label="Shareable link URL"
              />
            </div>
            <div className="sm:col-span-4 flex items-center gap-1.5">
              <div className="flex h-8 flex-1 items-center gap-1.5 rounded-md border bg-background px-2 font-mono text-[11px] text-foreground min-w-0">
                <KeyRound className="h-3 w-3 text-primary shrink-0" />
                <span className="truncate font-semibold">
                  {activeShareKey || generateShareCode(resourceId)}
                </span>
              </div>
              <ActionTooltip label="Copy short share key">
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  onClick={handleCopyKey}
                  className="h-8 w-8 shrink-0"
                  aria-label="Copy short share key"
                >
                  {copiedKey ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
              </ActionTooltip>
            </div>
          </div>
        </div>

        {confirmDiscard && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
          >
            <span className="font-medium">Discard your unsaved email invitation?</span>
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
                  setInviteEmail("");
                  setEmailError(null);
                  setConfirmDiscard(false);
                  onOpenChange(false);
                }}
                className="h-7 px-2.5 text-xs"
              >
                Discard
              </Button>
            </div>
          </div>
        )}

        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as "people" | "activity")}
          className="mt-2"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="people" className="gap-1.5 text-xs">
              <Users className="h-3.5 w-3.5" />
              <span>Collaborators &amp; Permissions</span>
            </TabsTrigger>
            <TabsTrigger value="activity" className="gap-1.5 text-xs">
              <History className="h-3.5 w-3.5" />
              <span>Access Activity Log</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: PEOPLE & PERMISSIONS */}
          <TabsContent value="people" className="space-y-5 pt-3">
            {/* Invite Form */}
            <div className="space-y-3.5 rounded-lg border bg-card/60 p-3.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 text-primary" />
                  <span>Invite by Email</span>
                </Label>
                <div className="flex items-center gap-1.5">
                  <Switch
                    id="is-blocked-switch"
                    checked={isBlocked}
                    onCheckedChange={setIsBlocked}
                    className="scale-75"
                  />
                  <Label
                    htmlFor="is-blocked-switch"
                    className="text-[11px] text-destructive cursor-pointer font-medium"
                  >
                    Block User (Deny Wins)
                  </Label>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <Input
                    id="share-invite-email"
                    placeholder="scholar@university.edu"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (emailError) setEmailError(null);
                      if (confirmDiscard) setConfirmDiscard(false);
                    }}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? "share-invite-email-error" : undefined}
                    className={`text-xs h-9 ${emailError ? "border-destructive focus-visible:ring-destructive" : ""}`}
                  />
                  <Select
                    value={selectedRole}
                    onValueChange={(v) => handleRoleChange(v as ShareRole)}
                    disabled={isBlocked}
                  >
                    <SelectTrigger
                      className="w-full sm:w-32 h-9 text-xs"
                      title={
                        isBlocked ? "Role selection disabled while Block User is active" : undefined
                      }
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="viewer">Viewer</SelectItem>
                      <SelectItem value="commenter">Commenter</SelectItem>
                      <SelectItem value="editor">Editor</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {emailError && (
                  <p
                    id="share-invite-email-error"
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {emailError}
                  </p>
                )}
              </div>

              {/* Explicit Permission Toggles */}
              {!isBlocked && (
                <div className="pt-1 border-t space-y-2">
                  <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                    Fine-Grained Permissions
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="flex items-center gap-2 p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                      <Switch
                        checked={
                          canComment || selectedRole === "commenter" || selectedRole === "editor"
                        }
                        onCheckedChange={setCanComment}
                        disabled={selectedRole === "editor" || selectedRole === "commenter"}
                        className="scale-75"
                      />
                      <span className="text-[11px]">Can Comment</span>
                    </label>
                    <label className="flex items-center gap-2 p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                      <Switch
                        checked={canEdit || selectedRole === "editor"}
                        onCheckedChange={setCanEdit}
                        disabled={selectedRole === "editor"}
                        className="scale-75"
                      />
                      <span className="text-[11px]">Can Edit Content</span>
                    </label>
                    <label className="flex items-center gap-2 p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                      <Switch
                        checked={canReshare}
                        onCheckedChange={setCanReshare}
                        className="scale-75"
                      />
                      <span className="text-[11px]">Can Reshare with Peers</span>
                    </label>
                    <label className="flex items-center gap-2 p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                      <Switch
                        checked={canDownload || selectedRole === "editor"}
                        onCheckedChange={setCanDownload}
                        className="scale-75"
                      />
                      <span className="text-[11px]">Can Download Files</span>
                    </label>
                  </div>
                </div>
              )}

              {/* Expiry & Notify Options */}
              <div className="pt-1 border-t flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-[11px] text-muted-foreground">Expires:</span>
                  <Select value={expiresInDays} onValueChange={setExpiresInDays}>
                    <SelectTrigger className="h-7 text-[11px] w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="never">Never</SelectItem>
                      <SelectItem value="1">In 24 Hours</SelectItem>
                      <SelectItem value="7">In 7 Days</SelectItem>
                      <SelectItem value="30">In 30 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-1.5">
                  <Switch
                    id="notify-switch"
                    checked={notifyUser}
                    onCheckedChange={setNotifyUser}
                    className="scale-75"
                  />
                  <Label
                    htmlFor="notify-switch"
                    className="text-[11px] text-muted-foreground cursor-pointer"
                  >
                    Record in Share Log
                  </Label>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {!inviteEmail.trim() && !emailError ? (
                  <span id="share-grant-hint" className="text-[11px] text-muted-foreground">
                    Enter a collaborator email address above to grant access.
                  </span>
                ) : (
                  <span />
                )}
                <Button
                  size="sm"
                  onClick={handleInvite}
                  disabled={!inviteEmail.trim() || upsertMutation.isPending}
                  title={
                    upsertMutation.isPending
                      ? "Saving access rule…"
                      : !inviteEmail.trim()
                        ? "Enter an email address above first"
                        : undefined
                  }
                  aria-describedby={!inviteEmail.trim() ? "share-grant-hint" : undefined}
                  className="h-8 text-xs gap-1.5 disabled:cursor-not-allowed"
                >
                  {isBlocked ? (
                    <Ban className="h-3.5 w-3.5" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  <span>{isBlocked ? "Add Block Rule" : "Grant Access"}</span>
                </Button>
              </div>
            </div>

            {/* Collaborators List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold uppercase tracking-wider text-[10px]">
                  Active Shares ({shares.filter((s) => !s.revoked_at).length})
                </span>
                <span className="text-[10px]">Deny overrides allow rules</span>
              </div>

              {shares.length === 0 ? (
                <div className="p-6 text-center rounded-lg border border-dashed bg-muted/20 text-xs text-muted-foreground">
                  No collaborators yet. Invite someone using their email address above.
                </div>
              ) : (
                <ul className="divide-y rounded-lg border bg-card">
                  {shares.map((s) => {
                    const isRevoked = Boolean(s.revoked_at);
                    const isExpired = s.expires_at && new Date(s.expires_at).getTime() < Date.now();
                    const isBearerLink = !s.grantee_email && !s.grantee_id;

                    return (
                      <li
                        key={s.id}
                        className="p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground truncate">
                              {s.grantee_email ||
                                s.grantee_id ||
                                (isBearerLink
                                  ? `Share Link (${s.share_key || s.token_prefix || "key"})`
                                  : "Unknown")}
                            </span>
                            {s.is_blocked ? (
                              <Badge
                                variant="destructive"
                                className="text-[10px] gap-1 px-1.5 py-0"
                              >
                                <Ban className="h-3 w-3" /> Blocked
                              </Badge>
                            ) : isRevoked ? (
                              <Badge
                                variant="secondary"
                                className="text-[10px] text-muted-foreground px-1.5 py-0"
                              >
                                Revoked
                              </Badge>
                            ) : isExpired ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] text-amber-600 px-1.5 py-0"
                              >
                                Expired
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-[10px] uppercase font-semibold px-1.5 py-0"
                              >
                                {s.role}
                              </Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-muted-foreground">
                            {s.can_download && <span>Download ✓</span>}
                            {s.can_reshare && <span>Reshare ✓</span>}
                            {s.can_edit && <span>Edit ✓</span>}
                            {s.expires_at && (
                              <span className="text-amber-700 dark:text-amber-400">
                                Exp: {new Date(s.expires_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isBearerLink && (
                            <ActionTooltip
                              label={
                                s.is_blocked
                                  ? "Unblock collaborator"
                                  : "Block collaborator (Deny wins)"
                              }
                            >
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleBlock(s)}
                                aria-label={
                                  s.is_blocked ? "Unblock collaborator" : "Block collaborator"
                                }
                                className="h-7 text-[11px] px-2 text-muted-foreground hover:text-destructive"
                              >
                                <Ban className="h-3.5 w-3.5" />
                              </Button>
                            </ActionTooltip>
                          )}

                          {!isRevoked && (
                            <ActionTooltip label="Revoke access">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRevoke(s)}
                                aria-label="Revoke access"
                                className="h-7 text-[11px] px-2 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </ActionTooltip>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </TabsContent>

          {/* TAB 2: AUDIT ACTIVITY LOG */}
          <TabsContent value="activity" className="space-y-3 pt-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-[10px]">
                Access Events ({activities.length})
              </span>
              <span className="text-[10px]">Local device audit log</span>
            </div>

            {activities.length === 0 ? (
              <div className="p-6 text-center rounded-lg border border-dashed bg-muted/20 text-xs text-muted-foreground">
                No recorded activity yet. Actions such as view, download, and invitations will
                appear here.
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {activities.map((a) => (
                  <div
                    key={a.id}
                    className="p-2.5 rounded-lg border bg-card flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        {a.action === "view" && <Eye className="h-3.5 w-3.5 text-primary" />}
                        {a.action === "download" && (
                          <Download className="h-3.5 w-3.5 text-emerald-600" />
                        )}
                        {a.action === "edit" && <Edit3 className="h-3.5 w-3.5 text-blue-600" />}
                        {a.action === "invite_sent" && (
                          <UserPlus className="h-3.5 w-3.5 text-primary" />
                        )}
                        {a.action === "access_revoked" && (
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        )}
                        {a.action === "permission_changed" && (
                          <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        <span className="capitalize">{a.action.replace("_", " ")}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {a.actor_email || (a.metadata?.granteeEmail as string) || "Scholar user"}
                      </p>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {new Date(a.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
