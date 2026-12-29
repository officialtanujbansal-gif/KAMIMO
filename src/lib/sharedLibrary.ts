import type { Material, Subject } from "@/lib/atheneum";
import { verifyShareLinkAccess } from "@/lib/shares";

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
  shareToken?: string;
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

function toBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64UrlUtf8(encoded: string): string {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

interface CompactSharePack {
  v: 1;
  id: string;
  sc: string;
  n: string;
  d: string | null;
  c: string;
  oid: string;
  on: string;
  sa: string;
  dr?: AccessRole;
  m?: Array<{
    id: string;
    k: Material["kind"];
    t: string;
    u: string | null;
    yt?: string | null;
    pl?: string | null;
  }>;
}

/**
 * Encodes a self-contained URL-safe snapshot of a shared subject (stripping private progress/notes
 * and bulky data: URIs) so shareable links work across browsers, incognito tabs, and peer devices.
 */
export function encodeSharePack(record: SharedSubjectRecord): string {
  try {
    const compactMaterials = (record.materials ?? []).slice(0, 60).map((m) => ({
      id: m.id,
      k: m.kind,
      t: m.title,
      u: m.url && m.url.startsWith("data:") ? null : m.url,
      ...(m.youtube_id ? { yt: m.youtube_id } : {}),
      ...(m.playlist_id ? { pl: m.playlist_id } : {}),
    }));

    const payload: CompactSharePack = {
      v: 1,
      id: record.id,
      sc: record.shareCode || generateShareCode(record.id),
      n: record.name,
      d: record.description || null,
      c: record.color || "#2563EB",
      oid: record.ownerId,
      on: record.ownerName || "Scholar",
      sa: record.sharedAt || new Date().toISOString(),
      dr: record.defaultAccessRole || "viewer",
      m: compactMaterials,
    };

    const encoded = toBase64UrlUtf8(JSON.stringify(payload));
    if (encoded.length > 7500) {
      // Fall back to omitting overflow materials so URL length remains universally valid
      payload.m = compactMaterials.slice(0, 20);
      return toBase64UrlUtf8(JSON.stringify(payload));
    }
    return encoded;
  } catch {
    return "";
  }
}

export function decodeSharePack(encoded: string): SharedSubjectRecord | null {
  if (!encoded?.trim()) return null;
  try {
    const parsed = JSON.parse(fromBase64UrlUtf8(encoded.trim())) as Partial<CompactSharePack>;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.n !== "string") {
      return null;
    }
    const shareCode = parsed.sc || generateShareCode(parsed.id);
    const materials: Material[] = Array.isArray(parsed.m)
      ? parsed.m.map((item) => ({
          id: item.id,
          user_id: parsed.oid || "peer-owner",
          subject_id: parsed.id!,
          kind: item.k || "document",
          title: item.t || "Untitled",
          url: item.u ?? "",
          youtube_id: item.yt ?? null,
          playlist_id: item.pl ?? null,
          watched: false,
          progress_seconds: 0,
          duration_seconds: 0,
          playlist_index: 0,
          playlist_video_id: null,
          notes: "",
          created_at: parsed.sa || new Date().toISOString(),
        }))
      : [];

    return {
      id: parsed.id,
      shareCode,
      name: parsed.n,
      description: parsed.d ?? null,
      color: parsed.c || "#2563EB",
      ownerId: parsed.oid || "peer-owner",
      ownerName: parsed.on || "Scholar",
      sharedAt: parsed.sa || new Date().toISOString(),
      materials,
      collaborators: [],
      defaultAccessRole: parsed.dr || "viewer",
    };
  } catch {
    return null;
  }
}

export function registerSharedAliases(
  record: SharedSubjectRecord,
  extraKeys: Array<string | undefined | null> = [],
) {
  const registry = getSharedRegistry();
  const keys = [record.id, record.shareCode, record.shareCode?.toUpperCase(), ...extraKeys];
  for (const key of keys) {
    if (key && key.trim()) {
      registry[key.trim()] = record;
    }
  }
  saveSharedRegistry(registry);
}

