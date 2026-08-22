import { createServerFn } from "@tanstack/react-start";

export interface AdminStats {
  userCount: number;
  subjectCount: number;
  materialCount: number;
  documentCount: number;
  errorCount?: number;
}

export interface AdminUserRecord {
  id: string;
  display_name: string | null;
  email?: string;
  created_at?: string;
  is_permitted?: boolean;
  is_restricted?: boolean;
  restricted_reason?: string;
  restricted_at?: string;
  role?: string;
  subjects_count: number;
  materials_count: number;
  documents_count: number;
  last_sign_in_at?: string;
}

export const ADMIN_UIDS = ["lE6H1TvgZNcyB9tAa6tkO1vWXMJ3"];

export const ADMIN_EMAILS = [
  "official.tanujbansal@gmail.com",
  "tanujbansal2008@gmail.com",
  "tanujbansal@gmail.com",
];

// Helper to check if user UID or email matches designated administrator privileges
export function isSuperAdmin(userId?: string | null, email?: string | null): boolean {
  if (userId && ADMIN_UIDS.includes(userId)) {
    return true;
  }
  if (!email) return false;
  const clean = email.toLowerCase().trim();
  return ADMIN_EMAILS.some((adm) => adm.toLowerCase() === clean);
}

export function isSuperAdminEmail(email?: string | null): boolean {
  return isSuperAdmin(undefined, email);
}

// Server-side function to check if the caller is authorized as admin
export const verifyAdminAccessServerFn = createServerFn({ method: "POST" })
  .inputValidator((data: { email?: string; userId?: string }) => {
    return {
      email: (data?.email || "").toLowerCase().trim(),
      userId: (data?.userId || "").trim(),
    };
  })
  .handler(async ({ data }): Promise<{ isAdmin: boolean; reason?: string }> => {
    if (!data.email && !data.userId) {
      return { isAdmin: false, reason: "No authentication credentials provided." };
    }

    // Direct check against primary UID or superadmin emails
    if (isSuperAdmin(data.userId, data.email)) {
      return { isAdmin: true };
    }

    return { isAdmin: false, reason: "Account does not have administrator privileges." };
  });
