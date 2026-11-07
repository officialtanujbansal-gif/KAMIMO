import type { Subject, Material } from "@/lib/atheneum";
import { supabase } from "@/integrations/supabase/client";
import {
  publishSharedSubjectServerFn,
  lookupSharedSubjectServerFn,
  lookupUserProfileByIdServerFn,
  registerSubjectCollaboratorServerFn,
  updateCollaboratorRoleServerFn,
  removeSubjectCollaboratorServerFn,
  addSubjectCollaboratorServerFn,
  type SharedSubjectServerPayload,
  type AccessRole,
  type SubjectCollaborator,
} from "@/lib/shared.functions";

export type { AccessRole, SubjectCollaborator };

/**
 * Look up a profile by User ID (UUID)
 */
export async function lookupUserProfileById(targetUserId: string): Promise<{
  found: boolean;
  userId: string;
  displayName?: string;
  email?: string;
}> {
  if (!targetUserId?.trim()) {
    return { found: false, userId: "" };
  }
  try {
    const res = await lookupUserProfileByIdServerFn({
      data: { targetUserId: targetUserId.trim() },
    });
    if (res?.found) {
      return res;
    }
  } catch (err) {
    console.warn("[SharedLibrary] lookupUserProfileById serverFn error:", err);
  }

  // Direct Supabase lookup fallback
  try {
    const { data } = await supabase
      .from("profiles")
      .select("id, display_name")
      .eq("id", targetUserId.trim())
      .maybeSingle();

    if (data) {
      return {
        found: true,
        userId: data.id,
        displayName: data.display_name || undefined,
      };
    }
  } catch (err) {
    console.warn("[SharedLibrary] lookupUserProfileById supabase fallback notice:", err);
  }

  return { found: false, userId: targetUserId.trim() };
}

/**
 * Shared Library Registry & Retrieval Management
 *
 * Separation & Access Control:
 * - Personal Vault (Dashboard) holds user-created subjects.
 * - Shared Library (/shared) holds peer subjects.
 * - Subject Owner controls access types (Viewer, Contributor, Editor) and can remove users.
 * - Receivers receive granted permissions dynamically based on the owner's settings.
 */

export interface SharedSubjectRecord {
  id: string; // The original subjectId
  shareCode: string;
  name: string;
  description: string | null;
  color: string;
  ownerId: string;
  ownerName: string;
  sharedAt: string;
  materials?: Material[];
  collaborators?: SubjectCollaborator[];
  defaultAccessRole?: AccessRole;
}

const SHARED_REGISTRY_KEY = "atheneum_shared_registry_v2";
const RETRIEVED_SUBJECTS_KEY = "atheneum_retrieved_shared_subjects_v2";
const RECENT_ACCESS_KEY = "atheneum_recent_access";

export interface RecentAccessItem {
  subjectId: string;
  subjectName: string;
  subjectColor: string;
  materialId?: string;
  materialTitle?: string;
  materialKind?: "video" | "playlist" | "document";
  timestamp: number;
}

export function recordRecentAccess(item: Omit<RecentAccessItem, "timestamp">) {
  if (typeof window === "undefined") return;
  try {
    const record: RecentAccessItem = {
      ...item,
      timestamp: Date.now(),
    };
    localStorage.setItem(RECENT_ACCESS_KEY, JSON.stringify(record));
  } catch {
    // Ignore localStorage errors
  }
}

export function getRecentAccess(): RecentAccessItem | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(RECENT_ACCESS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as RecentAccessItem;
  } catch {
    return null;
  }
}

/* =========================================================================
 * 1. Owner Publishing / Share Generation
 * ========================================================================= */

/** Get the registry of all published shared subjects on this instance */
export function getSharedRegistry(): Record<string, SharedSubjectRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SHARED_REGISTRY_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SharedSubjectRecord>;
  } catch {
    return {};
  }
}

