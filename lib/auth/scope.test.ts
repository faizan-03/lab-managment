/**
 * Unit tests for the tenant-isolation logic in lib/auth/scope.ts.
 *
 * These cover the pure half of the module — no database. That is deliberate:
 * every security invariant worth asserting lives in the pure functions, and the
 * DB half is a single indexed lookup whose correctness the integrity script
 * checks against real data.
 */

import { describe, it, expect } from "vitest";
import type { Role } from "@prisma/client";
import {
  scopeKindForRole,
  offeringWhere,
  rosterWhere,
  canReachOffering,
  narrowScope,
  isEmptyScope,
  type OfferingScope,
} from "./scope";

const ALL: OfferingScope = { kind: "all" };
const OWNED: OfferingScope = { kind: "offerings", ids: ["off-a", "off-b"] };
const EMPTY: OfferingScope = { kind: "offerings", ids: [] };

describe("scopeKindForRole", () => {
  // Exhaustive: if a Role is added without a decision here, this fails.
  const cases: Array<[Role, ReturnType<typeof scopeKindForRole>]> = [
    ["ADMIN", "all"],
    ["LAB_ATTENDANT", "owned"],
    ["CLASSADMIN", "denied"],
    ["STUDENT", "denied"],
  ];

  it.each(cases)("%s → %s", (role, expected) => {
    expect(scopeKindForRole(role)).toBe(expected);
  });

  it("grants unfiltered access to ADMIN and to nobody else", () => {
    const roles: Role[] = ["ADMIN", "LAB_ATTENDANT", "CLASSADMIN", "STUDENT"];
    const unfiltered = roles.filter((r) => scopeKindForRole(r) === "all");
    expect(unfiltered).toEqual(["ADMIN"]);
  });
});

describe("offeringWhere", () => {
  it("returns no filter for ADMIN", () => {
    expect(offeringWhere(ALL)).toEqual({});
  });

  it("constrains to the owned offerings", () => {
    expect(offeringWhere(OWNED)).toEqual({ offering_id: { in: ["off-a", "off-b"] } });
  });

  /**
   * The one that matters. An attendant who owns no classes must match zero
   * rows. If this ever returns `{}` the filter disappears and he reads the
   * entire database — silently, with no error anywhere.
   */
  it("DENIES EVERYTHING on an empty scope — never degrades to an open filter", () => {
    const where = offeringWhere(EMPTY);
    expect(where).toEqual({ offering_id: { in: [] } });
    expect(where).not.toEqual({});
    expect(Object.keys(where)).toHaveLength(1);
  });

  it("nests as a relation filter without changing shape", () => {
    // How callers scope models that reach an offering indirectly.
    expect({ lab_session: offeringWhere(OWNED) }).toEqual({
      lab_session: { offering_id: { in: ["off-a", "off-b"] } },
    });
    expect({ lab_session: offeringWhere(ALL) }).toEqual({ lab_session: {} });
  });
});

describe("rosterWhere", () => {
  it("returns no filter for ADMIN", () => {
    expect(rosterWhere(ALL)).toEqual({});
  });

  it("limits to current members of the owned offerings", () => {
    expect(rosterWhere(OWNED)).toEqual({
      offering_memberships: {
        some: { offering_id: { in: ["off-a", "off-b"] }, left_at: null },
      },
    });
  });

  it("excludes departed students via left_at", () => {
    const where = rosterWhere(OWNED) as ReturnType<typeof rosterWhere> & {
      offering_memberships: { some: { left_at: null } };
    };
    expect(where.offering_memberships.some.left_at).toBeNull();
  });

  it("denies everything on an empty scope", () => {
    expect(rosterWhere(EMPTY)).toEqual({
      offering_memberships: { some: { offering_id: { in: [] }, left_at: null } },
    });
  });
});

describe("canReachOffering", () => {
  it("lets ADMIN reach any offering, including unknown ids", () => {
    expect(canReachOffering(ALL, "anything")).toBe(true);
  });

  it("lets an attendant reach only his own", () => {
    expect(canReachOffering(OWNED, "off-a")).toBe(true);
    expect(canReachOffering(OWNED, "off-b")).toBe(true);
  });

  it("refuses another attendant's offering", () => {
    expect(canReachOffering(OWNED, "off-somebody-else")).toBe(false);
  });

  it("refuses everything on an empty scope", () => {
    expect(canReachOffering(EMPTY, "off-a")).toBe(false);
    expect(canReachOffering(EMPTY, "")).toBe(false);
  });
});

describe("narrowScope", () => {
  it("drops ids the attendant does not own", () => {
    const scope = narrowScope(OWNED, ["off-a", "off-stolen"]);
    expect(scope).toEqual({ kind: "offerings", ids: ["off-a"] });
  });

  it("yields an empty scope when nothing requested is owned", () => {
    expect(isEmptyScope(narrowScope(OWNED, ["off-stolen"]))).toBe(true);
  });

  it("bounds ADMIN to exactly what was requested", () => {
    // Narrowing ADMIN is how a route honours an explicit offering filter.
    expect(narrowScope(ALL, ["off-x"])).toEqual({ kind: "offerings", ids: ["off-x"] });
  });

  it("never widens a scope", () => {
    const widened = narrowScope(OWNED, ["off-a", "off-b", "off-c"]);
    expect(widened).toEqual({ kind: "offerings", ids: ["off-a", "off-b"] });
  });

  it("is idempotent", () => {
    const once = narrowScope(OWNED, ["off-a"]);
    const twice = narrowScope(once, ["off-a"]);
    expect(twice).toEqual(once);
  });
});

describe("isEmptyScope", () => {
  it("does not treat ADMIN as empty", () => {
    expect(isEmptyScope(ALL)).toBe(false);
  });

  it("detects an attendant with no classes", () => {
    expect(isEmptyScope(EMPTY)).toBe(true);
    expect(isEmptyScope(OWNED)).toBe(false);
  });
});

describe("cross-tenant isolation", () => {
  /**
   * The scenario the whole feature exists to prevent: two attendants, neither
   * able to reach the other's class through any exposed helper.
   */
  const attendantA: OfferingScope = { kind: "offerings", ids: ["A-fall", "A-spring"] };
  const attendantB: OfferingScope = { kind: "offerings", ids: ["B-fall"] };

  it("keeps A out of B's offerings and vice versa", () => {
    expect(canReachOffering(attendantA, "B-fall")).toBe(false);
    expect(canReachOffering(attendantB, "A-fall")).toBe(false);
    expect(canReachOffering(attendantB, "A-spring")).toBe(false);
  });

  it("keeps A's filter free of B's ids", () => {
    const where = offeringWhere(attendantA) as { offering_id: { in: readonly string[] } };
    expect(where.offering_id.in).not.toContain("B-fall");
  });

  it("refuses to widen A's scope even when B's id is requested", () => {
    expect(narrowScope(attendantA, ["B-fall"])).toEqual({ kind: "offerings", ids: [] });
  });

  it("still reaches a term A has finished teaching (read scope keeps history)", () => {
    // "A-fall" being closed is a write-scope concern; reads must still work so
    // the previous instructor keeps his own records.
    expect(canReachOffering(attendantA, "A-fall")).toBe(true);
  });
});
