import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useMaterials, useSubject } from "@/lib/atheneum";
import {
  buildSubjectShareUrl,
  generateShareCode,
  publishSharedSubject,
  getPublishedSubjectMeta,
  getSubjectCollaborators,
  updateCollaboratorRole,
  removeCollaborator,
  addCollaboratorByUserId,
  lookupUserProfileById,
  type SharedSubjectRecord,
  type AccessRole,
  type SubjectCollaborator,
} from "@/lib/sharedLibrary";
import { getActiveBearerShare, useUpsertShare, useRevokeShare } from "@/lib/shares";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useUnsavedChangesWarning } from "@/hooks/useUnsavedChangesWarning";
import {
  Share2,
  Copy,
  Check,
  Shield,
  Globe,
  Users,
  UserPlus,
  Trash2,
  Crown,
  MoreVertical,
  CheckCircle2,
  Sparkles,
  UserX,
  Fingerprint,
  Search,
  Lock,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface SubjectShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId: string;
  subjectName: string;
}

export function SubjectShareDialog({
  open,
  onOpenChange,
  subjectId,
  subjectName,
}: SubjectShareDialogProps) {
  const { displayName, userId } = useUserProfile();
  const subjectQuery = useSubject(subjectId);
  const materialsQuery = useMaterials(subjectId);

  const [activeTab, setActiveTab] = useState<"link" | "members">("link");
  const [shareRecord, setShareRecord] = useState<SharedSubjectRecord | null>(null);
  const [collaborators, setCollaborators] = useState<SubjectCollaborator[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMyId, setCopiedMyId] = useState(false);
  const [copiedCollabId, setCopiedCollabId] = useState<string | null>(null);
  const [mintedShareUrl, setMintedShareUrl] = useState<string>("");
  const [isMintingLink, setIsMintingLink] = useState(false);
  const upsertShareMutation = useUpsertShare();
  const revokeShareMutation = useRevokeShare();

  // New collaborator User ID form state
  const [targetUserId, setTargetUserId] = useState("");
  const [customName, setCustomName] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AccessRole>("viewer");
  const [isLookingUpUser, setIsLookingUpUser] = useState(false);
  const [resolvedProfile, setResolvedProfile] = useState<{
    found: boolean;
    displayName?: string;
  } | null>(null);
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [searchMemberQuery, setSearchMemberQuery] = useState("");
  const [formErrors, setFormErrors] = useState<{ userId?: string; email?: string }>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isDirty = Boolean(open && (targetUserId.trim() || customName.trim() || customEmail.trim()));
  useUnsavedChangesWarning(isDirty && !isAddingMember);

  const isOwner = useMemo(() => {
    if (!userId) return false;
    if (subjectQuery.data?.user_id) {
      return subjectQuery.data.user_id === userId;
    }
    if (shareRecord?.ownerId) {
      return shareRecord.ownerId === userId;
    }
    return false;
  }, [userId, subjectQuery.data?.user_id, shareRecord?.ownerId]);

  const ownerName = useMemo(() => {
    return shareRecord?.ownerName || (isOwner ? displayName || "You" : "Scholar Owner");
  }, [shareRecord?.ownerName, isOwner, displayName]);

  const shareKeyCode = useMemo(
    () => shareRecord?.shareCode || generateShareCode(subjectId),
    [shareRecord?.shareCode, subjectId],
  );

  useEffect(() => {
    if (open && subjectId) {
      const existing = getPublishedSubjectMeta(subjectId);
      setShareRecord(existing);
      setCollaborators(existing?.collaborators || getSubjectCollaborators(subjectId) || []);

      const activeBearer = getActiveBearerShare("subject", subjectId);
      if (activeBearer?.share_token) {
        setMintedShareUrl(
          buildSubjectShareUrl({
            subjectId,
            shareCode: existing?.shareCode || generateShareCode(subjectId),
            token: activeBearer.share_token,
            record: existing,
          }),
        );
      } else {
        setMintedShareUrl("");
      }
    }
  }, [open, subjectId]);

  const shareUrl =
    mintedShareUrl ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/subjects/${encodeURIComponent(subjectId)}`
      : `/subjects/${encodeURIComponent(subjectId)}`);

  const handleCopyLink = async () => {
    setIsMintingLink(true);
    try {
      const res = await upsertShareMutation.mutateAsync({
        resourceType: "subject",
        resourceId: subjectId,
        role: "viewer",
        canView: true,
        mintLinkToken: true,
        shareKey: shareKeyCode,
      });
      if (!res.shareToken) {
        throw new Error("Unable to mint a secure share link.");
      }

      let published: SharedSubjectRecord | null = getPublishedSubjectMeta(subjectId);
      if (subjectQuery.data && isOwner) {
        published = publishSharedSubject(
          subjectQuery.data,
          materialsQuery.data ?? [],
          displayName || "Scholar",
          "viewer",
          res.shareToken,
        );
        setShareRecord(published);
      }

      const fullUrl = buildSubjectShareUrl({
        subjectId,
        shareCode: published?.shareCode || shareKeyCode,
        token: res.shareToken,
        record: published,
      });
      setMintedShareUrl(fullUrl);
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
      toast.success("Portable share link & key minted and copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to mint share link");
    } finally {
      setIsMintingLink(false);
    }
  };

  const handleCopyShareCode = async () => {
    try {
      if (subjectQuery.data && isOwner) {
        const published = publishSharedSubject(
          subjectQuery.data,
          materialsQuery.data ?? [],
          displayName || "Scholar",
        );
        setShareRecord(published);
      }
      await navigator.clipboard.writeText(shareKeyCode);
      setCopiedCode(true);
      toast.success(`Share Key ${shareKeyCode} copied!`);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Failed to copy share key");
    }
  };

  const handleRevokeBearerLinks = async () => {
    try {
      await revokeShareMutation.mutateAsync({
        resourceType: "subject",
        resourceId: subjectId,
      });
      setMintedShareUrl("");
      setCopiedCode(false);
      toast.success("All active share links for this subject were revoked immediately.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke links");
    }
  };

  const handleCopyMyUserId = async () => {
    if (!userId) return;
    try {
      await navigator.clipboard.writeText(userId);
      setCopiedMyId(true);
      toast.success("Your User ID copied to clipboard!");
      setTimeout(() => setCopiedMyId(false), 2000);
    } catch {
      toast.error("Failed to copy User ID");
    }
  };

  const handleCopyCollabId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedCollabId(id);
      toast.success("Collaborator User ID copied!");
      setTimeout(() => setCopiedCollabId(null), 2000);
    } catch {
      toast.error("Failed to copy ID");
    }
  };

  const handleLookupTargetUser = async () => {
    const raw = targetUserId.trim();
    if (!raw) {
      setFormErrors((p) => ({ ...p, userId: "Please enter a User ID to look up." }));
      document.getElementById("subject-share-userid")?.focus();
      return;
    }
    setFormErrors((p) => ({ ...p, userId: undefined }));
    setIsLookingUpUser(true);
    try {
      const res = await lookupUserProfileById(raw);
      setResolvedProfile(res);
      if (res.found && res.displayName && !customName) {
        setCustomName(res.displayName);
        toast.success(`Found registered scholar: ${res.displayName}`);
      } else if (!res.found) {
        toast.info("User ID verified for manual access assignment.");
      }
    } catch {
      setResolvedProfile(null);
    } finally {
      setIsLookingUpUser(false);
    }
  };

  // Owner controls: update user access level
  const handleRoleChange = async (targetUser: SubjectCollaborator, newRole: AccessRole) => {
    if (!isOwner) {
      toast.error("Only the subject owner can modify user roles.");
      return;
    }
    const identifier = targetUser.userId || targetUser.userEmail || targetUser.userName;
    try {
      const updated = await updateCollaboratorRole(subjectId, identifier, newRole, userId);
      setCollaborators(updated);
      toast.success(`Updated ${targetUser.userName}'s access to ${formatRoleName(newRole)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update access role");
    }
  };

  // Owner controls: remove user
  const handleRemoveUser = async (targetUser: SubjectCollaborator, revokeOnly = false) => {
    if (!isOwner) {
      toast.error("Only the subject owner can remove users.");
      return;
    }
    const identifier = targetUser.userId || targetUser.userEmail || targetUser.userName;
    try {
      const updated = await removeCollaborator(subjectId, identifier, revokeOnly, userId);
      setCollaborators(updated);
      if (revokeOnly) {
        toast.info(`Revoked access for ${targetUser.userName} (ID: ${targetUser.userId || "N/A"})`);
      } else {
        toast.success(
          `Removed user (ID: ${targetUser.userId || targetUser.userName}) from this subject`,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove user");
    }
  };

  // Owner controls: add user by User ID
  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      toast.error("Only the subject owner has permission to add users.");
      return;
    }
    const cleanId = targetUserId.trim();
    const cleanEmail = customEmail.trim();
    const nextErrors: { userId?: string; email?: string } = {};
    if (!cleanId) {
      nextErrors.userId = "Please enter the collaborator's User ID.";
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = "Please enter a valid optional email address.";
    }
    if (nextErrors.userId || nextErrors.email) {
      setFormErrors(nextErrors);
      document
        .getElementById(nextErrors.userId ? "subject-share-userid" : "subject-share-email")
        ?.focus();
      return;
    }
    setFormErrors({});

    setIsAddingMember(true);
    try {
      const res = await addCollaboratorByUserId(
        subjectId,
        {
          userId: cleanId,
          userName: customName.trim() || resolvedProfile?.displayName || undefined,
          userEmail: cleanEmail || undefined,
          role: inviteRole,
        },
        userId,
      );

      setCollaborators(res.collaborators);
      setTargetUserId("");
      setCustomName("");
      setCustomEmail("");
      setResolvedProfile(null);
      setInviteRole("viewer");
      setConfirmDiscard(false);
      toast.success(`Granted ${formatRoleName(inviteRole)} to User ID: ${cleanId.slice(0, 8)}…`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add user");
    } finally {
      setIsAddingMember(false);
    }
  };

  const filteredCollaborators = useMemo(() => {
    if (!searchMemberQuery.trim()) return collaborators;
    const q = searchMemberQuery.toLowerCase();
    return collaborators.filter(
      (c) =>
        c.userName.toLowerCase().includes(q) ||
        (c.userId && c.userId.toLowerCase().includes(q)) ||
        (c.userEmail && c.userEmail.toLowerCase().includes(q)),
    );
  }, [collaborators, searchMemberQuery]);

  const activeCollaboratorsCount = useMemo(() => {
    return collaborators.filter((c) => c.status !== "revoked").length;
  }, [collaborators]);

  function formatRoleName(role: AccessRole): string {
    switch (role) {
      case "viewer":
        return "Viewer (Read-Only)";
      case "contributor":
        return "Contributor (Notes & Study)";
      case "editor":
        return "Editor (Can Add Materials)";
      default:
        return role;
    }
  }

  function getInitials(name: string): string {
    return name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  const handleOpenChange = (next: boolean) => {
    if (!next && isDirty && !isAddingMember) {
      setConfirmDiscard(true);
      return;
    }
    if (!next) {
      setFormErrors({});
      setConfirmDiscard(false);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg border-border/80 bg-card shadow-xl overflow-hidden p-0">
        <DialogHeader className="px-4 sm:px-6 pt-5 sm:pt-6 pb-2 pr-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 border border-amber-500/20">
                <Share2 className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="font-sans font-bold text-lg leading-snug">
                  Share & Access Management
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  Manage sharing and member permissions for{" "}
                  <strong className="text-foreground font-semibold">"{subjectName}"</strong>
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Global User Identity Banner */}
        <div className="mx-6 px-3 py-2 rounded-lg bg-muted/40 border border-border/60 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <Fingerprint className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="text-muted-foreground">Your User ID:</span>
            <code className="font-mono text-[11px] font-medium text-foreground truncate max-w-[180px] sm:max-w-[220px]">
              {userId || "Guest"}
            </code>
          </div>
          {userId && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCopyMyUserId}
              className="h-6 text-[11px] px-2 text-primary hover:text-primary gap-1 shrink-0"
            >
              {copiedMyId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedMyId ? "Copied" : "Copy ID"}</span>
            </Button>
          )}
        </div>

        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as "link" | "members")}
          className="w-full"
        >
          <div className="px-6 border-b border-border/60">
            <TabsList className="grid w-full grid-cols-2 bg-muted/50 p-1 h-9">
              <TabsTrigger value="link" className="text-xs gap-1.5 data-[state=active]:shadow-xs">
                <Globe className="h-3.5 w-3.5" />
                <span>Share Link & Code</span>
              </TabsTrigger>
              <TabsTrigger
                value="members"
                className="text-xs gap-1.5 data-[state=active]:shadow-xs"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Users & Access</span>
                {activeCollaboratorsCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-1 h-4 px-1.5 text-[10px] bg-primary/10 text-primary font-mono font-bold"
                  >
                    {activeCollaboratorsCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </div>

          {/* TAB 1: Share Link & Code */}
          <TabsContent value="link" className="space-y-4 px-6 py-4 mt-0">
            {/* Share Link Copy Card */}
            <div className="space-y-2 rounded-xl border border-border/80 bg-background/70 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="share-link-input"
                  className="text-xs font-semibold text-foreground flex items-center gap-1.5"
                >
                  <Globe className="h-3.5 w-3.5 text-primary" />
                  <span>Unguessable Share Link</span>
                </Label>
                <Badge
                  variant="secondary"
                  className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                >
                  CSPRNG Token Protected
                </Badge>
              </div>

              <div className="flex gap-2">
                <Input
                  id="share-link-input"
                  readOnly
                  value={
                    mintedShareUrl
                      ? shareUrl
                      : "Click Mint & Copy Link to generate a secure share URL"
                  }
                  className="font-mono text-xs h-9 bg-card border-border/80 select-all"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <Button
                  type="button"
                  size="sm"
                  onClick={handleCopyLink}
                  disabled={isMintingLink || !isOwner}
                  title={
                    isMintingLink
                      ? "Minting secure link…"
                      : !isOwner
                        ? "Only the subject owner can mint new share links"
                        : undefined
                  }
                  className="shrink-0 h-9 px-3 gap-1.5 shadow-scholar disabled:cursor-not-allowed"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{isMintingLink ? "Minting…" : "Mint & Copy"}</span>
                    </>
                  )}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
                <div className="flex items-center gap-1.5 min-w-0">
                  <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-[11px] text-muted-foreground">Share Key:</span>
                  <code className="font-mono text-xs font-bold text-foreground bg-muted px-2 py-0.5 rounded select-all">
                    {shareKeyCode}
                  </code>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyShareCode}
                  className="h-7 px-2 text-xs gap-1 shrink-0"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span>Key Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Key</span>
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Immediate Link Revocation Card */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card p-3 shadow-2xs">
              <div>
                <span className="text-[11px] text-muted-foreground block">
                  Immediate Link Control
                </span>
                <span className="text-xs font-medium text-foreground">
                  {copiedCode ? "Link active" : "Revoke all previously copied links instantly"}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRevokeBearerLinks}
                disabled={!isOwner}
                title={!isOwner ? "Only the subject owner can revoke share links" : undefined}
                className="h-8 text-xs gap-1.5 text-destructive hover:text-destructive shrink-0 disabled:cursor-not-allowed"
              >
                <Trash2 className="h-3 w-3" />
                <span>Revoke Links</span>
              </Button>
            </div>

            {/* Access & Permission Rules */}
            <div className="rounded-xl border border-border/70 bg-muted/30 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Shield className="h-3.5 w-3.5 text-primary" />
                <span>Owner Authority & User ID Access</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-muted-foreground">
                <div className="rounded-lg bg-card/60 p-2 border border-border/60">
                  <div className="font-semibold text-foreground flex items-center gap-1">
                    <Crown className="h-3 w-3 text-amber-500" />
                    <span>Owner-Only Authority</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed">
                    Only the subject owner can add or remove users by User ID and modify their roles
                    anytime.
                  </p>
                </div>
                <div className="rounded-lg bg-card/60 p-2 border border-border/60">
                  <div className="font-semibold text-foreground flex items-center gap-1">
                    <Users className="h-3 w-3 text-primary" />
                    <span>User ID Assignment</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed">
                    Assign granular access (Viewer, Contributor, Editor) directly to any scholar's
                    unique User ID.
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: Members & Access Control */}
          <TabsContent value="members" className="space-y-4 px-6 py-4 mt-0">
            {/* Non-Owner Notice */}
            {!isOwner && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">Owner-Managed Access</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Only the subject owner (<strong>{ownerName}</strong>) has permission to add or
                    remove users based on User ID or adjust access permissions.
                  </p>
                </div>
              </div>
            )}

            {confirmDiscard && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground"
              >
                <span className="font-medium">Discard your unsaved collaborator entry?</span>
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
                      setTargetUserId("");
                      setCustomName("");
                      setCustomEmail("");
                      setFormErrors({});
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

            {/* Add User by User ID Form (Owner only) */}
            {isOwner && (
              <form
                noValidate
                onSubmit={handleAddCollaborator}
                className="rounded-xl border border-border/80 bg-background/70 p-3 shadow-2xs space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5 text-primary" />
                    <span>Add User by User ID</span>
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[9px] font-mono text-amber-600 dark:text-amber-400 border-amber-500/30"
                  >
                    Owner Authority
                  </Badge>
                </div>

                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          id="subject-share-userid"
                          placeholder="User ID (e.g. 550e8400-e29b-41d4-a716-446655440000)"
                          value={targetUserId}
                          onChange={(e) => {
                            setTargetUserId(e.target.value);
                            setResolvedProfile(null);
                            if (formErrors.userId)
                              setFormErrors((p) => ({ ...p, userId: undefined }));
                            if (confirmDiscard) setConfirmDiscard(false);
                          }}
                          aria-invalid={Boolean(formErrors.userId)}
                          aria-describedby={
                            formErrors.userId ? "subject-share-userid-error" : undefined
                          }
                          className={cn(
                            "h-8 text-xs font-mono bg-card pr-8",
                            formErrors.userId &&
                              "border-destructive focus-visible:ring-destructive",
                          )}
                        />
                        {targetUserId.trim().length >= 8 && (
                          <ActionTooltip label="Verify User ID">
                            <button
                              type="button"
                              onClick={handleLookupTargetUser}
                              disabled={isLookingUpUser}
                              aria-label="Verify User ID"
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary cursor-pointer"
                            >
                              <Search className="h-3.5 w-3.5" />
                            </button>
                          </ActionTooltip>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleLookupTargetUser}
                        disabled={isLookingUpUser || !targetUserId.trim()}
                        title={
                          isLookingUpUser
                            ? "Checking User ID…"
                            : !targetUserId.trim()
                              ? "Enter a User ID first to look it up"
                              : undefined
                        }
                        className="h-8 text-xs px-2.5 shrink-0 disabled:cursor-not-allowed"
                      >
                        {isLookingUpUser ? "Checking…" : "Lookup"}
                      </Button>
                    </div>
                    {formErrors.userId && (
                      <p
                        id="subject-share-userid-error"
                        role="alert"
                        className="text-xs font-medium text-destructive"
                      >
                        {formErrors.userId}
                      </p>
                    )}
                  </div>

                  {resolvedProfile && (
                    <div className="flex items-center gap-1.5 text-[11px] px-2 py-1 rounded bg-muted/60 border border-border/60">
                      {resolvedProfile.found ? (
                        <>
                          <Sparkles className="h-3 w-3 text-emerald-500 shrink-0" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            Verified Scholar: {resolvedProfile.displayName || "Registered Profile"}
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          Custom User ID entered. You can provide a display label below.
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-4">
                      <Input
                        placeholder="Display Name (optional)"
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        aria-label="Optional collaborator display name"
                        className="h-8 text-xs bg-card"
                      />
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                      <Input
                        id="subject-share-email"
                        placeholder="Email (optional)"
                        type="email"
                        value={customEmail}
                        onChange={(e) => {
                          setCustomEmail(e.target.value);
                          if (formErrors.email) setFormErrors((p) => ({ ...p, email: undefined }));
                        }}
                        aria-label="Optional collaborator email"
                        aria-invalid={Boolean(formErrors.email)}
                        aria-describedby={
                          formErrors.email ? "subject-share-email-error" : undefined
                        }
                        className={cn(
                          "h-8 text-xs bg-card",
                          formErrors.email && "border-destructive focus-visible:ring-destructive",
                        )}
                      />
                      {formErrors.email && (
                        <p
                          id="subject-share-email-error"
                          role="alert"
                          className="text-[11px] font-medium text-destructive"
                        >
                          {formErrors.email}
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-4 flex gap-1.5">
                      <Select
                        value={inviteRole}
                        onValueChange={(val) => setInviteRole(val as AccessRole)}
                      >
                        <SelectTrigger className="h-8 text-xs bg-card flex-1">
                          <SelectValue placeholder="Role" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="viewer" className="text-xs">
                            Viewer
                          </SelectItem>
                          <SelectItem value="contributor" className="text-xs">
                            Contributor
                          </SelectItem>
                          <SelectItem value="editor" className="text-xs">
                            Editor
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={isAddingMember || !targetUserId.trim()}
                        title={
                          isAddingMember
                            ? "Adding collaborator…"
                            : !targetUserId.trim()
                              ? "Enter a collaborator User ID first"
                              : undefined
                        }
                        className="h-8 px-2.5 text-xs shadow-scholar disabled:cursor-not-allowed"
                      >
                        Grant
                      </Button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {/* Members List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Users with Access ({collaborators.length + 1})</span>
                </span>
                {collaborators.length > 2 && (
                  <Input
                    placeholder="Filter by name or User ID…"
                    value={searchMemberQuery}
                    onChange={(e) => setSearchMemberQuery(e.target.value)}
                    className="h-6 w-36 text-[10px] bg-card"
                  />
                )}
              </div>

              <div className="max-h-[220px] overflow-y-auto space-y-1.5 pr-1">
                {/* Subject Owner Card */}
                <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar className="h-8 w-8 border border-amber-500/30 bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-xs">
                      <AvatarFallback>{getInitials(ownerName)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-foreground truncate">
                          {ownerName} {isOwner ? "(You)" : ""}
                        </span>
                        <Badge
                          variant="secondary"
                          className="h-4 px-1.5 text-[9px] bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold gap-0.5"
                        >
                          <Crown className="h-2.5 w-2.5" />
                          Owner
                        </Badge>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground truncate block">
                        ID: {shareRecord?.ownerId || userId || "Master"} • Subject Owner
                      </span>
                    </div>
                  </div>

                  <span className="text-[10px] font-mono text-muted-foreground px-2 py-0.5 rounded bg-card border border-border/50 shrink-0">
                    Owner
                  </span>
                </div>

                {/* Other Collaborators / Users */}
                {filteredCollaborators.map((collab, index) => {
                  const isRevoked = collab.status === "revoked";
                  const collabId = collab.userId || "N/A";
                  const isThisMe = Boolean(userId && collab.userId === userId);

                  return (
                    <div
                      key={collab.userId || collab.userEmail || `${collab.userName}-${index}`}
                      className={`flex items-center justify-between rounded-xl border p-2.5 transition-colors ${
                        isRevoked
                          ? "border-red-500/20 bg-red-500/5 opacity-60"
                          : "border-border/70 bg-card hover:border-border"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-8 w-8 border border-border/60 bg-primary/10 text-primary font-semibold text-xs">
                          <AvatarFallback>{getInitials(collab.userName)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-foreground truncate">
                              {collab.userName} {isThisMe ? "(You)" : ""}
                            </span>
                            {isRevoked && (
                              <Badge
                                variant="destructive"
                                className="h-4 px-1.5 text-[9px] font-semibold"
                              >
                                Revoked
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                            <span className="font-mono truncate max-w-[140px]">ID: {collabId}</span>
                            {collab.userId && (
                              <ActionTooltip label="Copy collaborator User ID">
                                <button
                                  type="button"
                                  onClick={() => handleCopyCollabId(collab.userId!)}
                                  aria-label={`Copy User ID for ${collab.userName}`}
                                  className="text-muted-foreground hover:text-primary shrink-0 cursor-pointer"
                                >
                                  {copiedCollabId === collab.userId ? (
                                    <Check className="h-2.5 w-2.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5" />
                                  )}
                                </button>
                              </ActionTooltip>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Access Role Selector (Only Owner can edit, others see Badge) */}
                        {isOwner ? (
                          <Select
                            value={collab.role}
                            disabled={isRevoked}
                            onValueChange={(val) => handleRoleChange(collab, val as AccessRole)}
                          >
                            <SelectTrigger
                              className="h-7 text-[11px] w-[100px] sm:w-[110px] bg-background"
                              title={
                                isRevoked
                                  ? "Reactivate user before changing access role"
                                  : undefined
                              }
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="viewer" className="text-xs">
                                Viewer
                              </SelectItem>
                              <SelectItem value="contributor" className="text-xs">
                                Contributor
                              </SelectItem>
                              <SelectItem value="editor" className="text-xs">
                                Editor
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className="text-[10px] font-medium capitalize">
                            {formatRoleName(collab.role)}
                          </Badge>
                        )}

                        {/* User Options Dropdown (Owner Only) */}
                        {isOwner && (
                          <DropdownMenu>
                            <ActionTooltip label={`Manage access for ${collab.userName}`}>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Manage access for ${collab.userName}`}
                                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                >
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                            </ActionTooltip>
                            <DropdownMenuContent align="end" className="w-48 text-xs">
                              {isRevoked ? (
                                <DropdownMenuItem
                                  onClick={() => handleRoleChange(collab, collab.role)}
                                  className="text-emerald-600 gap-1.5 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Reactivate User ID</span>
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  onClick={() => handleRemoveUser(collab, true)}
                                  className="text-amber-600 gap-1.5 cursor-pointer"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  <span>Revoke Access for ID</span>
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => handleRemoveUser(collab, false)}
                                className="text-destructive focus:text-destructive gap-1.5 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Remove User ID</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  );
                })}

                {filteredCollaborators.length === 0 && (
                  <div className="rounded-xl border border-dashed border-border/80 p-4 text-center">
                    <Users className="h-5 w-5 text-muted-foreground mx-auto mb-1 opacity-50" />
                    <p className="text-xs font-semibold text-foreground">No other users yet</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 max-w-xs mx-auto">
                      {isOwner
                        ? "Enter a peer's User ID above to grant them Viewer, Contributor, or Editor access."
                        : "Only the subject owner can add other users to this subject."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between px-4 sm:px-6 py-3 border-t border-border/60 bg-muted/20">
          <span className="text-[10px] text-muted-foreground font-mono">
            Subject ID: {subjectId.slice(0, 8)}…
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            className="h-8 px-4 text-xs lossless-press"
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