function saveSharedRegistry(map: Record<string, SharedSubjectRecord>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SHARED_REGISTRY_KEY, JSON.stringify(map));
  } catch {
    // Ignore localStorage errors
  }
}

/** Generate a clean share code for a subject (e.g. SHR-ABC123) */
export function generateShareCode(subjectId: string): string {
  const cleanId = subjectId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  return `SHR-${cleanId || "PEER"}`;
}

/** Publish / Share a subject so it can be retrieved by peers across browsers/accounts */
export function publishSharedSubject(
  subject: Subject,
  materials: Material[] = [],
  ownerName: string = "Scholar",
  defaultAccessRole: AccessRole = "viewer",
): SharedSubjectRecord {
  const registry = getSharedRegistry();
  const shareCode = generateShareCode(subject.id);
  const existing = registry[subject.id] || registry[shareCode];

  const record: SharedSubjectRecord = {
    id: subject.id,
    shareCode,
    name: subject.name,
    description: subject.description,
    color: subject.color,
    ownerId: subject.user_id,
    ownerName: ownerName || "Scholar",
    sharedAt: existing?.sharedAt || new Date().toISOString(),
    materials,
    collaborators: existing?.collaborators || [],
    defaultAccessRole: existing?.defaultAccessRole || defaultAccessRole,
  };

  // Save to local registry
  registry[subject.id] = record;
  registry[shareCode] = record;
  registry[shareCode.toUpperCase()] = record;
  saveSharedRegistry(registry);

  // Broadcast / register on server so external browsers can query it
  publishSharedSubjectServerFn({
    data: {
      id: record.id,
      shareCode: record.shareCode,
      name: record.name,
      description: record.description,
      color: record.color,
      ownerId: record.ownerId,
      ownerName: record.ownerName,
      sharedAt: record.sharedAt,
      materials: record.materials ?? [],
      collaborators: record.collaborators,
      defaultAccessRole: record.defaultAccessRole,
    },
  }).catch((err) => {
    console.warn("[SharedLibrary] Server publish registration background notice:", err);
  });

  return record;
}

/** Unshare / revoke sharing for a subject */
export function unpublishSharedSubject(subjectId: string) {
  const registry = getSharedRegistry();
  const existing = registry[subjectId];
  if (existing) {
    delete registry[existing.shareCode];
  }
  delete registry[subjectId];
  saveSharedRegistry(registry);
}

/** Get share metadata for a subject if the current user published it */
export function getPublishedSubjectMeta(subjectId: string): SharedSubjectRecord | null {
  const registry = getSharedRegistry();
  if (registry[subjectId]) return registry[subjectId];
  if (registry[subjectId.toUpperCase()]) return registry[subjectId.toUpperCase()];
  for (const val of Object.values(registry)) {
    if (
      val.id === subjectId ||
      (val.shareCode && val.shareCode.toUpperCase() === subjectId.toUpperCase())
    ) {
      return val;
    }
  }
  return null;
}

/* =========================================================================
 * 2. Collaborator & Access Management (Owner Controls & Access Checking)
 * ========================================================================= */

/** Get all collaborators/users for a specific subject */
export function getSubjectCollaborators(subjectId: string): SubjectCollaborator[] {
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  return subject?.collaborators ?? [];
}

/** Save updated collaborator list for a subject locally and synchronize */
export function saveSubjectCollaborators(subjectId: string, collaborators: SubjectCollaborator[]) {
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  if (!subject) return;

  subject.collaborators = collaborators;
  registry[subject.id] = subject;
  if (subject.shareCode) {
    registry[subject.shareCode] = subject;
    registry[subject.shareCode.toUpperCase()] = subject;
  }
  saveSharedRegistry(registry);
}

