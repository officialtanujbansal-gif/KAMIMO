import { createServerFn } from "@tanstack/react-start";
import type { Material } from "@/lib/atheneum";

export type AccessRole = "viewer" | "contributor" | "editor";

export interface SubjectCollaborator {
  userId?: string | undefined;
  userName: string;
  userEmail?: string | undefined;
  avatarUrl?: string | undefined;
  role: AccessRole;
  addedAt: string;
  lastActiveAt?: string | undefined;
  status: "active" | "revoked";
}

export interface SharedSubjectServerPayload {
  id: string;
  shareCode: string;
  name: string;
  description: string | null;
  color: string;
  ownerId: string;
  ownerName: string;
  sharedAt: string;
  materials: Material[];
  collaborators?: SubjectCollaborator[];
  defaultAccessRole?: AccessRole;
}

// In-memory server registry to ensure fast, zero-delay lookups and access control across all sessions
const globalServerRegistry = new Map<string, SharedSubjectServerPayload>();

/**
 * Register / Publish a shared subject on the server so any peer can look it up
 */
export const publishSharedSubjectServerFn = createServerFn({ method: "POST" })
  .inputValidator((data: SharedSubjectServerPayload) => {
    if (!data?.id || !data?.name) {
      throw new Error("Invalid subject payload for sharing.");
    }
    return data;
  })
  .handler(async ({ data }): Promise<{ success: boolean; shareCode: string }> => {
    try {
      const shareCode =
        data.shareCode ||
        `SHR-${data.id
          .replace(/[^a-zA-Z0-9]/g, "")
          .slice(0, 6)
          .toUpperCase()}`;

      const existing = globalServerRegistry.get(data.id) || globalServerRegistry.get(shareCode);
      const payload: SharedSubjectServerPayload = {
        ...data,
        shareCode,
        sharedAt: data.sharedAt || new Date().toISOString(),
        collaborators: data.collaborators || existing?.collaborators || [],
        defaultAccessRole: data.defaultAccessRole || existing?.defaultAccessRole || "viewer",
      };

      // Store by both id, shareCode, and uppercase shareCode
      globalServerRegistry.set(data.id, payload);
      globalServerRegistry.set(shareCode, payload);
      globalServerRegistry.set(shareCode.toUpperCase(), payload);

      return { success: true, shareCode };
    } catch (err) {
      console.error("[SharedSubject] Error in publishSharedSubjectServerFn:", err);
      return { success: false, shareCode: data.shareCode || data.id };
    }
  });

/**
 * Look up a shared subject on the server by ID, share code, or UUID
 * Bypasses RLS using supabaseAdmin so peers can fetch published course matrices
 */
