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

export function generateLocalShareToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `shr_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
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

export function useResourceShares(resourceType: ResourceType, resourceId?: string) {
  return useQuery({
    queryKey: ["shares", resourceType, resourceId],
    enabled: Boolean(resourceId),
    queryFn: async (): Promise<ShareRecord[]> => {
      if (!resourceId) return [];
      const all = readSharesStore();
      return all.filter((s) => s.resource_type === resourceType && s.resource_id === resourceId);
    },
  });
}

export function useResourceShareActivity(resourceType: ResourceType, resourceId?: string) {
  return useQuery({
    queryKey: ["shares_activity", resourceType, resourceId],
    enabled: Boolean(resourceId),
    queryFn: async (): Promise<ShareActivityRecord[]> => {
      if (!resourceId) return [];
      return readActivityStore().filter(
        (a) => a.resource_type === resourceType && a.resource_id === resourceId,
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
        .filter(
          (s) =>
            s.grantee_id === currentUserId &&
            !s.revoked_at &&
            !s.is_blocked &&
            (!s.expires_at || new Date(s.expires_at).getTime() > Date.now()),
        )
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
    }): Promise<ShareRecord & { shareToken?: string }> => {
      const userId = getActiveUserId();
      const now = new Date().toISOString();
      const shareToken = payload.mintLinkToken ? generateLocalShareToken() : undefined;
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
        metadata: { granteeEmail: payload.granteeEmail },
      });

      return { ...record, shareToken };
    },
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["shares", variables.resourceType, variables.resourceId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["shares_activity", variables.resourceType, variables.resourceId],
      });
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
      granteeEmail?: string | null;
      notifyRevocation?: boolean;
    }) => {
      const now = new Date().toISOString();
      const updated = readSharesStore().map((s) => {
        if (params.shareId && s.id === params.shareId) {
          return { ...s, revoked_at: now, updated_at: now };
        }
        if (
          !params.shareId &&
          s.resource_type === params.resourceType &&
          s.resource_id === params.resourceId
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
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["shares", variables.resourceType, variables.resourceId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["shares_activity", variables.resourceType, variables.resourceId],
      });
      void queryClient.invalidateQueries({ queryKey: ["shared-with-me"] });
    },
  });
}
