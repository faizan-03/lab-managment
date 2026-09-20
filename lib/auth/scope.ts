/**
 * lib/auth/scope.ts
 *
 * The single gate for multi-instructor data isolation.
 *
 * Every row a LAB_ATTENDANT may touch is reachable from exactly one
 * ClassOffering, so authorisation reduces to one question: which offerings does
 * this actor own? An ADMIN owns all of them; an attendant owns the ones where
 * he is the instructor; nobody else has a scope at all.
 *
 * ── Why this is a module and not a `where` clause per route ──────────────────
 * There are ~35 admin routes and 41 files that filter by section today. A single
 * forgotten filter is not a bug, it is one attendant reading another's students.
 * So the scope is a *required parameter* on every shared service: a call site
 * that forgets it fails to compile. That is the real enforcement — this module
 * only has to be correct once.
 *
 * ── Read scope vs. write scope ───────────────────────────────────────────────
 * An attendant keeps read access to offerings he has finished teaching, because
 * they are his own records. He must not keep *write* access to them — a closed
 * term is frozen. Hence two resolvers; use the write one for any mutation.
 *
 * ── The empty-scope rule ─────────────────────────────────────────────────────
 * An attendant with no classes must see NOTHING, not everything. The filter for
 * an empty scope is `{ offering_id: { in: [] } }`, which matches no rows — never
 * `{}`, which matches all of them. This is the one mistake in here that would be
 * catastrophic and silent, so it is asserted directly in scope.test.ts.
 */

import type { Role } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { ForbiddenError, requireRole } from "./session";

// ── Errors ────────────────────────────────────────────────────────────────────

/**
 * Deliberately 404 rather than 403: telling one instructor that another's
 * session exists but is off-limits turns id-guessing into a discovery tool.
 */
