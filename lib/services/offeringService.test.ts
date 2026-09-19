/**
 * Tests for the instructor default-password rule.
 *
 * The password is the local part of the account's own address — the same
 * convention students already use (22021519-040@uog.edu.pk signs in with
 * 22021519-040), so there is one rule to explain rather than two.
 */

import { describe, it, expect } from "vitest";
import { defaultPasswordFor } from "./offeringService";

describe("defaultPasswordFor", () => {
  it.each([
    ["22021519-040@uog.edu.pk", "22021519-040"],
    ["sana.iqbal@uog.edu.pk", "sana.iqbal"],
    ["ali@gmail.com", "ali"],
  ])("%s → %s", (email, expected) => {
    expect(defaultPasswordFor(email)).toBe(expected);
  });

  it("matches however the admin typed the address", () => {
    // The account is stored lower-cased, so the password must be too — or the
    // instructor would be told a password their own account rejects.
    expect(defaultPasswordFor("22021519-040@UOG.EDU.PK")).toBe("22021519-040");
    expect(defaultPasswordFor("  Sana.Iqbal@uog.edu.pk  ")).toBe("sana.iqbal");
  });

  it("keeps the whole local part, including dots and dashes", () => {
    expect(defaultPasswordFor("a.b-c_d@x.com")).toBe("a.b-c_d");
  });

  it("returns empty for an address with no local part, so the caller can refuse", () => {
    expect(defaultPasswordFor("@uog.edu.pk")).toBe("");
  });
});