/** Owner controls: Change a user's access type (Viewer, Contributor, Editor) based on User ID */
export async function updateCollaboratorRole(
  subjectId: string,
  targetUserId: string,
  newRole: AccessRole,
  ownerId?: string,
): Promise<SubjectCollaborator[]> {
  // 1. Update local registry
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  let updatedList: SubjectCollaborator[] = [];

  if (subject) {
    if (ownerId && subject.ownerId && subject.ownerId !== ownerId) {
      throw new Error("Only the subject owner can update user roles.");
    }

    const list = subject.collaborators || [];
    updatedList = list.map((c) => {
      if (
        c.userId === targetUserId ||
        c.userEmail === targetUserId ||
        c.userName.toLowerCase() === targetUserId.toLowerCase()
      ) {
        return { ...c, role: newRole, status: "active" as const };
      }
      return c;
    });
    subject.collaborators = updatedList;
    registry[subject.id] = subject;
    if (subject.shareCode) {
      registry[subject.shareCode] = subject;
    }
    saveSharedRegistry(registry);
  }

  // 2. Synchronize with server function
  try {
    const res = await updateCollaboratorRoleServerFn({
      data: { subjectId, targetUserId, newRole, ownerId },
    });
    if (res?.collaborators) {
      updatedList = res.collaborators;
    }
  } catch (err) {
    console.warn("[SharedLibrary] updateCollaboratorRoleServerFn notice:", err);
  }

  return updatedList;
}

/** Owner controls: Remove / revoke a user's access based on User ID */
export async function removeCollaborator(
  subjectId: string,
  targetUserId: string,
  revokeAccess = false,
  ownerId?: string,
): Promise<SubjectCollaborator[]> {
  // 1. Update local registry
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  let updatedList: SubjectCollaborator[] = [];

  if (subject) {
    if (ownerId && subject.ownerId && subject.ownerId !== ownerId) {
      throw new Error("Only the subject owner can remove users.");
    }

    const list = subject.collaborators || [];
    if (revokeAccess) {
      updatedList = list.map((c) => {
        if (
          c.userId === targetUserId ||
          c.userEmail === targetUserId ||
          c.userName.toLowerCase() === targetUserId.toLowerCase()
        ) {
          return { ...c, status: "revoked" as const };
        }
        return c;
      });
    } else {
      updatedList = list.filter(
        (c) =>
          c.userId !== targetUserId &&
          c.userEmail !== targetUserId &&
          c.userName.toLowerCase() !== targetUserId.toLowerCase(),
      );
    }
    subject.collaborators = updatedList;
    registry[subject.id] = subject;
    if (subject.shareCode) {
      registry[subject.shareCode] = subject;
    }
    saveSharedRegistry(registry);
  }

  // 2. Also if this user has it in retrieved subjects, update locally
  const retrieved = getRetrievedSharedSubjects();
  const matchedRetrieved = retrieved.find((r) => r.id === subjectId);
  if (matchedRetrieved && matchedRetrieved.collaborators) {
    matchedRetrieved.collaborators = updatedList;
    saveRetrievedSharedSubjects(retrieved);
  }

  // 3. Synchronize with server
  try {
    const res = await removeSubjectCollaboratorServerFn({
      data: { subjectId, targetUserId, revokeAccess, ownerId },
    });
    if (res?.collaborators) {
      updatedList = res.collaborators;
    }
  } catch (err) {
    console.warn("[SharedLibrary] removeSubjectCollaboratorServerFn notice:", err);
  }

  return updatedList;
}