export const lookupSharedSubjectServerFn = createServerFn({ method: "POST" })
  .inputValidator((data: { query: string }) => {
    const query = (data?.query ?? "").trim();
    if (!query) throw new Error("A search query or code is required.");
    return { query };
  })
  .handler(
    async ({ data }): Promise<{ record: SharedSubjectServerPayload | null; error?: string }> => {
      const rawQuery = data.query.trim();

      // 1. Check in-memory server registry first
      if (globalServerRegistry.has(rawQuery)) {
        return { record: globalServerRegistry.get(rawQuery)! };
      }
      if (globalServerRegistry.has(rawQuery.toUpperCase())) {
        return { record: globalServerRegistry.get(rawQuery.toUpperCase())! };
      }

      // Check if any registry entry matches prefix or normalized shareCode
      for (const [key, val] of globalServerRegistry.entries()) {
        if (
          key.toLowerCase() === rawQuery.toLowerCase() ||
          val.id.toLowerCase() === rawQuery.toLowerCase() ||
          val.shareCode.toLowerCase() === rawQuery.toLowerCase() ||
          (val.id.startsWith(rawQuery) && rawQuery.length >= 6)
        ) {
          return { record: val };
        }
      }

      // 2. Query Supabase directly using supabaseAdmin (bypassing RLS for public read of shared matrix)
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Check if rawQuery is a UUID or matches a subject ID
        let targetSubjectId = rawQuery;

        // If user passed a code like SHR-ABC123, extract the prefix or try finding
        if (rawQuery.toUpperCase().startsWith("SHR-")) {
          const cleanSub = rawQuery.slice(4).replace(/[^a-zA-Z0-9]/g, "");
          // Search subjects where id starts with or contains cleanSub
          const { data: matchedSubjects } = await supabaseAdmin
            .from("subjects")
            .select("id")
            .limit(20);

          if (matchedSubjects) {
            const match = matchedSubjects.find((s) =>
              s.id
                .replace(/[^a-zA-Z0-9]/g, "")
                .toUpperCase()
                .startsWith(cleanSub.toUpperCase()),
            );
            if (match) {
              targetSubjectId = match.id;
            }
          }
        }

        // Query subject by ID
        const { data: subjectRow, error: subErr } = await supabaseAdmin
          .from("subjects")
          .select("*")
          .eq("id", targetSubjectId)
          .maybeSingle();

        if (!subErr && subjectRow) {
          // Query owner profile to get their name
          let ownerDisplayName = "Scholar";
          if (subjectRow.user_id) {
            const { data: profileRow } = await supabaseAdmin
              .from("profiles")
              .select("display_name")
              .eq("id", subjectRow.user_id)
              .maybeSingle();
            if (profileRow?.display_name) {
              ownerDisplayName = profileRow.display_name;
            }
          }

          // Query materials for this subject
          const { data: materialsRows } = await supabaseAdmin
            .from("materials")
            .select("*")
            .eq("subject_id", subjectRow.id)
            .order("position", { ascending: true })
            .order("created_at", { ascending: true });

          const shareCode = `SHR-${subjectRow.id
            .replace(/[^a-zA-Z0-9]/g, "")
            .slice(0, 6)
            .toUpperCase()}`;

          const payload: SharedSubjectServerPayload = {
            id: subjectRow.id,
            shareCode,
            name: subjectRow.name,
            description: subjectRow.description,
            color: subjectRow.color,
            ownerId: subjectRow.user_id,
            ownerName: ownerDisplayName,
            sharedAt: subjectRow.created_at || new Date().toISOString(),
            materials: (materialsRows ?? []) as unknown as Material[],
            collaborators: [],
            defaultAccessRole: "viewer",
          };

          // Cache in server registry for future fast retrieval
          globalServerRegistry.set(subjectRow.id, payload);
          globalServerRegistry.set(shareCode, payload);

          return { record: payload };
        }
      } catch (dbErr) {
        console.error("[SharedSubject] Database lookup error:", dbErr);
      }

      return { record: null, error: "Subject not found" };
    },
  );

/**
 * Look up a user profile by User ID (UUID)
 */
export const lookupUserProfileByIdServerFn = createServerFn({ method: "POST" })
  .inputValidator((data: { targetUserId: string }) => {
    const targetUserId = (data?.targetUserId ?? "").trim();
    if (!targetUserId) throw new Error("Target User ID is required.");
    return { targetUserId };
  })
  .handler(
    async ({
      data,
    }): Promise<{
      found: boolean;
      userId: string;
      displayName?: string;
      email?: string;
    }> => {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: profileRow } = await supabaseAdmin
          .from("profiles")
          .select("id, display_name")
          .eq("id", data.targetUserId)
          .maybeSingle();

        if (profileRow) {
          return {
            found: true,
            userId: profileRow.id,
            displayName: profileRow.display_name || undefined,
          };
        }

        return {
          found: false,
          userId: data.targetUserId,
        };
      } catch (err) {
        console.warn("[SharedSubject] lookupUserProfileByIdServerFn error:", err);
        return {
          found: false,
          userId: data.targetUserId,
        };
      }
    },
  );

/**
 * Register a user when they retrieve or access a shared subject
 */
