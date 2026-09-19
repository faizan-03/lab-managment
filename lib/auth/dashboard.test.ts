/**
 * Every role must have a landing page.
 *
 * Regression: this map was duplicated across the login and verify-OTP pages and
 * drifted — LAB_ATTENDANT existed in one and not the other. A new instructor
 * reaches their dashboard through verification rather than login, so they fell
 * through to the student portal and saw every panel fail.
 */

import { describe, it, expect } from "vitest";
import type { Role } from "@prisma/client";
import { dashboardPathFor, dashboardPathForUnknown } from "./dashboard";

const ALL_ROLES: Role[] = ["ADMIN", "LAB_ATTENDANT", "CLASSADMIN", "STUDENT"];

describe("dashboardPathFor", () => {
  it.each([
    ["ADMIN", "/admin/dashboard"],
    ["LAB_ATTENDANT", "/admin/classes"],
    ["CLASSADMIN", "/classadmin/dashboard"],
    ["STUDENT", "/student/dashboard"],
  ])("%s → %s", (role, path) => {
    expect(dashboardPathFor(role as Role)).toBe(path);
  });

  it("never sends a non-student to the student portal", () => {
    for (const role of ALL_ROLES.filter((r) => r !== "STUDENT")) {
      expect(dashboardPathFor(role)).not.toBe("/student/dashboard");
    }
  });

  it("gives every role its own distinct landing page", () => {
    const paths = ALL_ROLES.map(dashboardPathFor);
    expect(new Set(paths).size).toBe(ALL_ROLES.length);
  });
});

describe("dashboardPathForUnknown", () => {
  it("resolves every known role exactly as the typed version does", () => {
    for (const role of ALL_ROLES) {
      expect(dashboardPathForUnknown(role)).toBe(dashboardPathFor(role));
    }
  });

  it("falls back only for a genuinely unknown role", () => {
    expect(dashboardPathForUnknown("WHAT")).toBe("/student/dashboard");
    expect(dashboardPathForUnknown(null)).toBe("/student/dashboard");
    expect(dashboardPathForUnknown(undefined)).toBe("/student/dashboard");
  });
});