export class NotFoundError extends Error {
  readonly httpStatus = 404;
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

/** What an actor may reach. `all` is ADMIN-only and skips filtering entirely. */
export type OfferingScope =
  | { kind: "all" }
  | { kind: "offerings"; ids: readonly string[] };

/** Minimal actor shape — satisfied by Session, without importing it. */
export interface ScopeActor {
  userId: string;
  role: Role;
}

/** How a role maps to a scope. Exhaustive over Role by design. */
export type ScopeKind = "all" | "owned" | "denied";

// ── Pure logic (no database — unit tested) ────────────────────────────────────

/**
 * The scope a role is entitled to, before any lookup.
 *
 * Exhaustive on purpose: adding a Role without deciding its scope is a compile
 * error here rather than a silent "denied" (or worse, a silent "all") later.
 */
export function scopeKindForRole(role: Role): ScopeKind {
  switch (role) {
    case "ADMIN":
      return "all";
    case "LAB_ATTENDANT":
      return "owned";
    case "CLASSADMIN":
    case "STUDENT":
      // Students and class admins reach their own data through their active
      // offering, not through an instructor scope. They have no staff surface.
      return "denied";
    default: {
      const _exhaustive: never = role;
      return _exhaustive;
    }
  }
}

/**
 * A Prisma `where` fragment constraining rows to the scope.
 *
 * Spread into any model carrying `offering_id`:
 *     where: { ...offeringWhere(scope), status: "PENDING" }
 *
 * Or nest it for models that reach an offering through a relation:
 *     where: { lab_session: offeringWhere(scope) }
 *     where: { conversation: offeringWhere(scope) }
 */
export function offeringWhere(
  scope: OfferingScope,
): Record<string, never> | { offering_id: { in: string[] } } {
  if (scope.kind === "all") return {};
  // NOTE: an empty id list must stay an empty `in`, which matches nothing.
  // Collapsing it to `{}` would hand an attendant with no classes the whole
  // database. See scope.test.ts.
  return { offering_id: { in: [...scope.ids] } };
}

/**
 * The same constraint for queries against ClassOffering itself, where the
 * column is `id` rather than `offering_id`.
 *
 * Separate from offeringWhere on purpose: passing the wrong one silently
 * filters the wrong column, and on a table without `offering_id` Prisma would
 * reject it rather than quietly matching everything.
 */
export function offeringIdWhere(
  scope: OfferingScope,
): Record<string, never> | { id: { in: string[] } } {
  if (scope.kind === "all") return {};
  return { id: { in: [...scope.ids] } };
}

/**
 * A Prisma `where` fragment for User queries that must be limited to students
 * enrolled in the scope's offerings. Used for roster reads.
 *
 * `left_at: null` keeps departed students out of the live roster while leaving
 * their historical rows intact.
 */
export function rosterWhere(
  scope: OfferingScope,
): Record<string, never> | {
  offering_memberships: { some: { offering_id: { in: string[] }; left_at: null } };
} {
  if (scope.kind === "all") return {};
  return {
    offering_memberships: {
      some: { offering_id: { in: [...scope.ids] }, left_at: null },
    },
  };
}

/**
 * A Prisma `where` fragment for Section queries, limiting them to sections the
 * scope has taught — currently or in a finished term.
 */
export function sectionWhere(
  scope: OfferingScope,
): Record<string, never> | { offerings: { some: { id: { in: string[] } } } } {
  if (scope.kind === "all") return {};
  return { offerings: { some: { id: { in: [...scope.ids] } } } };
}

/** Whether the scope reaches one specific offering. */
export function canReachOffering(scope: OfferingScope, offeringId: string): boolean {
  if (scope.kind === "all") return true;
  return scope.ids.includes(offeringId);
}

/**
 * Intersects a scope with a caller-requested set of offerings.
 *
 * Use when a route takes offering ids from the client: the result is what the
 * actor asked for *and* is entitled to, so an attendant passing someone else's
 * id gets an empty scope rather than their data.
 */
export function narrowScope(scope: OfferingScope, requested: readonly string[]): OfferingScope {
  if (scope.kind === "all") return { kind: "offerings", ids: [...requested] };
  const owned = new Set(scope.ids);
  return { kind: "offerings", ids: requested.filter((id) => owned.has(id)) };
}

/** True when the scope can reach nothing at all. */
export function isEmptyScope(scope: OfferingScope): boolean {
  return scope.kind === "offerings" && scope.ids.length === 0;
}

// ── Database-backed resolution ────────────────────────────────────────────────

/**
 * Resolves an actor's READ scope — every offering they own, active or closed.
 *
 * Resolve once per request in the route handler and thread it into the services;
 * they require it as a parameter, so it is naturally resolved exactly once. One
 * indexed lookup on (instructor_id, is_active); ADMIN skips the query entirely.
 */
export async function resolveScope(actor: ScopeActor): Promise<OfferingScope> {
  const kind = scopeKindForRole(actor.role);
  if (kind === "all") return { kind: "all" };
  if (kind === "denied") throw new ForbiddenError(actor.role, ["ADMIN", "LAB_ATTENDANT"]);

  const offerings = await db.classOffering.findMany({
    where: { instructor_id: actor.userId },
    select: { id: true },
  });
  return { kind: "offerings", ids: offerings.map((o) => o.id) };
}

/**
 * Resolves an actor's WRITE scope — active offerings only.
 *
 * A finished term is frozen: the attendant who taught it keeps reading it but
 * can no longer add tasks, mark attendance or change grades in it.
 */
export async function resolveWriteScope(actor: ScopeActor): Promise<OfferingScope> {
  const kind = scopeKindForRole(actor.role);
  if (kind === "all") return { kind: "all" };
  if (kind === "denied") throw new ForbiddenError(actor.role, ["ADMIN", "LAB_ATTENDANT"]);

  const offerings = await db.classOffering.findMany({
    where: { instructor_id: actor.userId, is_active: true },
    select: { id: true },
  });
  return { kind: "offerings", ids: offerings.map((o) => o.id) };
}

/** Throws unless the actor may read this offering. */
export async function assertOfferingAccess(
  actor: ScopeActor,
  offeringId: string,
): Promise<void> {
  const scope = await resolveScope(actor);
  if (!canReachOffering(scope, offeringId)) {
    throw new ForbiddenError(actor.role, ["owner of this class"]);
  }
}

/**
 * Throws unless the actor may write to this offering.
 * Non-admins are additionally refused on closed offerings.
 */
export async function assertOfferingWritable(
  actor: ScopeActor,
  offeringId: string,
): Promise<void> {
  const scope = await resolveWriteScope(actor);
  if (!canReachOffering(scope, offeringId)) {
    throw new ForbiddenError(actor.role, ["owner of this active class"]);
  }
}

/**
 * The offering a section is currently being taught under, or null.
 *
 * Single-row probe on the `active_key` unique index — `active_key` holds
 * section_id while active and NULL once closed, so this is the cheapest
 * possible lookup rather than a filtered scan.
 */
export async function activeOfferingForSection(sectionId: string) {
  return db.classOffering.findUnique({
    where: { active_key: sectionId },
    select: {
      id: true,
      course_id: true,
      instructor_id: true,
      term: true,
      section_id: true,
      attendance_max_pts: true,
      attendance_weight: true,
      task_weight: true,
      quiz_weight: true,
      grades_visible: true,
      show_percentage: true,
      show_letter_grade: true,
      wrapup_enabled: true,
    },
  });
}

/**
 * The offering a student is currently enrolled in, or null.
 *
 * This is what every student-facing read scopes to, and why a promoted student
 * starts from zero without any explicit reset: their grade is computed against
 * the new offering, which has no tasks or sessions yet.
 */
export async function activeOfferingForStudent(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { section_id: true },
  });
  if (!user?.section_id) return null;
  return activeOfferingForSection(user.section_id);
}