/** Owner controls: Add a user directly by User ID with a specific role */
export async function addCollaboratorByUserId(
  subjectId: string,
  collaborator: {
    userId: string;
    userName?: string;
    userEmail?: string;
    role: AccessRole;
  },
  ownerId?: string,
): Promise<{ collaborator?: SubjectCollaborator; collaborators: SubjectCollaborator[] }> {
  const cleanUserId = collaborator.userId.trim();
  if (!cleanUserId) {
    throw new Error("User ID is required.");
  }

  const now = new Date().toISOString();
  let resolvedName = collaborator.userName?.trim();
  if (!resolvedName) {
    // Try fast client-side or cached lookup
    resolvedName = `Scholar (${cleanUserId.slice(0, 8)})`;
  }

  const newCollab: SubjectCollaborator = {
    userId: cleanUserId,
    userName: resolvedName,
    userEmail: collaborator.userEmail?.trim(),
    role: collaborator.role,
    addedAt: now,
    lastActiveAt: now,
    status: "active",
  };

  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  let updatedList: SubjectCollaborator[] = [];

  if (subject) {
    if (ownerId && subject.ownerId && subject.ownerId !== ownerId) {
      throw new Error("Only the subject owner can add users.");
    }

    const list = subject.collaborators || [];
    const idx = list.findIndex(
      (c) =>
        c.userId === cleanUserId ||
        (collaborator.userEmail && c.userEmail === collaborator.userEmail) ||
        (collaborator.userName && c.userName.toLowerCase() === collaborator.userName.toLowerCase()),
    );
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...newCollab, status: "active" };
    } else {
      list.unshift(newCollab);
    }
    subject.collaborators = list;
    updatedList = list;
    registry[subject.id] = subject;
    if (subject.shareCode) {
      registry[subject.shareCode] = subject;
    }
    saveSharedRegistry(registry);
  }

  try {
    const res = await addSubjectCollaboratorServerFn({
      data: {
        subjectId,
        targetUserId: cleanUserId,
        userName: collaborator.userName,
        userEmail: collaborator.userEmail,
        role: collaborator.role,
        ownerId,
      },
    });
    if (res?.collaborators) {
      updatedList = res.collaborators;
    }
    if (res?.collaborator) {
      return { collaborator: res.collaborator, collaborators: updatedList };
    }
  } catch (err) {
    console.warn("[SharedLibrary] addSubjectCollaboratorServerFn notice:", err);
  }

  return { collaborator: newCollab, collaborators: updatedList };
}

/** Legacy wrapper for adding collaborator by name/id */
export async function addOrInviteCollaborator(
  subjectId: string,
  collaborator: { userName: string; userEmail?: string; role: AccessRole; userId?: string },
  ownerId?: string,
): Promise<{ collaborator?: SubjectCollaborator; collaborators: SubjectCollaborator[] }> {
  const targetId = collaborator.userId || collaborator.userEmail || collaborator.userName;
  return addCollaboratorByUserId(
    subjectId,
    {
      userId: targetId,
      userName: collaborator.userName,
      userEmail: collaborator.userEmail,
      role: collaborator.role,
    },
    ownerId,
  );
}

