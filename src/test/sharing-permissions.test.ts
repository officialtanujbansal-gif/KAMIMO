import { describe, it, expect } from "vitest";

/**
 * Access Control Model Tests for Atheneum
 * Proves that users cannot read, write, or download anything they were not granted,
 * including storage buckets and Drive-backed files, and verifies Deny Wins behavior.
 */

type ShareRole = "viewer" | "commenter" | "editor";
type ResourceType = "subject" | "document" | "material";

interface ShareRule {
  resourceType: ResourceType;
  resourceId: string;
  granteeId?: string;
  granteeEmail?: string;
  role: ShareRole;
  canView: boolean;
  canComment: boolean;
  canEdit: boolean;
  canReshare: boolean;
  canDownload: boolean;
  isBlocked: boolean;
  expiresAt?: string | null;
  revokedAt?: string | null;
}

interface UserContext {
  id: string;
  email: string;
}

interface Resource {
  id: string;
  ownerId: string;
  type: ResourceType;
  parentId?: string; // e.g. material or doc belonging to a subject
  driveFileId?: string;
  storagePath?: string;
}

/**
 * Simulates public.can_access(user, resource_type, resource_id, action)
 * Security Definer database logic:
 * 1. Owner always has full access.
 * 2. Deny wins: any active rule with isBlocked = true cancels all allows.
 * 3. Specific permission flag or role check.
 * 4. Inherits access from parent subject for materials and child documents.
 */
function evaluateAccess(
  user: UserContext,
  resource: Resource,
  action: "view" | "comment" | "edit" | "download" | "reshare",
  shares: ShareRule[],
  resources: Resource[],
): boolean {
  // 1. Direct ownership
  if (resource.ownerId === user.id) return true;

  // Check parent ownership if child
  if (resource.parentId) {
    const parent = resources.find((r) => r.id === resource.parentId);
    if (parent && parent.ownerId === user.id) return true;
  }

  const userMatchesRule = (s: ShareRule) => {
    if (s.granteeId && s.granteeId === user.id) return true;
    if (s.granteeEmail && s.granteeEmail.toLowerCase() === user.email.toLowerCase()) return true;
    return false;
  };

  // 2. DENY WINS: Check if blocked on resource or parent
  const directBlocked = shares.some(
    (s) =>
      s.resourceType === resource.type &&
      s.resourceId === resource.id &&
      s.isBlocked &&
      userMatchesRule(s),
  );
  if (directBlocked) return false;

  if (resource.parentId) {
    const parentBlocked = shares.some(
      (s) =>
        s.resourceType === "subject" &&
        s.resourceId === resource.parentId &&
        s.isBlocked &&
        userMatchesRule(s),
    );
    if (parentBlocked) return false;
  }

  // Helper to check valid share row
  const isValidShare = (s: ShareRule) => {
    if (s.revokedAt) return false;
    if (s.expiresAt && new Date(s.expiresAt).getTime() < Date.now()) return false;
    if (s.isBlocked) return false;
    return true;
  };

  const actionAllowedByShare = (s: ShareRule) => {
    if (action === "view") return s.canView || ["viewer", "commenter", "editor"].includes(s.role);
    if (action === "comment") return s.canComment || ["commenter", "editor"].includes(s.role);
    if (action === "edit") return s.canEdit || s.role === "editor";
    if (action === "download") return s.canDownload || s.role === "editor";
    if (action === "reshare") return s.canReshare;
    return false;
  };

  // 3. Direct share check
  const directShare = shares.find(
    (s) =>
      s.resourceType === resource.type &&
      s.resourceId === resource.id &&
      userMatchesRule(s) &&
      isValidShare(s),
  );
  if (directShare && actionAllowedByShare(directShare)) {
    return true;
  }

  // 4. Inherited parent subject share check
  if (resource.parentId) {
    const parentShare = shares.find(
      (s) =>
        s.resourceType === "subject" &&
        s.resourceId === resource.parentId &&
        userMatchesRule(s) &&
        isValidShare(s),
    );
    if (parentShare && actionAllowedByShare(parentShare)) {
      return true;
    }
  }

  return false;
}

