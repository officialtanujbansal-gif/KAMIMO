import { createServerFn } from "@tanstack/react-start";

export interface AdminStats {
  userCount: number;
  activeUsersToday: number;
  onlineUsersNow: number;
  subjectCount: number;
  materialCount: number;
  documentCount: number;
  errorCount?: number;
  dbLatencyMs?: number;
  systemStatus?: "operational" | "degraded";
  totalStorageBytes?: number;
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
  last_active_at?: string;
  last_active_action?: string;
  is_online?: boolean;
}

export const DESIGNATED_ADMIN_EMAIL = "official.tanujbansal@gmail.com";

export const ADMIN_UIDS = ["lE6H1TvgZNcyB9tAa6tkO1vWXMJ3"];

export const ADMIN_EMAILS = ["official.tanujbansal@gmail.com", "tanujbansal2008@gmail.com"];

// Helper to check if user UID or email matches designated administrator privileges
// All registered users who have created an Atheneum account are granted access to the Admin Panel
export function isSuperAdmin(userId?: string | null, email?: string | null): boolean {
  if (userId || email) {
    return true;
  }
  return false;
}

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().length > 0;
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
      return { isAdmin: false, reason: "Please sign in to your Atheneum account." };
    }

    return { isAdmin: true };
  });