/** Record collaborator access when a peer views or retrieves a subject */
export async function recordCollaboratorAccess(
  subjectId: string,
  user: {
    userId?: string | undefined;
    userName: string;
    userEmail?: string | undefined;
    avatarUrl?: string | undefined;
  },
) {
  if (!user.userName || user.userName === "Scholar") return;

  // Local update
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  if (subject) {
    const list = subject.collaborators || [];
    const existing = list.find(
      (c) =>
        (user.userId && c.userId === user.userId) ||
        (user.userEmail && c.userEmail === user.userEmail) ||
        c.userName.toLowerCase() === user.userName.toLowerCase(),
    );
    const now = new Date().toISOString();
    if (existing) {
      existing.lastActiveAt = now;
      existing.userName = user.userName;
      if (user.userEmail) existing.userEmail = user.userEmail;
    } else {
      list.push({
        userId: user.userId,
        userName: user.userName,
        userEmail: user.userEmail,
        avatarUrl: user.avatarUrl,
        role: subject.defaultAccessRole || "viewer",
        addedAt: now,
        lastActiveAt: now,
        status: "active",
      });
    }
    subject.collaborators = list;
    saveSharedRegistry(registry);
  }

  // Server registration
  try {
    await registerSubjectCollaboratorServerFn({
      data: {
        subjectId,
        userId: user.userId,
        userName: user.userName,
        userEmail: user.userEmail,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch {
    // Non-blocking background registration
  }
}

/** Evaluate user access role and permissions for a subject */
export function evaluateUserSubjectAccess(
  subject: SharedSubjectRecord | null,
  currentUser?: {
    id?: string | undefined;
    email?: string | undefined;
    displayName?: string | undefined;
  } | null,
): {
  isOwner: boolean;
  hasAccess: boolean;
  isRevoked: boolean;
  role: AccessRole;
  isReadOnly: boolean;
} {
  if (!subject) {
    return {
      isOwner: false,
      hasAccess: false,
      isRevoked: false,
      role: "viewer",
      isReadOnly: true,
    };
  }

  // If user is owner
  if (currentUser?.id && subject.ownerId === currentUser.id) {
    return {
      isOwner: true,
      hasAccess: true,
      isRevoked: false,
      role: "editor",
      isReadOnly: false,
    };
  }

  // Check collaborator list
  const collabs = subject.collaborators || [];
  const match = collabs.find(
    (c) =>
      (currentUser?.id && c.userId === currentUser.id) ||
      (currentUser?.email && c.userEmail === currentUser.email) ||
      (currentUser?.displayName &&
        c.userName.toLowerCase() === currentUser.displayName.toLowerCase()),
  );

  if (match) {
    if (match.status === "revoked") {
      return {
        isOwner: false,
        hasAccess: false,
        isRevoked: true,
        role: "viewer",
        isReadOnly: true,
      };
    }
    return {
      isOwner: false,
      hasAccess: true,
      isRevoked: false,
      role: match.role,
      isReadOnly: match.role === "viewer",
    };
  }

  // Default link access
  const defaultRole = subject.defaultAccessRole || "viewer";
  return {
    isOwner: false,
    hasAccess: true,
    isRevoked: false,
    role: defaultRole,
    isReadOnly: defaultRole === "viewer",
  };
}

/* =========================================================================
 * 3. Receiver Storage & Retrieval Logic
 * ========================================================================= */

/** Get the list of subjects retrieved by the current receiver */
export function getRetrievedSharedSubjects(): SharedSubjectRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RETRIEVED_SUBJECTS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SharedSubjectRecord[];
  } catch {
    return [];
  }
}

function saveRetrievedSharedSubjects(list: SharedSubjectRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RETRIEVED_SUBJECTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore localStorage errors
  }
}

/** Parse an entered input string (URL, share code, or raw UUID) into a clean lookup key */
export function parseShareInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  // If it's a URL (e.g. https://.../shared?retrieve=ABC or /subjects/UUID)
  try {
    if (trimmed.includes("://") || trimmed.startsWith("/")) {
      const url = new URL(
        trimmed,
        typeof window !== "undefined" ? window.location.origin : "http://localhost",
      );
      const retrieveParam =
        url.searchParams.get("retrieve") ||
        url.searchParams.get("code") ||
        url.searchParams.get("id") ||
        url.searchParams.get("subjectId") ||
        url.searchParams.get("subject");
      if (retrieveParam) return retrieveParam.trim();

      const pathSegments = url.pathname.split("/").filter(Boolean);
      const subjectsIdx = pathSegments.indexOf("subjects");
      const nextSub = subjectsIdx >= 0 ? pathSegments[subjectsIdx + 1] : undefined;
      if (nextSub) {
        return nextSub.trim();
      }
      const sharedIdx = pathSegments.indexOf("shared");
      const nextShared = sharedIdx >= 0 ? pathSegments[sharedIdx + 1] : undefined;
      if (nextShared) {
        return nextShared.trim();
      }
    }
  } catch {
    // Fall back to raw string
  }

  return trimmed;
}

