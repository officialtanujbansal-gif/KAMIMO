import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getActiveUserId } from "@/lib/userPrivateState";

export type ResourceType = "subject" | "document";
export type ShareRole = "viewer" | "commenter" | "editor";

export interface ShareRecord {
  id: string;
  owner_id: string;
  resource_type: ResourceType;
  resource_id: string;
  grantee_id: string | null;
  grantee_email: string | null;
  role: ShareRole;
  can_view: boolean;
  can_comment: boolean;
  can_edit: boolean;
  can_reshare: boolean;
  can_download: boolean;
  is_blocked: boolean;
  token_prefix?: string | null;
  share_token?: string | null;
  share_key?: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
  grantee_profile?: {
    display_name?: string;
    avatar?: string;
  };
}

export interface ShareActivityRecord {
  id: string;
  share_id: string | null;
  resource_type: string;
  resource_id: string;
  actor_id: string | null;
  actor_email: string | null;
  action:
    | "view"
    | "comment"
    | "edit"
    | "download"
    | "invite_sent"
    | "invite_accepted"
    | "access_revoked"
    | "permission_changed";
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface SharedWithMeItem {
  share: ShareRecord;
  resourceType: ResourceType;
  resourceId: string;
  title: string;
  description?: string;
  color?: string;
  ownerName?: string;
  ownerEmail?: string;
  materialsCount?: number;
}

const SHARES_STORAGE_KEY = "atheneum_shares_v2";
const SHARE_ACTIVITY_KEY = "atheneum_share_activity_v2";

function readSharesStore(): ShareRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SHARES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ShareRecord[]) : [];
  } catch {
    return [];
  }
}

function writeSharesStore(rows: ShareRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SHARES_STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // ignore
  }
}

function readActivityStore(): ShareActivityRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SHARE_ACTIVITY_KEY);
    return raw ? (JSON.parse(raw) as ShareActivityRecord[]) : [];
  } catch {
    return [];
  }
}

function writeActivityStore(rows: ShareActivityRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SHARE_ACTIVITY_KEY, JSON.stringify(rows.slice(0, 200)));
  } catch {
    // ignore
  }
}

function buildResourceIdSet(resourceId?: string, aliasIds: string[] = []): Set<string> {
  const ids = new Set<string>();
  if (resourceId?.trim()) ids.add(resourceId.trim());
  for (const a of aliasIds) {
    if (a?.trim()) ids.add(a.trim());
  }
  return ids;
}

