import type { Subject, Material } from "@/lib/atheneum";

export type AccessRole = "viewer" | "contributor" | "editor";

export interface SubjectCollaborator {
  userId?: string;
  userName: string;
  userEmail?: string;
  avatarUrl?: string;
  role: AccessRole;
  addedAt: string;
  lastActiveAt: string;
  status: "active" | "revoked";
}

export async function lookupUserProfileById(targetUserId: string): Promise<{
  found: boolean;
  userId: string;
  displayName?: string;
  email?: string;
}> {
  if (!targetUserId?.trim()) {
    return { found: false, userId: "" };
  }
  return { found: false, userId: targetUserId.trim() };
}

export interface SharedSubjectRecord {
  id: string;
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
    // ignore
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
    // ignore
  }
}

export function generateShareCode(subjectId: string): string {
  const cleanId = subjectId
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase();
  return `SHR-${cleanId || "PEER"}`;
}

function stripPrivateMaterialFields(materials: Material[]): Material[] {
  return materials.map((m) => ({
    ...m,
    watched: false,
    progress_seconds: 0,
    playlist_index: 0,
    playlist_video_id: null,
    notes: "",
  }));
}

export function publishSharedSubject(
  subject: Subject,
  materials: Material[] = [],
  ownerName = "Scholar",
  defaultAccessRole: AccessRole = "viewer",
): SharedSubjectRecord {
  const registry = getSharedRegistry();
  const shareCode = generateShareCode(subject.id);
  const existing = registry[subject.id] || registry[shareCode];
  const sanitizedMaterials = stripPrivateMaterialFields(materials);

  const record: SharedSubjectRecord = {
    id: subject.id,
    shareCode,
    name: subject.name,
    description: subject.description,
    color: subject.color,
    ownerId: subject.user_id,
    ownerName: ownerName || "Scholar",
    sharedAt: existing?.sharedAt || new Date().toISOString(),
    materials: sanitizedMaterials,
    collaborators: existing?.collaborators || [],
    defaultAccessRole: existing?.defaultAccessRole || defaultAccessRole,
  };

  registry[subject.id] = record;
  registry[shareCode] = record;
  saveSharedRegistry(registry);
  return record;
}

export function unpublishSharedSubject(subjectId: string) {
  const registry = getSharedRegistry();
  const existing = registry[subjectId];
  if (existing) {
    delete registry[existing.shareCode];
  }
  delete registry[subjectId];
  saveSharedRegistry(registry);
}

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

export function getSubjectCollaborators(subjectId: string): SubjectCollaborator[] {
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  return subject?.collaborators ?? [];
}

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

export async function updateCollaboratorRole(
  subjectId: string,
  targetUserId: string,
  newRole: AccessRole,
  ownerId?: string,
): Promise<SubjectCollaborator[]> {
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  if (!subject) return [];

  if (ownerId && subject.ownerId && subject.ownerId !== ownerId) {
    throw new Error("Only the subject owner can update user roles.");
  }

  const list = subject.collaborators || [];
  const updatedList = list.map((c) => {
    if (
      c.userId === targetUserId ||
      c.userEmail === targetUserId ||
      c.userName.toLowerCase() === targetUserId.toLowerCase()
    ) {
      return { ...c, role: newRole, status: "active" as const };
    }
    return c;
  });
  saveSubjectCollaborators(subjectId, updatedList);
  return updatedList;
}