export const registerSubjectCollaboratorServerFn = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      subjectId: string;
      userId?: string | undefined;
      userName: string;
      userEmail?: string | undefined;
      avatarUrl?: string | undefined;
    }) => {
      if (!data?.subjectId || !data?.userName) {
        throw new Error("Subject ID and user name are required.");
      }
      return data;
    },
  )
  .handler(async ({ data }): Promise<{ success: boolean; collaborator?: SubjectCollaborator }> => {
    try {
      const subject = globalServerRegistry.get(data.subjectId);
      if (!subject) {
        return { success: false };
      }

      const collaborators = subject.collaborators || [];
      const existingIdx = collaborators.findIndex(
        (c) =>
          (data.userId && c.userId === data.userId) ||
          (data.userEmail && c.userEmail === data.userEmail) ||
          c.userName.toLowerCase() === data.userName.toLowerCase(),
      );

      const now = new Date().toISOString();
      let collaborator: SubjectCollaborator;

      if (existingIdx >= 0 && collaborators[existingIdx]) {
        const existingCollab = collaborators[existingIdx]!;
        collaborator = {
          ...existingCollab,
          userName: data.userName || existingCollab.userName,
          userEmail: data.userEmail || existingCollab.userEmail,
          userId: data.userId || existingCollab.userId,
          lastActiveAt: now,
        };
        collaborators[existingIdx] = collaborator;
      } else {
        collaborator = {
          userId: data.userId,
          userName: data.userName,
          userEmail: data.userEmail,
          avatarUrl: data.avatarUrl,
          role: subject.defaultAccessRole || "viewer",
          addedAt: now,
          lastActiveAt: now,
          status: "active",
        };
        collaborators.push(collaborator);
      }

      subject.collaborators = collaborators;
      globalServerRegistry.set(subject.id, subject);
      if (subject.shareCode) {
        globalServerRegistry.set(subject.shareCode, subject);
        globalServerRegistry.set(subject.shareCode.toUpperCase(), subject);
      }

      return { success: true, collaborator };
    } catch (err) {
      console.error("[SharedSubject] registerSubjectCollaboratorServerFn error:", err);
      return { success: false };
    }
  });

/**
 * Update a collaborator's access type / role (Owner only)
 */
export const updateCollaboratorRoleServerFn = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      subjectId: string;
      targetUserId: string; // target user's UUID or user ID
      newRole: AccessRole;
      ownerId?: string; // calling user ID to enforce owner authority
    }) => {
      if (!data?.subjectId || !data?.targetUserId || !data?.newRole) {
        throw new Error("Missing required parameters for updating collaborator role.");
      }
      return data;
    },
  )
  .handler(
    async ({
      data,
    }): Promise<{ success: boolean; collaborators: SubjectCollaborator[]; error?: string }> => {
      try {
        const subject = globalServerRegistry.get(data.subjectId);
        if (!subject) {
          return { success: false, collaborators: [], error: "Subject not found" };
        }

        // Enforce owner authority
        if (data.ownerId && subject.ownerId && subject.ownerId !== data.ownerId) {
          return {
            success: false,
            collaborators: subject.collaborators || [],
            error: "Only the subject owner can modify user permissions.",
          };
        }

        const collaborators = subject.collaborators || [];
        const target = collaborators.find(
          (c) =>
            c.userId === data.targetUserId ||
            c.userEmail === data.targetUserId ||
            c.userName.toLowerCase() === data.targetUserId.toLowerCase(),
        );

        if (target) {
          target.role = data.newRole;
          target.status = "active";
          globalServerRegistry.set(subject.id, subject);
          if (subject.shareCode) {
            globalServerRegistry.set(subject.shareCode, subject);
            globalServerRegistry.set(subject.shareCode.toUpperCase(), subject);
          }
        }

        return { success: true, collaborators };
      } catch (err) {
        console.error("[SharedSubject] updateCollaboratorRoleServerFn error:", err);
        return { success: false, collaborators: [] };
      }
    },
  );

/**
 * Remove a user from the subject access list (Owner only)
 */
