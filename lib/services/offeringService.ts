/**
 * lib/services/offeringService.ts
 *
 * Class offerings — the term-scoped unit everything gradeable hangs off.
 *
 * ── Two operations that look alike and are not ───────────────────────────────
 *
 *   assignInstructor  hands an EXISTING offering to someone else. Same term,
 *                     same tasks, same grades — the new instructor inherits the
 *                     class as it stands. This is how a legacy offering owned by
 *                     the admin is handed to a real attendant.
 *
 *   promoteClass      ENDS the current offering and opens a new one. The class
 *                     keeps its students and its section row, but the new
 *                     instructor starts from an empty term: no tasks, no
 *                     sessions, no grades, and no visibility into what came
 *                     before. This is the semester rollover.
 *
 * Confusing the two is the difference between "handing over a class" and
 * "wiping a class", so they are deliberately separate entry points.
 *
 * ── The active_key invariant ─────────────────────────────────────────────────
 * ClassOffering.active_key holds section_id while active and NULL once closed,
 * and carries a unique index. That is what enforces one active offering per
 * section at the database level. It must move in lockstep with is_active, and
 * this module is the only place that writes either.
 */

import { Prisma, type Role } from "@prisma/client";
import { db } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/db/audit";
import { hashPassword } from "@/lib/auth/password";
import { sendInstructorWelcomeEmail } from "@/lib/email/brevo";
import { offeringIdWhere, type OfferingScope } from "@/lib/auth/scope";

// ── Errors ────────────────────────────────────────────────────────────────────

export class SectionAlreadyTeachingError extends Error {
  readonly httpStatus = 409;
  constructor(sectionName: string) {
    super(
      `${sectionName} is already being taught this term. Promote the class to start a new term, or reassign the existing one.`,
    );
    this.name = "SectionAlreadyTeachingError";
  }
}

export class OfferingNotFoundError extends Error {
  readonly httpStatus = 404;
  constructor() {
    super("Class not found.");
    this.name = "OfferingNotFoundError";
  }
}

export class NoActiveOfferingError extends Error {
  readonly httpStatus = 409;
  constructor() {
    super("This section is not currently being taught, so there is nothing to promote.");
    this.name = "NoActiveOfferingError";
  }
}

export class InvalidInstructorError extends Error {
  readonly httpStatus = 400;
  constructor(reason: string) {
    super(reason);
    this.name = "InvalidInstructorError";
  }
}

export class OfferingClosedError extends Error {
  readonly httpStatus = 409;
  constructor() {
    super("This term has ended and can no longer be changed.");
    this.name = "OfferingClosedError";
  }
}