/**
 * Throws unless the actor may act on this student.
 *
 * Deliberately uses the WRITE scope. With the read scope, an instructor whose
 * term has ended would still match a student who has since moved on to someone
 * else's class — and could delete or promote them there.
 *
 * Membership is not filtered on left_at, so a departed student can still be
 * restored by the instructor whose class they are in.
 */
export async function assertStudentWritable(
  actor: ScopeActor,
  studentId: string,
): Promise<void> {
  const scope = await resolveWriteScope(actor);
  if (scope.kind === "all") return;

  const member = await db.offeringMember.findFirst({
    where: { student_id: studentId, offering_id: { in: [...scope.ids] } },
    select: { id: true },
  });
  if (!member) throw new ForbiddenError(actor.role, ["this student's current instructor"]);
}

/**
 * Throws unless the actor may work with this task.
 *
 * A task is reachable when it is assigned to one of the actor's classes, or
 * when they created it and it has not been assigned to anyone yet — otherwise a
 * freshly created task would be unreachable by its own author.
 */
export async function assertTaskAccess(
  actor: ScopeActor,
  taskId: string,
): Promise<void> {
  const scope = await resolveScope(actor);
  if (scope.kind === "all") return;

  const reachable = await db.task.findFirst({
    where: {
      id: taskId,
      OR: [
        { assignments: { some: { offering_id: { in: [...scope.ids] } } } },
        { created_by: actor.userId, assignments: { none: {} } },
      ],
    },
    select: { id: true },
  });
  if (!reachable) throw new ForbiddenError(actor.role, ["instructor of a class this task is set for"]);
}

/** Throws unless the actor may read the section's current offering. */
export async function assertSectionAccess(
  actor: ScopeActor,
  sectionId: string,
): Promise<void> {
  if (scopeKindForRole(actor.role) === "all") return;
  const offering = await activeOfferingForSection(sectionId);
  if (!offering) throw new ForbiddenError(actor.role, ["owner of this class"]);
  await assertOfferingAccess(actor, offering.id);
}

/**
 * The section a request targets, for endpoints serving both class admins and
 * instructors.
 *
 * A CLASSADMIN is pinned to their own section and may not name another. Staff
 * have no single section — an attendant may teach several — so they name one,
 * and it is checked against what they actually teach.
 */