export function generateLocalShareToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `shr_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
}

export function generateLocalShareKey(resourceType: ResourceType, resourceId: string): string {
  const cleanId = resourceId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  const prefix = resourceType === "document" ? "DOC" : "SHR";
  return `${prefix}-${cleanId || "PEER"}`;
}

export function isShareRecordActive(share: ShareRecord): boolean {
  if (share.revoked_at || share.is_blocked) return false;
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) return false;
  return true;
}

export function getActiveBearerShare(
  resourceType: ResourceType,
  resourceId?: string,
  aliasIds: string[] = [],
): ShareRecord | null {
  if (!resourceId) return null;
  const idSet = buildResourceIdSet(resourceId, aliasIds);
  const all = readSharesStore();
  return (
    all.find(
      (s) =>
        s.resource_type === resourceType &&
        idSet.has(s.resource_id) &&
        !s.grantee_email &&
        !s.grantee_id &&
        isShareRecordActive(s),
    ) || null
  );
}

export function verifyShareLinkAccess(
  resourceType: ResourceType,
  resourceId?: string,
  token?: string | null,
  aliasIds: string[] = [],
): {
  valid: boolean;
  reason?: "revoked" | "expired" | "blocked";
  share?: ShareRecord;
} {
  if (!token?.trim()) {
    return { valid: true };
  }
  const cleanToken = token.trim();
  const cleanPrefix = cleanToken.slice(0, 8);
  const idSet = buildResourceIdSet(resourceId, aliasIds);
  const all = readSharesStore().filter(
    (s) => s.resource_type === resourceType && (idSet.size === 0 || idSet.has(s.resource_id)),
  );

  // 1. Exact token or token prefix match stored on this device
  const matched = all.find(
    (s) =>
      (s.share_token && s.share_token === cleanToken) ||
      (!s.share_token && s.token_prefix && s.token_prefix === cleanPrefix),
  );

  if (matched) {
    if (matched.is_blocked) return { valid: false, reason: "blocked", share: matched };
    if (matched.revoked_at) return { valid: false, reason: "revoked", share: matched };
    if (matched.expires_at && new Date(matched.expires_at).getTime() <= Date.now()) {
      return { valid: false, reason: "expired", share: matched };
    }
    return { valid: true, share: matched };
  }

  // 2. Legacy records without saved token_prefix: if bearer records exist on this device and ALL are revoked/expired
  const bearerShares = all.filter((s) => !s.grantee_email && !s.grantee_id);
  if (bearerShares.length > 0 && bearerShares.every((s) => !isShareRecordActive(s))) {
    const latest = bearerShares[0]!;
    if (latest.is_blocked) return { valid: false, reason: "blocked", share: latest };
    if (latest.revoked_at) return { valid: false, reason: "revoked", share: latest };
    return { valid: false, reason: "expired", share: latest };
  }

  return { valid: true };
}

export async function logShareActivity(params: {
  shareId?: string | null;
  resourceType: ResourceType;
  resourceId: string;
  action: ShareActivityRecord["action"];
  metadata?: Record<string, unknown>;
}) {
  const userId = getActiveUserId();
  const list = readActivityStore();
  list.unshift({
    id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    share_id: params.shareId || null,
    resource_type: params.resourceType,
    resource_id: params.resourceId,
    actor_id: userId,
    actor_email: null,
    action: params.action,
    metadata: params.metadata || {},
    created_at: new Date().toISOString(),
  });
  writeActivityStore(list);
}

export function useResourceShares(
  resourceType: ResourceType,
  resourceId?: string,
  aliasIds: string[] = [],
) {
  const aliasKey = aliasIds.filter(Boolean).join("|");
  return useQuery({
    queryKey: ["shares", resourceType, resourceId, aliasKey],
    enabled: Boolean(resourceId),
    queryFn: async (): Promise<ShareRecord[]> => {
      if (!resourceId) return [];
      const idSet = buildResourceIdSet(resourceId, aliasIds);
      const all = readSharesStore();
      return all.filter((s) => s.resource_type === resourceType && idSet.has(s.resource_id));
    },
  });
}

export function useResourceShareActivity(
  resourceType: ResourceType,
  resourceId?: string,
  aliasIds: string[] = [],
) {
  const aliasKey = aliasIds.filter(Boolean).join("|");
  return useQuery({
    queryKey: ["shares_activity", resourceType, resourceId, aliasKey],
    enabled: Boolean(resourceId),
    queryFn: async (): Promise<ShareActivityRecord[]> => {
      if (!resourceId) return [];
      const idSet = buildResourceIdSet(resourceId, aliasIds);
      return readActivityStore().filter(
        (a) => a.resource_type === resourceType && idSet.has(a.resource_id),
      );
    },
  });
}

export function useSharedWithMe() {
  const currentUserId = getActiveUserId();
  return useQuery({
    queryKey: ["shared-with-me", currentUserId],
    queryFn: async (): Promise<SharedWithMeItem[]> => {
      const all = readSharesStore();
      return all
        .filter((s) => s.grantee_id === currentUserId && isShareRecordActive(s))
        .map((s) => ({
          share: s,
          resourceType: s.resource_type,
          resourceId: s.resource_id,
          title: s.resource_id,
          color: "#2563EB",
          ownerName: "Scholar Peer",
        }));
    },
  });
}

export function useUpsertShare() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: {
      resourceType: ResourceType;
      resourceId: string;
      granteeEmail?: string;
      granteeId?: string;
      role: ShareRole;
      canView?: boolean;
      canComment?: boolean;
      canEdit?: boolean;
      canReshare?: boolean;
      canDownload?: boolean;
      isBlocked?: boolean;
      expiresAt?: string | null;
      notifyGrantee?: boolean;
      mintLinkToken?: boolean;
      shareKey?: string;
    }): Promise<ShareRecord & { shareToken?: string; shareKey?: string }> => {
      const userId = getActiveUserId();
      const now = new Date().toISOString();
      const shareToken = payload.mintLinkToken ? generateLocalShareToken() : undefined;
      const shareKey =
        payload.shareKey ||
        (payload.mintLinkToken
          ? generateLocalShareKey(payload.resourceType, payload.resourceId)
          : undefined);
      const all = readSharesStore();

      const record: ShareRecord = {
        id: `shr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        owner_id: userId,
        resource_type: payload.resourceType,
        resource_id: payload.resourceId,
        grantee_id: payload.granteeId || null,
        grantee_email: payload.granteeEmail || null,
        role: payload.role,
        can_view: payload.canView ?? !payload.isBlocked,
        can_comment: payload.canComment ?? false,
        can_edit: payload.canEdit ?? false,
        can_reshare: payload.canReshare ?? false,
        can_download: payload.canDownload ?? false,
        is_blocked: Boolean(payload.isBlocked),
        token_prefix: shareToken ? shareToken.slice(0, 8) : null,
        share_token: shareToken || null,
        share_key: shareKey || null,
        expires_at: payload.expiresAt || null,
        revoked_at: null,
        created_at: now,
        updated_at: now,
      };

      const filtered = all.filter(
        (existing) =>
          !(
            existing.resource_type === payload.resourceType &&
            existing.resource_id === payload.resourceId &&
            payload.granteeEmail &&
            existing.grantee_email === payload.granteeEmail
          ),
      );
      filtered.unshift(record);
      writeSharesStore(filtered);

      await logShareActivity({
        shareId: record.id,
        resourceType: payload.resourceType,
        resourceId: payload.resourceId,
        action: "invite_sent",
        metadata: {
          granteeEmail: payload.granteeEmail,
          shareKey,
        },
      });

      return { ...record, shareToken, shareKey };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shares"] });
      void queryClient.invalidateQueries({ queryKey: ["shares_activity"] });
      void queryClient.invalidateQueries({ queryKey: ["shared-with-me"] });
    },
  });
}

export function useRevokeShare() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      shareId?: string;
      resourceType: ResourceType;
      resourceId: string;
      aliasIds?: string[];
      granteeEmail?: string | null;
      notifyRevocation?: boolean;
    }) => {
      const now = new Date().toISOString();
      const idSet = buildResourceIdSet(params.resourceId, params.aliasIds);
      const updated = readSharesStore().map((s) => {
        if (params.shareId && s.id === params.shareId) {
          return { ...s, revoked_at: now, updated_at: now };
        }
        if (
          !params.shareId &&
          s.resource_type === params.resourceType &&
          idSet.has(s.resource_id) &&
          !s.grantee_email &&
          !s.grantee_id
        ) {
          return { ...s, revoked_at: now, updated_at: now };
        }
        return s;
      });
      writeSharesStore(updated);

      await logShareActivity({
        shareId: params.shareId,
        resourceType: params.resourceType,
        resourceId: params.resourceId,
        action: "access_revoked",
        metadata: { granteeEmail: params.granteeEmail },
      });
      return true;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["shares"] });
      void queryClient.invalidateQueries({ queryKey: ["shares_activity"] });
      void queryClient.invalidateQueries({ queryKey: ["shared-with-me"] });
    },
  });
}