export class EmailTakenError extends Error {
  readonly httpStatus = 409;
  constructor(email: string) {
    super(`An account already exists for ${email}.`);
    this.name = "EmailTakenError";
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

/** The label stored for a term. Derived, so nobody has to name one. */
export function termLabel(semester: number): string {
  return `Semester ${semester}`;
}

export class CourseNotAssignedError extends Error {
  readonly httpStatus = 400;
  constructor() {
    super(
      "That instructor is not assigned to this course. Add it to their courses first, or pick one they already teach.",
    );
    this.name = "CourseNotAssignedError";
  }
}

/**
 * Refuses a course the instructor is not qualified to teach.
 *
 * ADMIN is exempt — they hold the legacy offerings and are not "assigned"
 * courses in the first place.
 */
async function assertCourseAllowed(instructorId: string, courseId: string): Promise<void> {
  const instructor = await db.user.findUnique({
    where: { id: instructorId },
    select: { role: true },
  });
  if (instructor?.role === "ADMIN") return;

  const allowed = await db.instructorCourse.findUnique({
    where: { instructor_id_course_id: { instructor_id: instructorId, course_id: courseId } },
    select: { id: true },
  });
  if (!allowed) throw new CourseNotAssignedError();
}

// ── Instructor ↔ course ───────────────────────────────────────────────────────

/** The courses an instructor may be given a class in. */
export async function listInstructorCourses(instructorId: string) {
  const rows = await db.instructorCourse.findMany({
    where: { instructor_id: instructorId },
    select: { course: { select: { id: true, code: true, name: true, is_active: true } } },
    orderBy: { course: { code: "asc" } },
  });
  return rows.map((r) => r.course);
}

/**
 * Replaces an instructor's course list.
 *
 * Courses they are currently teaching cannot be removed — the class would be
 * left set to a subject they are no longer qualified for, which is worse than
 * refusing the edit.
 */
export async function setInstructorCourses(params: {
  instructorId: string;
  courseIds: string[];
  actorId: string;
  ipAddress: string;
}): Promise<{ assigned: number; keptInUse: string[] }> {
  const wanted = new Set(params.courseIds);

  const inUse = await db.classOffering.findMany({
    where: { instructor_id: params.instructorId, is_active: true },
    select: { course: { select: { id: true, code: true } } },
  });
  const keptInUse: string[] = [];
  for (const o of inUse) {
    if (!wanted.has(o.course.id)) {
      wanted.add(o.course.id);
      keptInUse.push(o.course.code);
    }
  }

  await db.$transaction([
    db.instructorCourse.deleteMany({
      where: { instructor_id: params.instructorId, course_id: { notIn: [...wanted] } },
    }),
    db.instructorCourse.createMany({
      data: [...wanted].map((course_id) => ({ instructor_id: params.instructorId, course_id })),
      skipDuplicates: true,
    }),
  ]);

  void writeAuditLog({
    actorId: params.actorId,
    action: "INSTRUCTOR_COURSES_UPDATED",
    entityType: "user",
    entityId: params.instructorId,
    metadata: { coursesAssigned: [...wanted], keptInUse },
    ipAddress: params.ipAddress,
  });

  return { assigned: wanted.size, keptInUse };
}

/** Roles allowed to hold an offering. ADMIN qualifies so legacy rows have an owner. */
const INSTRUCTOR_ROLES: Role[] = ["LAB_ATTENDANT", "ADMIN"];

async function assertValidInstructor(instructorId: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: instructorId },
    select: { role: true, is_active: true },
  });
  if (!user) throw new InvalidInstructorError("That instructor account does not exist.");
  if (!user.is_active) throw new InvalidInstructorError("That instructor account is deactivated.");
  if (!INSTRUCTOR_ROLES.includes(user.role)) {
    throw new InvalidInstructorError("Only a lab attendant or an admin can be assigned a class.");
  }
}

/**
 * The transaction client as seen inside db.$transaction.
 *
 * Not Prisma.TransactionClient: `db` is an extended client (the soft-delete
 * extension in lib/db/prisma.ts), and the extension changes the client's type,
 * so the stock alias does not match.
 */
type Tx = Omit<typeof db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends">;

/** Current members of a section — the roster an offering freezes at its start. */
function rosterOf(tx: Tx, sectionId: string) {
  return tx.user.findMany({
    where: { section_id: sectionId, role: { in: ["STUDENT", "CLASSADMIN"] }, is_active: true },
    select: { id: true },
  });
}

// ── Reads ─────────────────────────────────────────────────────────────────────

export interface OfferingSummary {
  id: string;
  term: string;
  is_active: boolean;
  section: { id: string; name: string; batch: string };
  /** The section name as it was during this term, which may differ from today's. */
  section_label_snapshot: string;
  course: { id: string; code: string; name: string };
  instructor: { id: string; name: string; email: string };
  memberCount: number;
  taskCount: number;
  sessionCount: number;
  started_at: string;
  ended_at: string | null;
}

/**
 * Offerings visible to the caller. An attendant sees the ones he owns — active
 * and closed — so the terms he has finished teaching stay readable.
 */