export async function resolveTargetSection(
  actor: ScopeActor & { sectionId?: string | null },
  requestedSectionId?: string | null,
): Promise<string> {
  if (actor.role === "CLASSADMIN") {
    if (!actor.sectionId) throw new ForbiddenError(actor.role, ["a class admin with a section"]);
    // A class admin naming someone else's section is refused outright rather
    // than quietly falling back to their own.
    if (requestedSectionId && requestedSectionId !== actor.sectionId) {
      throw new ForbiddenError(actor.role, ["their own section"]);
    }
    return actor.sectionId;
  }

  if (!requestedSectionId) {
    throw new ForbiddenError(actor.role, ["a request naming which class (sectionId) it is for"]);
  }
  await assertSectionAccess(actor, requestedSectionId);
  return requestedSectionId;
}

/**
 * Resolves a lab session the caller is entitled to work with, or throws.
 *
 * A CLASSADMIN is limited to sessions in their own section; an instructor to
 * sessions belonging to a term they teach. Returns the session's section so
 * callers need not re-read it.
 */
export async function assertLabSessionAccess(
  actor: ScopeActor & { sectionId?: string | null },
  labSessionId: string,
): Promise<{ sectionId: string; offeringId: string | null; isLocked: boolean }> {
  const labSession = await db.labSession.findUnique({
    where: { id: labSessionId },
    select: { section_id: true, offering_id: true, is_locked: true },
  });
  if (!labSession) throw new NotFoundError("Session not found");

  if (actor.role === "CLASSADMIN") {
    if (labSession.section_id !== actor.sectionId) throw new NotFoundError("Session not found");
  } else {
    const scope = await resolveScope(actor);
    // A session with no offering predates the migration and belongs to nobody,
    // so only an admin can reach it.
    if (!canReachOffering(scope, labSession.offering_id ?? "")) {
      throw new NotFoundError("Session not found");
    }
  }

  return {
    sectionId: labSession.section_id,
    offeringId: labSession.offering_id,
    isLocked: labSession.is_locked,
  };
}

/** Throws unless the caller owns the class a StudentRequest was raised in. */
export async function assertStudentRequestAccess(
  actor: ScopeActor,
  requestId: string,
): Promise<void> {
  const scope = await resolveScope(actor);
  if (scope.kind === "all") return;
  const req = await db.studentRequest.findUnique({
    where: { id: requestId },
    select: { offering_id: true },
  });
  if (!req || !canReachOffering(scope, req.offering_id ?? "")) {
    throw new NotFoundError("Request not found");
  }
}

/** Throws unless the caller owns the term an attendance correction belongs to. */
export async function assertCorrectionRequestAccess(
  actor: ScopeActor,
  requestId: string,
): Promise<void> {
  const scope = await resolveScope(actor);
  if (scope.kind === "all") return;
  const req = await db.attendanceUpdateRequest.findUnique({
    where: { id: requestId },
    select: { lab_session: { select: { offering_id: true } } },
  });
  if (!req || !canReachOffering(scope, req.lab_session.offering_id ?? "")) {
    throw new NotFoundError("Request not found");
  }
}

// ── Route helpers ─────────────────────────────────────────────────────────────

/**
 * The staff entry point: asserts the caller is ADMIN or LAB_ATTENDANT and
 * resolves their read scope in one step.
 *
 * Resolve once per request and thread the scope into the services — they take it
 * as a required parameter, so it naturally flows to every query that needs it.
 */
export async function requireScopedStaff(): Promise<{
  session: Awaited<ReturnType<typeof requireRole>>;
  scope: OfferingScope;
}> {
  const session = await requireRole("ADMIN", "LAB_ATTENDANT");
  return { session, scope: await resolveScope(session) };
}

/** Same, but resolving the write scope — active offerings only. */
export async function requireScopedStaffWrite(): Promise<{
  session: Awaited<ReturnType<typeof requireRole>>;
  scope: OfferingScope;
}> {
  const session = await requireRole("ADMIN", "LAB_ATTENDANT");
  return { session, scope: await resolveWriteScope(session) };
}
