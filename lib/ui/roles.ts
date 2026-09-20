/**
 * lib/ui/roles.ts
 *
 * The per-role accent class.
 *
 * It used to live in the sidebar, which made it awkward to reach from anywhere
 * that is not navigation — and anything rendered through a React portal needs
 * it, because a portal escapes the layout that sets `--accent-role` and
 * silently falls back to the admin indigo.
 */

export type PortalRole = "STUDENT" | "CLASSADMIN" | "LAB_ATTENDANT" | "ADMIN";

export const roleAccentClass: Record<PortalRole, string> = {
  ADMIN: "accent-admin",
  LAB_ATTENDANT: "accent-instructor",
  CLASSADMIN: "accent-classadmin",
  STUDENT: "accent-student",
};

/** Tolerates any string, for callers holding a role straight off the session. */
export function accentClassFor(role: string): string {
  return roleAccentClass[role as PortalRole] ?? "accent-admin";
}