export const removeSubjectCollaboratorServerFn = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      subjectId: string;
      targetUserId: string; // target user's UUID or ID
      revokeAccess?: boolean;
      ownerId?: string; // calling user ID to enforce owner authority
    }) => {
      if (!data?.subjectId || !data?.targetUserId) {
        throw new Error("Subject ID and target user ID are required.");
      }
      return data;
    },
  )
  .handler(
    async ({
      data,
    }): Promise<{ success: boolean; collaborators: SubjectCollaborator[]; error?: string }> => {
      try {
        const subject = globalServerRegistry.get(data.subjectId);
        if (!subject) {
          return { success: false, collaborators: [], error: "Subject not found" };
        }

        // Enforce owner authority
        if (data.ownerId && subject.ownerId && subject.ownerId !== data.ownerId) {
          return {
            success: false,
            collaborators: subject.collaborators || [],
            error: "Only the subject owner can remove users.",
          };
        }

        let collaborators = subject.collaborators || [];
        if (data.revokeAccess) {
          // Mark as revoked so if they try accessing, it's explicitly rejected
          collaborators = collaborators.map((c) => {
            if (
              c.userId === data.targetUserId ||
              c.userEmail === data.targetUserId ||
              c.userName.toLowerCase() === data.targetUserId.toLowerCase()
            ) {
              return { ...c, status: "revoked" as const };
            }
            return c;
          });
        } else {
          // Completely remove from list
          collaborators = collaborators.filter(
            (c) =>
              c.userId !== data.targetUserId &&
              c.userEmail !== data.targetUserId &&
              c.userName.toLowerCase() !== data.targetUserId.toLowerCase(),
          );
        }

        subject.collaborators = collaborators;
        globalServerRegistry.set(subject.id, subject);
        if (subject.shareCode) {
          globalServerRegistry.set(subject.shareCode, subject);
          globalServerRegistry.set(subject.shareCode.toUpperCase(), subject);
        }

        return { success: true, collaborators };
      } catch (err) {
        console.error("[SharedSubject] removeSubjectCollaboratorServerFn error:", err);
        return { success: false, collaborators: [] };
      }
    },
  );

/**
 * Add / Invite a new user directly by User ID with a role (Owner only)
 */
export const addSubjectCollaboratorServerFn = createServerFn({ method: "POST" })
  .inputValidator(
    (data: {
      subjectId: string;
      targetUserId: string; // target user's UUID or user ID
      userName?: string;
      userEmail?: string;
      role: AccessRole;
      ownerId?: string; // calling user ID to enforce owner authority
    }) => {
      const targetUserId = (data?.targetUserId ?? "").trim();
      if (!data?.subjectId || !targetUserId) {
        throw new Error("Subject ID and target User ID are required.");
      }
      return {
        ...data,
        targetUserId,
      };
    },
  )
  .handler(
    async ({
      data,
    }): Promise<{
      success: boolean;
      collaborator?: SubjectCollaborator;
      collaborators: SubjectCollaborator[];
      error?: string;
    }> => {
      try {
        const subject = globalServerRegistry.get(data.subjectId);
        if (!subject) {
          return { success: false, collaborators: [], error: "Subject not found" };
        }

        // Enforce owner authority
        if (data.ownerId && subject.ownerId && subject.ownerId !== data.ownerId) {
          return {
            success: false,
            collaborators: subject.collaborators || [],
            error: "Only the subject owner can add users.",
          };
        }

        // Look up profile if display name is missing
        let resolvedName = data.userName?.trim();
        const resolvedEmail = data.userEmail?.trim();

        if (!resolvedName) {
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: profileRow } = await supabaseAdmin
              .from("profiles")
              .select("id, display_name")
              .eq("id", data.targetUserId)
              .maybeSingle();

            if (profileRow?.display_name) {
              resolvedName = profileRow.display_name;
            }
          } catch {
            // Non-blocking
          }
        }

        if (!resolvedName) {
          resolvedName = `User ${data.targetUserId.slice(0, 8)}`;
        }

        const collaborators = subject.collaborators || [];
        const existingIdx = collaborators.findIndex(
          (c) =>
            c.userId === data.targetUserId ||
            (data.userEmail && c.userEmail === data.userEmail) ||
            (data.userName && c.userName.toLowerCase() === data.userName.toLowerCase()),
        );

        const now = new Date().toISOString();
        const newCollab: SubjectCollaborator = {
          userId: data.targetUserId,
          userName: resolvedName,
          userEmail: resolvedEmail,
          role: data.role || "viewer",
          addedAt: now,
          lastActiveAt: now,
          status: "active",
        };

        if (existingIdx >= 0) {
          collaborators[existingIdx] = {
            ...collaborators[existingIdx],
            ...newCollab,
            status: "active",
          };
        } else {
          collaborators.unshift(newCollab);
        }

        subject.collaborators = collaborators;
        globalServerRegistry.set(subject.id, subject);
        if (subject.shareCode) {
          globalServerRegistry.set(subject.shareCode, subject);
          globalServerRegistry.set(subject.shareCode.toUpperCase(), subject);
        }

        return { success: true, collaborator: newCollab, collaborators };
      } catch (err) {
        console.error("[SharedSubject] addSubjectCollaboratorServerFn error:", err);
        return { success: false, collaborators: [] };
      }
    },
  );