export async function listOfferings(
  scope: OfferingScope,
  opts: { activeOnly?: boolean } = {},
): Promise<OfferingSummary[]> {
  const rows = await db.classOffering.findMany({
    where: {
      // offeringIdWhere, not offeringWhere — on this table the column is `id`.
      ...offeringIdWhere(scope),
      ...(opts.activeOnly ? { is_active: true } : {}),
    },
    select: {
      id: true,
      term: true,
      is_active: true,
      section_label_snapshot: true,
      started_at: true,
      ended_at: true,
      section: { select: { id: true, name: true, batch: true } },
      course: { select: { id: true, code: true, name: true } },
      instructor: { select: { id: true, name: true, email: true } },
      _count: {
        select: { members: true, task_assignments: true, lab_sessions: true },
      },
    },
    orderBy: [{ is_active: "desc" }, { started_at: "desc" }],
  });

  return rows.map((o) => ({
    id: o.id,
    term: o.term,
    is_active: o.is_active,
    section: o.section,
    section_label_snapshot: o.section_label_snapshot,
    course: o.course,
    instructor: o.instructor,
    memberCount: o._count.members,
    taskCount: o._count.task_assignments,
    sessionCount: o._count.lab_sessions,
    started_at: o.started_at.toISOString(),
    ended_at: o.ended_at?.toISOString() ?? null,
  }));
}

export async function getOffering(offeringId: string) {
  const offering = await db.classOffering.findUnique({
    where: { id: offeringId },
    select: {
      id: true,
      term: true,
      is_active: true,
      section_label_snapshot: true,
      started_at: true,
      ended_at: true,
      attendance_max_pts: true,
      attendance_weight: true,
      task_weight: true,
      quiz_weight: true,
      grades_visible: true,
      show_percentage: true,
      show_letter_grade: true,
      wrapup_enabled: true,
      section: { select: { id: true, name: true, batch: true } },
      course: { select: { id: true, code: true, name: true } },
      instructor: { select: { id: true, name: true, email: true } },
      _count: { select: { members: true, task_assignments: true, lab_sessions: true } },
    },
  });
  if (!offering) throw new OfferingNotFoundError();
  return offering;
}

/** Lab attendants, for the admin's assignment dropdowns. */
export async function listAttendants() {
  const rows = await db.user.findMany({
    where: { role: "LAB_ATTENDANT" },
    select: {
      id: true,
      name: true,
      email: true,
      is_active: true,
      last_login_at: true,
      created_at: true,
      _count: { select: { offerings_taught: true } },
      taught_courses: {
        select: { course: { select: { id: true, code: true, name: true } } },
        orderBy: { course: { code: "asc" } },
      },
    },
    orderBy: { created_at: "desc" },
  });
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    email: a.email,
    is_active: a.is_active,
    last_login_at: a.last_login_at?.toISOString() ?? null,
    classCount: a._count.offerings_taught,
    courses: a.taught_courses.map((t) => t.course),
    created_at: a.created_at.toISOString(),
  }));
}

// ── Attendant accounts ────────────────────────────────────────────────────────

/**
 * The temporary password for a new account: the local part of its own address.
 *
 * Same convention students already use — 22021519-040@uog.edu.pk signs in with
 * 22021519-040 — so there is one rule to explain rather than two. It is
 * therefore guessable by anyone who knows the address, which is why the account
 * is forced to change it at first sign-in and the e-mail says so outright.
 */
export function defaultPasswordFor(email: string): string {
  return email.trim().toLowerCase().split("@")[0] ?? "";
}

/**
 * Creates a lab instructor and e-mails them their sign-in details.
 *
 * The e-mail is best-effort: SMTP failing must not cost the admin the account
 * they just created, so the temporary password is returned either way and the
 * result reports whether the message actually went out.
 */
