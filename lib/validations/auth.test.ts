/**
 * Regression tests for e-mail normalisation on the auth paths.
 *
 * The login lookup is `where: { email }` against a case-sensitive column, so an
 * un-normalised address produces "Invalid email or password" for a perfectly
 * correct login — a browser autocapitalising the first letter is enough.
 */

import { describe, it, expect } from "vitest";
import { loginSchema } from "./auth";

describe("loginSchema email normalisation", () => {
  it.each([
    ["faizan@uog.edu.pk", "faizan@uog.edu.pk"],
    ["Faizan@uog.edu.pk", "faizan@uog.edu.pk"],
    ["FAIZAN@UOG.EDU.PK", "faizan@uog.edu.pk"],
    ["  Faizan@UOG.edu.pk  ", "faizan@uog.edu.pk"],
  ])("%s → %s", (input, expected) => {
    const parsed = loginSchema.parse({ email: input, password: "x" });
    expect(parsed.email).toBe(expected);
  });

  it("still rejects a malformed address", () => {
    expect(() => loginSchema.parse({ email: "NotAnEmail", password: "x" })).toThrow();
  });

  it("still requires a password", () => {
    expect(() => loginSchema.parse({ email: "a@b.com", password: "" })).toThrow();
  });
});