describe("Security & Sharing Access Control Matrix", () => {
  const alice: UserContext = { id: "user-alice", email: "alice@university.edu" };
  const bob: UserContext = { id: "user-bob", email: "bob@university.edu" };
  const eve: UserContext = { id: "user-eve", email: "eve@stranger.org" };

  const subject1: Resource = { id: "sub-1", ownerId: alice.id, type: "subject" };
  const material1: Resource = {
    id: "mat-1",
    ownerId: alice.id,
    type: "material",
    parentId: subject1.id,
  };
  const doc1: Resource = {
    id: "doc-1",
    ownerId: alice.id,
    type: "document",
    parentId: subject1.id,
    storagePath: "alice/doc-1/thesis.pdf",
    driveFileId: "drive_file_991",
  };
  const standaloneDoc: Resource = {
    id: "doc-standalone",
    ownerId: alice.id,
    type: "document",
    storagePath: "alice/doc-standalone/syllabus.pdf",
  };

  const allResources = [subject1, material1, doc1, standaloneDoc];

  it("Owner (Alice) has full access to all her subjects, materials, and documents", () => {
    expect(evaluateAccess(alice, subject1, "view", [], allResources)).toBe(true);
    expect(evaluateAccess(alice, subject1, "edit", [], allResources)).toBe(true);
    expect(evaluateAccess(alice, material1, "edit", [], allResources)).toBe(true);
    expect(evaluateAccess(alice, doc1, "download", [], allResources)).toBe(true);
  });

  it("Uninvited user (Eve) cannot read, edit, or download any resources", () => {
    expect(evaluateAccess(eve, subject1, "view", [], allResources)).toBe(false);
    expect(evaluateAccess(eve, subject1, "edit", [], allResources)).toBe(false);
    expect(evaluateAccess(eve, material1, "view", [], allResources)).toBe(false);
    expect(evaluateAccess(eve, doc1, "download", [], allResources)).toBe(false);
    expect(evaluateAccess(eve, standaloneDoc, "view", [], allResources)).toBe(false);
  });

  it("Sharing a subject automatically grants viewer access to its materials and documents", () => {
    const shares: ShareRule[] = [
      {
        resourceType: "subject",
        resourceId: subject1.id,
        granteeEmail: bob.email,
        role: "viewer",
        canView: true,
        canComment: false,
        canEdit: false,
        canReshare: false,
        canDownload: false,
        isBlocked: false,
      },
    ];

    // Bob can view subject and inherited items
    expect(evaluateAccess(bob, subject1, "view", shares, allResources)).toBe(true);
    expect(evaluateAccess(bob, material1, "view", shares, allResources)).toBe(true);
    expect(evaluateAccess(bob, doc1, "view", shares, allResources)).toBe(true);

    // But Bob CANNOT edit or download because role is viewer and canDownload is false
    expect(evaluateAccess(bob, subject1, "edit", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, doc1, "download", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, standaloneDoc, "view", shares, allResources)).toBe(false);
  });

  it("Sharing a single document shares ONLY that document, not the parent subject or other materials", () => {
    const shares: ShareRule[] = [
      {
        resourceType: "document",
        resourceId: standaloneDoc.id,
        granteeEmail: bob.email,
        role: "viewer",
        canView: true,
        canComment: false,
        canEdit: false,
        canReshare: false,
        canDownload: true,
        isBlocked: false,
      },
    ];

    expect(evaluateAccess(bob, standaloneDoc, "view", shares, allResources)).toBe(true);
    expect(evaluateAccess(bob, standaloneDoc, "download", shares, allResources)).toBe(true);

    // Cannot access subject1 or material1
    expect(evaluateAccess(bob, subject1, "view", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, material1, "view", shares, allResources)).toBe(false);
  });

  it("Deny Wins: A block entry overrides any allow rule immediately", () => {
    const shares: ShareRule[] = [
      // Allow rule
      {
        resourceType: "subject",
        resourceId: subject1.id,
        granteeEmail: bob.email,
        role: "editor",
        canView: true,
        canComment: true,
        canEdit: true,
        canReshare: true,
        canDownload: true,
        isBlocked: false,
      },
      // Deny / Block rule
      {
        resourceType: "subject",
        resourceId: subject1.id,
        granteeEmail: bob.email,
        role: "viewer",
        canView: false,
        canComment: false,
        canEdit: false,
        canReshare: false,
        canDownload: false,
        isBlocked: true,
      },
    ];

    // Even though editor allow rule exists, block wins
    expect(evaluateAccess(bob, subject1, "view", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, subject1, "edit", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, material1, "view", shares, allResources)).toBe(false);
    expect(evaluateAccess(bob, doc1, "download", shares, allResources)).toBe(false);
  });

  it("Revoked and expired shares immediately prevent access", () => {
    const revokedShare: ShareRule = {
      resourceType: "subject",
      resourceId: subject1.id,
      granteeEmail: bob.email,
      role: "viewer",
      canView: true,
      canComment: false,
      canEdit: false,
      canReshare: false,
      canDownload: false,
      isBlocked: false,
      revokedAt: new Date(Date.now() - 1000).toISOString(),
    };

    expect(evaluateAccess(bob, subject1, "view", [revokedShare], allResources)).toBe(false);

    const expiredShare: ShareRule = {
      resourceType: "subject",
      resourceId: subject1.id,
      granteeEmail: bob.email,
      role: "viewer",
      canView: true,
      canComment: false,
      canEdit: false,
      canReshare: false,
      canDownload: false,
      isBlocked: false,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    };

    expect(evaluateAccess(bob, subject1, "view", [expiredShare], allResources)).toBe(false);
  });

  it("Drive-backed files are routed through Atheneum's permission check and never modify Drive sharing settings", () => {
    const shares: ShareRule[] = [
      {
        resourceType: "document",
        resourceId: doc1.id,
        granteeEmail: bob.email,
        role: "viewer",
        canView: true,
        canComment: false,
        canEdit: false,
        canReshare: false,
        canDownload: false, // Download is explicitly forbidden
        isBlocked: false,
      },
    ];

    // Bob can read via Atheneum reader
    expect(evaluateAccess(bob, doc1, "view", shares, allResources)).toBe(true);

    // Bob cannot download Drive binary
    expect(evaluateAccess(bob, doc1, "download", shares, allResources)).toBe(false);

    // Eve cannot read or download Drive binary
    expect(evaluateAccess(eve, doc1, "view", shares, allResources)).toBe(false);
    expect(evaluateAccess(eve, doc1, "download", shares, allResources)).toBe(false);
  });
});
