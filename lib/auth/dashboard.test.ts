/**
 * Every role must have a landing page.
 *
 * Regression: this map was duplicated across the login and verify-OTP pages and
 * drifted — LAB_ATTENDANT existed in one and not the other. A new instructor
 * reaches their dashboard through verification rather than login, so they fell
 * through to the student portal and saw every panel fail.
 */

import { describe, it, expect } from "vitest";
import { readdirSync } from "fs";
import { join, resolve } from "path";
import type { Role } from "@prisma/client";
import { dashboardPathFor, dashboardPathForUnknown } from "./dashboard";

const ALL_ROLES: Role[] = ["ADMIN", "LAB_ATTENDANT", "CLASSADMIN", "STUDENT"];

describe("dashboardPathFor", () => {
  it.each([
    ["ADMIN", "/admin/dashboard"],
    ["LAB_ATTENDANT", "/admin/sections"],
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

describe("every landing page actually exists", () => {
  /**
   * The string tests above passed happily while /admin/classes had been deleted,
   * sending every instructor to a 404. Asserting the path is not the same as
   * asserting the route, so this walks the app directory and checks each one
   * resolves to a real page file.
   */
  const pageRoutes = (() => {
    const root = resolve(__dirname, "..", "..", "app");
    const found = new Set<string>();
    const walk = (dir: string, url: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) {
          if (/^page\.(tsx|ts|jsx|js)$/.test(entry.name)) found.add(url || "/");
          continue;
        }
        // Route groups like (admin) organise files without adding a URL segment.
        const segment = /^\(.*\)$/.test(entry.name) ? "" : `/${entry.name}`;
        walk(join(dir, entry.name), url + segment);
      }
    };
    walk(root, "");
    return found;
  })();

  it.each(ALL_ROLES)("%s lands on a route that exists", (role) => {
    const path = dashboardPathFor(role);
    expect(
      pageRoutes.has(path),
      `${role} is sent to ${path}, but no page file matches it. Known routes: ${[...pageRoutes].sort().join(", ")}`,
    ).toBe(true);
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