export async function createAttendant(params: {
  name: string;
  email: string;
  createdBy: string;
  ipAddress: string;
  /** Courses they are qualified to teach; editable afterwards. */
  courseIds?: string[];
  /**
   * Set false to skip the welcome e-mail. Only the verification scripts do
   * this — they create throwaway accounts at real @uog.edu.pk addresses, which
   * would otherwise send mail that bounces and burns the SMTP quota.
   */
  notify?: boolean;
}): Promise<{ id: string; email: string; tempPassword: string; emailSent: boolean }> {
  const email = params.email.trim().toLowerCase();
  const tempPassword = defaultPasswordFor(email);
  if (!tempPassword) throw new InvalidInstructorError("That email address has no username part.");

  let user: { id: string; email: string; name: string };
  try {
    user = await db.user.create({
      data: {
        name: params.name.trim(),
        email,
        password_hash: await hashPassword(tempPassword),
        role: "LAB_ATTENDANT",
        // Forced: the password is derivable from the address until they change it.
        must_change_password: true,
        is_verified: false,
      },
      select: { id: true, email: true, name: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new EmailTakenError(email);
    }
    throw err;
  }

  if (params.courseIds?.length) {
    await setInstructorCourses({
      instructorId: user.id,
      courseIds: params.courseIds,
      actorId: params.createdBy,
      ipAddress: params.ipAddress,
    });
  }

  let emailSent = false;
  if (params.notify !== false) {
    try {
      await sendInstructorWelcomeEmail({ to: email, name: user.name, tempPassword });
      emailSent = true;
    } catch (err) {
      console.warn("[offering] instructor welcome e-mail failed — account still created:", err);
    }
  }

  void writeAuditLog({
    actorId: params.createdBy,
    action: "LAB_ATTENDANT_CREATED",
    entityType: "user",
    entityId: user.id,
    // The password is never logged: it is derivable from the address on record.
    metadata: { email, emailSent },
    ipAddress: params.ipAddress,
  });

  return { id: user.id, email: user.email, tempPassword, emailSent };
}

/**
 * Deactivates an attendant. His offerings are deliberately left in place — the
 * classes still exist and still have students, so an admin reassigns them rather
 * than having them silently vanish along with the account.
 */
export async function deactivateAttendant(params: {
  attendantId: string;
  actorId: string;
  ipAddress: string;
}): Promise<{ orphanedOfferings: number }> {
  const user = await db.user.findUnique({
    where: { id: params.attendantId },
    select: { role: true, is_active: true },
  });
  if (!user || user.role !== "LAB_ATTENDANT") throw new InvalidInstructorError("Not a lab attendant.");
  if (!user.is_active) throw new InvalidInstructorError("That account is already deactivated.");

  const now = new Date();
  await db.$transaction([
    db.user.update({ where: { id: params.attendantId }, data: { is_active: false }, select: { id: true } }),
    db.refreshToken.updateMany({
      where: { user_id: params.attendantId, revoked_at: null },
      data: { revoked_at: now },
    }),
  ]);

  const orphanedOfferings = await db.classOffering.count({
    where: { instructor_id: params.attendantId, is_active: true },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "LAB_ATTENDANT_DEACTIVATED",
    entityType: "user",
    entityId: params.attendantId,
    metadata: { orphanedOfferings },
    ipAddress: params.ipAddress,
  });

  return { orphanedOfferings };
}

// ── Offerings ─────────────────────────────────────────────────────────────────

/** Starts a term for a section that is not currently being taught. */
export async function createOffering(params: {
  sectionId: string;
  courseId: string;
  instructorId: string;
  semester: number;
  createdBy: string;
  ipAddress: string;
}) {
  await assertValidInstructor(params.instructorId);
  await assertCourseAllowed(params.instructorId, params.courseId);

  const section = await db.section.findUnique({
    where: { id: params.sectionId },
    select: { id: true, name: true },
  });
  if (!section) throw new OfferingNotFoundError();

  const offering = await db.$transaction(async (tx) => {
    const existing = await tx.classOffering.findUnique({
      where: { active_key: params.sectionId },
      select: { id: true },
    });
    if (existing) throw new SectionAlreadyTeachingError(section.name);

    const created = await tx.classOffering.create({
      data: {
        section_id: params.sectionId,
        course_id: params.courseId,
        instructor_id: params.instructorId,
        created_by: params.createdBy,
        semester: params.semester,
        term: termLabel(params.semester),
        section_label_snapshot: section.name,
        is_active: true,
        active_key: params.sectionId,
      },
      select: { id: true },
    });

    const roster = await rosterOf(tx, params.sectionId);
    if (roster.length > 0) {
      await tx.offeringMember.createMany({
        data: roster.map((s) => ({ offering_id: created.id, student_id: s.id })),
        skipDuplicates: true,
      });
    }
    return created;
  });

  void writeAuditLog({
    actorId: params.createdBy,
    action: "OFFERING_CREATED",
    entityType: "class_offering",
    entityId: offering.id,
    metadata: { sectionId: params.sectionId, courseId: params.courseId, semester: params.semester },
    ipAddress: params.ipAddress,
  });

  return offering;
}

/** Creates a brand-new section together with its first term. */
export async function createClassWithOffering(params: {
  name: string;
  batch: string;
  courseId: string;
  instructorId: string;
  semester: number;
  createdBy: string;
  ipAddress: string;
}) {
  await assertValidInstructor(params.instructorId);
  await assertCourseAllowed(params.instructorId, params.courseId);

  const result = await db.$transaction(async (tx) => {
    const section = await tx.section.create({
      data: { name: params.name.trim(), batch: params.batch.trim() },
      select: { id: true, name: true },
    });
    const offering = await tx.classOffering.create({
      data: {
        section_id: section.id,
        course_id: params.courseId,
        instructor_id: params.instructorId,
        created_by: params.createdBy,
        semester: params.semester,
        term: termLabel(params.semester),
        section_label_snapshot: section.name,
        is_active: true,
        active_key: section.id,
      },
      select: { id: true },
    });
    // A new section has no students yet, so there is no roster to freeze.
    return { sectionId: section.id, offeringId: offering.id };
  });

  void writeAuditLog({
    actorId: params.createdBy,
    action: "SECTION_CREATED",
    entityType: "section",
    entityId: result.sectionId,
    metadata: { name: params.name, batch: params.batch, offeringId: result.offeringId },
    ipAddress: params.ipAddress,
  });
  void writeAuditLog({
    actorId: params.createdBy,
    action: "OFFERING_CREATED",
    entityType: "class_offering",
    entityId: result.offeringId,
    metadata: { sectionId: result.sectionId, courseId: params.courseId, semester: params.semester },
    ipAddress: params.ipAddress,
  });

  return result;
}

/**
 * Hands an existing offering to a different instructor.
 *
 * The term is unchanged, so the incoming instructor inherits this class exactly
 * as it stands — tasks, sessions and grades included. Use promoteClass instead
 * when the intent is a fresh start.
 */
export async function assignInstructor(params: {
  offeringId: string;
  instructorId: string;
  actorId: string;
  ipAddress: string;
}) {
  await assertValidInstructor(params.instructorId);

  const offering = await db.classOffering.findUnique({
    where: { id: params.offeringId },
    select: { id: true, instructor_id: true, is_active: true },
  });
  if (!offering) throw new OfferingNotFoundError();

  const updated = await db.classOffering.update({
    where: { id: params.offeringId },
    data: { instructor_id: params.instructorId },
    select: { id: true, instructor_id: true },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "OFFERING_INSTRUCTOR_ASSIGNED",
    entityType: "class_offering",
    entityId: params.offeringId,
    metadata: { from: offering.instructor_id, to: params.instructorId },
    ipAddress: params.ipAddress,
  });

  return updated;
}

/**
 * Grading configuration for a term, editable by the owning attendant.
 *
 * Changes are retroactive — every grade in the class moves the moment a weight
 * does — so each change is audited with its before and after values.
 */
export async function updateOfferingSettings(params: {
  offeringId: string;
  data: {
    semester?: number;
    attendance_max_pts?: number;
    attendance_weight?: number;
    task_weight?: number;
    quiz_weight?: number;
    grades_visible?: boolean;
    show_percentage?: boolean;
    show_letter_grade?: boolean;
  };
  actorId: string;
  ipAddress: string;
}) {
  const before = await db.classOffering.findUnique({
    where: { id: params.offeringId },
    select: {
      is_active: true,
      semester: true,
      attendance_max_pts: true,
      attendance_weight: true,
      task_weight: true,
      quiz_weight: true,
      grades_visible: true,
      show_percentage: true,
      show_letter_grade: true,
    },
  });
  if (!before) throw new OfferingNotFoundError();
  if (!before.is_active) throw new OfferingClosedError();

  const updated = await db.classOffering.update({
    where: { id: params.offeringId },
    // The stored label follows the semester, so they can never disagree.
    data: {
      ...params.data,
      ...(params.data.semester !== undefined ? { term: termLabel(params.data.semester) } : {}),
    },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "OFFERING_SETTINGS_UPDATED",
    entityType: "class_offering",
    entityId: params.offeringId,
    metadata: { before, changes: params.data },
    ipAddress: params.ipAddress,
  });

  return updated;
}

/**
 * Ends a term without starting a new one. The section is then untaught until
 * someone creates the next offering.
 */
export async function closeOffering(params: {
  offeringId: string;
  actorId: string;
  ipAddress: string;
}) {
  const offering = await db.classOffering.findUnique({
    where: { id: params.offeringId },
    select: { id: true, is_active: true },
  });
  if (!offering) throw new OfferingNotFoundError();
  if (!offering.is_active) throw new OfferingClosedError();

  await db.classOffering.update({
    where: { id: params.offeringId },
    // active_key must clear alongside is_active — see the invariant note above.
    data: { is_active: false, active_key: null, ended_at: new Date() },
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "OFFERING_CLOSED",
    entityType: "class_offering",
    entityId: params.offeringId,
    ipAddress: params.ipAddress,
  });
}

/**
 * The semester rollover, as one transaction.
 *
 * The section row survives and keeps its students; what changes is which
 * offering is current. Because every grade query scopes to the active offering,
 * the students' marks reset to zero without anything being deleted — the closed
 * offering still holds the full history for them and for the previous
 * instructor to read.
 *
 * The CLASSADMIN role is cleared because it was a deputy the *previous*
 * instructor chose; the incoming one picks his own.
 */
export async function promoteClass(params: {
  sectionId: string;
  name?: string;
  batch?: string;
  courseId: string;
  instructorId: string;
  /** The semester being moved INTO — normally the current one plus 1. */
  semester: number;
  actorId: string;
  ipAddress: string;
}) {
  await assertValidInstructor(params.instructorId);
  await assertCourseAllowed(params.instructorId, params.courseId);

  const course = await db.course.findUnique({
    where: { id: params.courseId },
    select: { id: true },
  });
  if (!course) throw new OfferingNotFoundError();

  const result = await db.$transaction(async (tx) => {
    const current = await tx.classOffering.findUnique({
      where: { active_key: params.sectionId },
      select: { id: true, term: true, semester: true, instructor_id: true },
    });
    if (!current) throw new NoActiveOfferingError();

    // 1. Rename the class if it is moving up a year.
    const section = await tx.section.update({
      where: { id: params.sectionId },
      data: {
        ...(params.name ? { name: params.name.trim() } : {}),
        ...(params.batch ? { batch: params.batch.trim() } : {}),
      },
      select: { id: true, name: true },
    });

    // 2. Close the outgoing term. This MUST precede creating the new one:
    //    both would hold active_key = section_id, and the unique index is
    //    checked per statement, not deferred to commit.
    await tx.classOffering.update({
      where: { id: current.id },
      data: { is_active: false, active_key: null, ended_at: new Date() },
    });

    // 3. Carry the roster over, then clear the outgoing deputy.
    const roster = await rosterOf(tx, params.sectionId);
    const demoted = await tx.user.updateMany({
      where: { section_id: params.sectionId, role: "CLASSADMIN" },
      data: { role: "STUDENT" },
    });

    // 4. Open the new term under its new instructor.
    const next = await tx.classOffering.create({
      data: {
        section_id: params.sectionId,
        course_id: params.courseId,
        instructor_id: params.instructorId,
        created_by: params.actorId,
        semester: params.semester,
        term: termLabel(params.semester),
        section_label_snapshot: section.name,
        is_active: true,
        active_key: params.sectionId,
      },
      select: { id: true },
    });

    if (roster.length > 0) {
      await tx.offeringMember.createMany({
        data: roster.map((s) => ({ offering_id: next.id, student_id: s.id })),
        skipDuplicates: true,
      });
    }

    return {
      closedOfferingId: current.id,
      previousInstructorId: current.instructor_id,
      previousTerm: current.term,
      previousSemester: current.semester,
      newOfferingId: next.id,
      studentsCarried: roster.length,
      classAdminsReset: demoted.count,
    };
  });

  void writeAuditLog({
    actorId: params.actorId,
    action: "CLASS_PROMOTED",
    entityType: "section",
    entityId: params.sectionId,
    metadata: {
      closedOfferingId: result.closedOfferingId,
      previousTerm: result.previousTerm,
      previousSemester: result.previousSemester,
      previousInstructorId: result.previousInstructorId,
      newOfferingId: result.newOfferingId,
      newInstructorId: params.instructorId,
      newCourseId: params.courseId,
      newSemester: params.semester,
      studentsCarried: result.studentsCarried,
      classAdminsReset: result.classAdminsReset,
    },
    ipAddress: params.ipAddress,
  });

  return result;
}

// ── Roster maintenance ────────────────────────────────────────────────────────
//
// OfferingMember is system-maintained: there is no UI for it. These three
// helpers are the only writers, and userService calls them wherever section
// membership changes. They are all no-ops when the section is not being taught.

/** Records a student joining the section's current term. */
export async function syncMemberJoin(sectionId: string, studentIds: string[]): Promise<number> {
  if (studentIds.length === 0) return 0;
  const offering = await db.classOffering.findUnique({
    where: { active_key: sectionId },
    select: { id: true },
  });
  if (!offering) return 0;

  const { count } = await db.offeringMember.createMany({
    data: studentIds.map((id) => ({ offering_id: offering.id, student_id: id })),
    skipDuplicates: true,
  });
  return count;
}

/**
 * Marks a student as having left every term they are currently in.
 *
 * Only open memberships are touched, so a student who left a previous term keeps
 * that term's original departure date.
 */
export async function syncMemberLeave(studentId: string): Promise<number> {
  const { count } = await db.offeringMember.updateMany({
    where: { student_id: studentId, left_at: null },
    data: { left_at: new Date() },
  });
  return count;
}

/** Reverses syncMemberLeave for the section's current term only. */
export async function syncMemberRejoin(sectionId: string | null, studentId: string): Promise<void> {
  if (!sectionId) return;
  const offering = await db.classOffering.findUnique({
    where: { active_key: sectionId },
    select: { id: true },
  });
  if (!offering) return;

  await db.offeringMember.upsert({
    where: { offering_id_student_id: { offering_id: offering.id, student_id: studentId } },
    update: { left_at: null },
    create: { offering_id: offering.id, student_id: studentId },
  });
}