export function publishSharedSubject(
  subject: Subject,
  materials: Material[] = [],
  ownerName = "Scholar",
  defaultAccessRole: AccessRole = "viewer",
  shareToken?: string | null,
): SharedSubjectRecord {
  const registry = getSharedRegistry();
  const shareCode = generateShareCode(subject.id);
  const existing = registry[subject.id] || registry[shareCode];
  const sanitizedMaterials = stripPrivateMaterialFields(materials);

  const record: SharedSubjectRecord = {
    id: subject.id,
    shareCode,
    shareToken: shareToken || existing?.shareToken,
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

  registerSharedAliases(record, [shareToken, record.shareToken]);
  return record;
}

export function buildSubjectShareUrl(params: {
  subjectId: string;
  shareCode?: string;
  token?: string;
  record?: SharedSubjectRecord | null;
  origin?: string;
}): string {
  const baseOrigin = params.origin || (typeof window !== "undefined" ? window.location.origin : "");
  const query = new URLSearchParams();
  const code = params.shareCode || params.record?.shareCode || generateShareCode(params.subjectId);
  query.set("code", code);
  if (params.token) {
    query.set("token", params.token);
  }
  if (params.record) {
    const pack = encodeSharePack(params.record);
    if (pack) {
      query.set("pack", pack);
    }
  }
  return `${baseOrigin}/subjects/${encodeURIComponent(params.subjectId)}?${query.toString()}`;
}

export function buildRetrieveShareUrl(params: {
  record: SharedSubjectRecord;
  token?: string;
  origin?: string;
}): string {
  const baseOrigin = params.origin || (typeof window !== "undefined" ? window.location.origin : "");
  const code = params.record.shareCode || generateShareCode(params.record.id);
  const query = new URLSearchParams();
  query.set("retrieve", code);
  if (params.token) {
    query.set("token", params.token);
  }
  const pack = encodeSharePack(params.record);
  if (pack) {
    query.set("pack", pack);
  }
  return `${baseOrigin}/shared?${query.toString()}`;
}

export function unpublishSharedSubject(subjectId: string) {
  const registry = getSharedRegistry();
  const existing = registry[subjectId];
  if (existing) {
    delete registry[existing.shareCode];
    delete registry[existing.shareCode.toUpperCase()];
    if (existing.shareToken) delete registry[existing.shareToken];
  }
  delete registry[subjectId];
  saveSharedRegistry(registry);
}

export function getPublishedSubjectMeta(subjectId: string): SharedSubjectRecord | null {
  if (!subjectId?.trim()) return null;
  const clean = subjectId.trim();
  const registry = getSharedRegistry();
  if (registry[clean]) return registry[clean];
  if (registry[clean.toUpperCase()]) return registry[clean.toUpperCase()];
  for (const val of Object.values(registry)) {
    if (
      val.id === clean ||
      val.shareToken === clean ||
      (val.shareCode && val.shareCode.toUpperCase() === clean.toUpperCase())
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
  registerSharedAliases(subject, [subject.shareToken]);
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

export interface ParsedShareLookup {
  primaryKey: string;
  candidateKeys: string[];
  token?: string;
  code?: string;
  subjectId?: string;
  packRecord: SharedSubjectRecord | null;
}

export function extractShareLookupInfo(input: string): ParsedShareLookup {
  const trimmed = input.trim();
  if (!trimmed) {
    return { primaryKey: "", candidateKeys: [], packRecord: null };
  }

  const candidates: string[] = [];
  let token: string | undefined;
  let code: string | undefined;
  let subjectId: string | undefined;
  let packRecord: SharedSubjectRecord | null = null;

  const pushKey = (val?: string | null) => {
    const clean = val?.trim();
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  try {
    const looksLikeUrl =
      trimmed.includes("://") ||
      trimmed.startsWith("/") ||
      trimmed.includes("?") ||
      trimmed.includes("&");
    if (looksLikeUrl) {
      const normalized =
        trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("/")
          ? trimmed
          : `/?${trimmed.replace(/^\?/, "")}`;
      const url = new URL(
        normalized,
        typeof window !== "undefined" ? window.location.origin : "http://localhost",
      );

      const packParam =
        url.searchParams.get("pack") ||
        (url.hash.startsWith("#pack=") ? url.hash.slice("#pack=".length) : null);
      if (packParam) {
        packRecord = decodeSharePack(decodeURIComponent(packParam));
      }

      const pathSegments = url.pathname.split("/").filter(Boolean);
      const subjectsIdx = pathSegments.indexOf("subjects");
      const pathSubject =
        subjectsIdx >= 0 && pathSegments[subjectsIdx + 1]
          ? decodeURIComponent(pathSegments[subjectsIdx + 1]!)
          : undefined;
      const sharedIdx = pathSegments.indexOf("shared");
      const pathShared =
        sharedIdx >= 0 && pathSegments[sharedIdx + 1]
          ? decodeURIComponent(pathSegments[sharedIdx + 1]!)
          : undefined;

      const paramId =
        url.searchParams.get("subjectId") ||
        url.searchParams.get("subject") ||
        url.searchParams.get("id") ||
        pathSubject;
      const paramCode = url.searchParams.get("code") || url.searchParams.get("retrieve");
      const paramToken = url.searchParams.get("token");

      if (paramId) subjectId = paramId.trim();
      if (paramCode) code = paramCode.trim();
      if (paramToken) token = paramToken.trim();

      pushKey(paramId);
      pushKey(paramCode);
      pushKey(pathShared);
      pushKey(paramToken);
      if (packRecord) {
        pushKey(packRecord.id);
        pushKey(packRecord.shareCode);
      }
    }
  } catch {
    // Fall back to raw token/key handling
  }

  pushKey(trimmed);

  return {
    primaryKey: code || subjectId || packRecord?.shareCode || packRecord?.id || token || trimmed,
    candidateKeys: candidates,
    token,
    code,
    subjectId,
    packRecord,
  };
}

export function parseShareInput(input: string): string {
  return extractShareLookupInfo(input).primaryKey;
}

export async function lookupSharedSubject(input: string): Promise<SharedSubjectRecord | null> {
  const info = extractShareLookupInfo(input);
  if (info.candidateKeys.length === 0 && !info.packRecord) return null;

  let resolved: SharedSubjectRecord | null = null;
  for (const key of info.candidateKeys) {
    resolved = getPublishedSubjectMeta(key) || getRetrievedSubject(key);
    if (resolved) break;
  }

  if (!resolved && info.packRecord) {
    resolved = info.packRecord;
    registerSharedAliases(resolved, [info.token]);
  }

  if (!resolved) return null;

  // Enforce revocation / expiry if a bearer token was supplied
  if (info.token) {
    const check = verifyShareLinkAccess("subject", resolved.id, info.token, [resolved.shareCode]);
    if (!check.valid) {
      throw new Error(
        check.reason === "expired"
          ? "This share link has expired."
          : "This share link has been revoked by the owner.",
      );
    }
  }

  return resolved;
}

export function addRetrievedSubject(record: SharedSubjectRecord): boolean {
  registerSharedAliases(record, [record.shareToken]);
  const list = getRetrievedSharedSubjects();
  const existingIdx = list.findIndex((s) => s.id === record.id);
  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    list[existingIdx] = {
      ...record,
      materials:
        record.materials && record.materials.length > 0
          ? record.materials
          : existing?.materials || [],
      collaborators:
        record.collaborators && record.collaborators.length > 0
          ? record.collaborators
          : existing?.collaborators || [],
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
        s.shareToken === subjectId ||
        (s.shareCode && s.shareCode.toUpperCase() === subjectId.toUpperCase()),
    ) || null
  );
}