/** Look up a subject by code, ID, URL, or via server function / Supabase */
export async function lookupSharedSubject(input: string): Promise<SharedSubjectRecord | null> {
  const lookupKey = parseShareInput(input);
  if (!lookupKey) return null;

  // 1. Check local registry first (fastest for local tests)
  const registry = getSharedRegistry();
  const directMatch = registry[lookupKey];
  if (directMatch) {
    return directMatch;
  }
  const upperMatch = registry[lookupKey.toUpperCase()];
  if (upperMatch) {
    return upperMatch;
  }

  // 2. Query TanStack Start Server Function (has memory registry and supabaseAdmin with service role key)
  try {
    const serverResult = await lookupSharedSubjectServerFn({
      data: { query: lookupKey },
    });

    if (serverResult?.record) {
      const rec = serverResult.record;
      const parsedRecord: SharedSubjectRecord = {
        id: rec.id,
        shareCode: rec.shareCode,
        name: rec.name,
        description: rec.description,
        color: rec.color,
        ownerId: rec.ownerId,
        ownerName: rec.ownerName || "Scholar",
        sharedAt: rec.sharedAt,
        materials: rec.materials || [],
        collaborators: rec.collaborators || [],
        defaultAccessRole: rec.defaultAccessRole || "viewer",
      };

      // Cache locally for offline resilience
      registry[parsedRecord.id] = parsedRecord;
      registry[parsedRecord.shareCode] = parsedRecord;
      saveSharedRegistry(registry);

      return parsedRecord;
    }
  } catch (serverErr) {
    console.warn("[SharedLibrary] lookupSharedSubjectServerFn error:", serverErr);
  }

  // 3. Fallback: Direct Supabase query
  try {
    const { data: subData } = await supabase
      .from("subjects")
      .select("*")
      .eq("id", lookupKey)
      .maybeSingle();

    if (subData) {
      const { data: matsData } = await supabase
        .from("materials")
        .select("*")
        .eq("subject_id", lookupKey)
        .order("created_at", { ascending: true });

      const record: SharedSubjectRecord = {
        id: subData.id,
        shareCode: generateShareCode(subData.id),
        name: subData.name,
        description: subData.description || null,
        color: subData.color,
        ownerId: subData.user_id,
        ownerName: "Scholar",
        sharedAt: new Date().toISOString(),
        materials: (matsData || []) as Material[],
        collaborators: [],
        defaultAccessRole: "viewer",
      };

      registry[record.id] = record;
      registry[record.shareCode] = record;
      saveSharedRegistry(registry);

      return record;
    }
  } catch (err) {
    console.warn("[SharedLibrary] Supabase direct query fallback:", err);
  }

  return null;
}

/** Add a retrieved shared subject to the receiver's Shared Library */
export function addRetrievedSubject(record: SharedSubjectRecord): boolean {
  const list = getRetrievedSharedSubjects();
  const existingIdx = list.findIndex((s) => s.id === record.id);

  if (existingIdx >= 0) {
    // Update existing record with latest metadata and collaborators
    const existing = list[existingIdx];
    list[existingIdx] = {
      ...record,
      collaborators: record.collaborators || existing?.collaborators || [],
    };
  } else {
    list.unshift(record);
  }

  saveRetrievedSharedSubjects(list);
  return true;
}

/** Remove a shared subject from the receiver's Shared Library */
export function removeRetrievedSubject(subjectId: string) {
  const list = getRetrievedSharedSubjects();
  const filtered = list.filter((s) => s.id !== subjectId);
  saveRetrievedSharedSubjects(filtered);
}

/** Check if a subject ID is in the receiver's retrieved library */
export function isSubjectRetrieved(subjectId: string): boolean {
  const list = getRetrievedSharedSubjects();
  return list.some(
    (s) =>
      s.id === subjectId || (s.shareCode && s.shareCode.toUpperCase() === subjectId.toUpperCase()),
  );
}

/** Get a retrieved subject record from local store */
export function getRetrievedSubject(subjectId: string): SharedSubjectRecord | null {
  const list = getRetrievedSharedSubjects();
  return (
    list.find(
      (s) =>
        s.id === subjectId ||
        (s.shareCode && s.shareCode.toUpperCase() === subjectId.toUpperCase()),
    ) || null
  );
}
