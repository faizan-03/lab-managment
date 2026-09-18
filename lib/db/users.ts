/**
 * lib/db/users.ts
 *
 * Typed, reusable data-access queries for the User model.
 * All queries use explicit `select` — never return password_hash or sensitive fields.
 */

import { db }    from "@/lib/db/prisma";
import { rosterWhere, type OfferingScope } from "@/lib/auth/scope";
import type { Role } from "@prisma/client";

// ── Safe user shape (never includes password_hash) ────────────────────────────

export const safeUserSelect = {
  id:                   true,
  name:                 true,
  email:                true,
  role:                 true,
  roll_number:          true,
  section_id:           true,
  whatsapp_number:      true,
  profile_picture_path: true,
  must_change_password: true,
  is_verified:          true,
  is_active:            true,
  last_login_at:        true,
  created_at:           true,
  updated_at:           true,
} as const;

export type SafeUser = {
  id:                   string;
  name:                 string;
  email:                string;
  role:                 Role;
  roll_number:          string | null;
  section_id:           string | null;
  whatsapp_number:      string | null;
  profile_picture_path: string | null;
  must_change_password: boolean;
  is_verified:          boolean;
  is_active:            boolean;
  last_login_at:        Date | null;
  created_at:           Date;
  updated_at:           Date;
};

// ── Queries ───────────────────────────────────────────────────────────────────

export async function getUserById(id: string): Promise<SafeUser | null> {
  return db.user.findUnique({
    where:  { id },
    select: safeUserSelect,
  });
}

export async function getUsersBySection(sectionId: string): Promise<SafeUser[]> {
  return db.user.findMany({
    where:   { section_id: sectionId },
    select:  safeUserSelect,
    orderBy: [{ roll_number: { sort: "asc", nulls: "last" } }, { name: "asc" }],
  });
}

export async function getStudentsBySection(sectionId: string): Promise<SafeUser[]> {
  return db.user.findMany({
    where:   { section_id: sectionId, role: { in: ["STUDENT", "CLASSADMIN"] } },
    select:  safeUserSelect,
    orderBy: [{ roll_number: { sort: "asc", nulls: "last" } }, { name: "asc" }],
  });
}

/**
 * Every user an ADMIN may see, or — for a LAB_ATTENDANT — only the students
 * currently enrolled in the classes he teaches. Staff accounts are not part of
 * an attendant's view at all.
 */
export async function getAllUsers(scope: OfferingScope): Promise<SafeUser[]> {
  return db.user.findMany({
    where:   rosterWhere(scope),
    select:  safeUserSelect,
    orderBy: { created_at: "desc" },
  });
}

export async function updateUserProfile(
  userId: string,
  data: { whatsapp_number?: string; profile_picture_path?: string; name?: string },
): Promise<SafeUser> {
  return db.user.update({
    where:  { id: userId },
    data,
    select: safeUserSelect,
  });
}