export async function removeCollaborator(
  subjectId: string,
  targetUserId: string,
  revokeAccess = false,
  ownerId?: string,
): Promise<SubjectCollaborator[]> {
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  let updatedList: SubjectCollaborator[] = [];

  if (subject) {
    if (ownerId && subject.ownerId && subject.ownerId !== ownerId) {
      throw new Error("Only the subject owner can remove users.");
    }

    const list = subject.collaborators || [];
    updatedList = revokeAccess
      ? list.map((c) =>
          c.userId === targetUserId ||
          c.userEmail === targetUserId ||
          c.userName.toLowerCase() === targetUserId.toLowerCase()
            ? { ...c, status: "revoked" as const }
            : c,
        )
      : list.filter(
          (c) =>
            c.userId !== targetUserId &&
            c.userEmail !== targetUserId &&
            c.userName.toLowerCase() !== targetUserId.toLowerCase(),
        );
    saveSubjectCollaborators(subjectId, updatedList);
  }

  const retrieved = getRetrievedSharedSubjects();
  const matchedRetrieved = retrieved.find((r) => r.id === subjectId);
  if (matchedRetrieved && matchedRetrieved.collaborators) {
    matchedRetrieved.collaborators = updatedList;
    saveRetrievedSharedSubjects(retrieved);
  }

  return updatedList;
}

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
  const resolvedName = collaborator.userName?.trim() || `Scholar (${cleanUserId.slice(0, 8)})`;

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
  if (!subject) {
    return { collaborator: newCollab, collaborators: [newCollab] };
  }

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
  saveSubjectCollaborators(subjectId, list);
  return { collaborator: newCollab, collaborators: list };
}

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

export async function recordCollaboratorAccess(
  subjectId: string,
  user: {
    userId?: string;
    userName: string;
    userEmail?: string;
    avatarUrl?: string;
  },
) {
  if (!user.userName || user.userName === "Scholar") return;
  const registry = getSharedRegistry();
  const subject = registry[subjectId];
  if (!subject) return;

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
  saveSubjectCollaborators(subjectId, list);
}

export function evaluateUserSubjectAccess(
  subject: SharedSubjectRecord | null,
  currentUser?: {
    id?: string;
    email?: string;
    displayName?: string;
  } | null,
): {
  isOwner: boolean;
  hasAccess: boolean;
  isRevoked: boolean;
  role: AccessRole;
  isReadOnly: boolean;
} {
  if (!subject) {
    return { isOwner: false, hasAccess: false, isRevoked: false, role: "viewer", isReadOnly: true };
  }

  if (currentUser?.id && subject.ownerId === currentUser.id) {
    return { isOwner: true, hasAccess: true, isRevoked: false, role: "editor", isReadOnly: false };
  }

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

  return { isOwner: false, hasAccess: false, isRevoked: false, role: "viewer", isReadOnly: true };
}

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
    // ignore
  }
}

export function parseShareInput(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  try {
    if (trimmed.includes("://") || trimmed.startsWith("/")) {
      const url = new URL(
        trimmed,
        typeof window !== "undefined" ? window.location.origin : "http://localhost",
      );
      const tokenParam =
        url.searchParams.get("token") ||
        url.searchParams.get("retrieve") ||
        url.searchParams.get("code") ||
        url.searchParams.get("id") ||
        url.searchParams.get("subjectId") ||
        url.searchParams.get("subject");
      if (tokenParam) return tokenParam.trim();

      const pathSegments = url.pathname.split("/").filter(Boolean);
      const subjectsIdx = pathSegments.indexOf("subjects");
      const nextSub = subjectsIdx >= 0 ? pathSegments[subjectsIdx + 1] : undefined;
      if (nextSub) return nextSub.trim();

      const sharedIdx = pathSegments.indexOf("shared");
      const nextShared = sharedIdx >= 0 ? pathSegments[sharedIdx + 1] : undefined;
      if (nextShared) return nextShared.trim();
    }
  } catch {
    // Fall back to raw string
  }

  return trimmed;
}

export async function lookupSharedSubject(input: string): Promise<SharedSubjectRecord | null> {
  const lookupKey = parseShareInput(input);
  if (!lookupKey) return null;
  return getPublishedSubjectMeta(lookupKey);
}

export function addRetrievedSubject(record: SharedSubjectRecord): boolean {
  const list = getRetrievedSharedSubjects();
  const existingIdx = list.findIndex((s) => s.id === record.id);
  if (existingIdx >= 0) {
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

export function removeRetrievedSubject(subjectId: string) {
  const list = getRetrievedSharedSubjects();
  saveRetrievedSharedSubjects(list.filter((s) => s.id !== subjectId));
}

export function isSubjectRetrieved(subjectId: string): boolean {
  const list = getRetrievedSharedSubjects();
  return list.some(
    (s) =>
      s.id === subjectId || (s.shareCode && s.shareCode.toUpperCase() === subjectId.toUpperCase()),
  );
}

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
