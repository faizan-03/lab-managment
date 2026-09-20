/**
 * lib/auth/dashboard.ts
 *
 * Where each role goes after signing in, verifying their e-mail, or finishing
 * onboarding.
 *
 * This exists because the map was duplicated across the login and verify-OTP
 * pages, and they drifted: LAB_ATTENDANT was added to one and not the other, so
 * a brand-new instructor — who reaches their dashboard via verification, not
 * login — silently fell through to the student portal and saw a wall of errors.
 * One map, used everywhere, cannot drift.
 *
 * No runtime imports, so this is safe to use from client components.
 */

import type { Role } from "@prisma/client";

/** The home page for a role. Exhaustive over Role by design. */
export function dashboardPathFor(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin/dashboard";
    case "LAB_ATTENDANT":
      // Classes, not the dashboard: it is the page they actually work from, and
      // a new instructor's dashboard is empty until they are assigned one.
      return "/admin/sections";
    case "CLASSADMIN":
      return "/classadmin/dashboard";
    case "STUDENT":
      return "/student/dashboard";
    default: {
      // Adding a Role without deciding where it lands is a compile error here,
      // rather than a wrong redirect discovered by the person it happens to.
      const _exhaustive: never = role;
      return _exhaustive;
    }
  }
}

/**
 * Same, for an untrusted string (an API response body, a query param).
 *
 * Falls back to the student portal only when the role is genuinely unknown —
 * never as a silent default for a role that simply was not listed.
 */
export function dashboardPathForUnknown(role: string | null | undefined): string {
  const known: Role[] = ["ADMIN", "LAB_ATTENDANT", "CLASSADMIN", "STUDENT"];
  return known.includes(role as Role)
    ? dashboardPathFor(role as Role)
    : "/student/dashboard";
}
