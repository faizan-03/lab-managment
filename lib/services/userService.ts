/**
 * lib/services/userService.ts
 *
 * Admin-level user management: bulk create, promote to ClassAdmin, soft delete, restore.
 * All side-effects run in DB transactions followed by audit logs.
 */

import { Prisma }      from "@prisma/client";
import { db }           from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { writeAuditLog } from "@/lib/db/audit";
import { syncMemberJoin, syncMemberLeave, syncMemberRejoin } from "@/lib/services/offeringService";

// ── Bulk create students ───────────────────────────────────────────────────────

export interface BulkCreateStudentRow {
  name:        string;
  roll_number: string;
}

export interface BulkCreateStudentsParams {
  sectionId:  string;
  rows:       BulkCreateStudentRow[];
  createdBy:  string;
  ipAddress:  string;
}

export interface BulkCreateResult {
  created: number;
  skipped: string[]; // roll numbers that already existed
}

export async function bulkCreateStudents(
  params: BulkCreateStudentsParams,
): Promise<BulkCreateResult> {
  const skipped: string[] = [];
  const createdIds: string[] = [];
  let created = 0;

  for (const row of params.rows) {
    const email        = `${row.roll_number}@uog.edu.pk`;
    const passwordHash = await hashPassword(row.roll_number);

    try {
      const user = await db.user.create({
        data: {
          name:                 row.name,
          email,
          password_hash:        passwordHash,
          role:                 "STUDENT",
          roll_number:          row.roll_number,
          section_id:           params.sectionId,
          must_change_password: true,
          is_verified:          false,
        },
        select: { id: true },
      });
      createdIds.push(user.id);
      created++;
    } catch (err) {
      // Only swallow unique-constraint violations (duplicate email or roll_number)
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        skipped.push(row.roll_number);
      } else {
        throw err;
      }
    }
  }

  // Enrol them in the section's current term so the offering's frozen roster
  // stays accurate. No-op when the section is not being taught.
  await syncMemberJoin(params.sectionId, createdIds);

  try {
    await writeAuditLog({
      actorId:   params.createdBy,
      action:    "STUDENT_CREATED",
      metadata:  { sectionId: params.sectionId, count: created, skipped },
      ipAddress: params.ipAddress,
    });
  } catch (auditErr) {
    console.error("[bulkCreateStudents] writeAuditLog failed:", auditErr);
  }

  return { created, skipped };
}

// ── Promote student to ClassAdmin ─────────────────────────────────────────────

export interface PromoteToClassAdminParams {
  studentId:   string;
  promotedBy:  string;
  ipAddress:   string;
}

export async function promoteToClassAdmin(
  params: PromoteToClassAdminParams,
): Promise<void> {
  // Atomic conditional update: only update if the user exists, is a STUDENT, and is active
  const result = await db.user.updateMany({
    where: { id: params.studentId, role: "STUDENT", is_active: true },
    data:  { role: "CLASSADMIN" },
  });

  if (result.count === 0) {
    // Distinguish between "not found" and "wrong role"
    const user = await db.user.findUnique({
      where:  { id: params.studentId, is_active: true },
      select: { role: true },
    });
    if (!user) throw new Error("Student not found");
    throw new Error("Only students can be promoted to ClassAdmin");
  }

  // Fetch section for audit (best-effort after update)
  const updated = await db.user.findUnique({
    where:  { id: params.studentId },
    select: { section_id: true },
  });

  void writeAuditLog({
    actorId:    params.promotedBy,
    action:     "CLASSADMIN_PROMOTED",
    entityType: "user",
    entityId:   params.studentId,
    metadata:   { sectionId: updated?.section_id, promotedBy: params.promotedBy },
    ipAddress:  params.ipAddress,
  });
}

// ── Soft delete (direct — Admin only) ─────────────────────────────────────────

export interface SoftDeleteStudentParams {
  studentId:  string;
  deletedBy:  string;
  ipAddress:  string;
}

export async function softDeleteStudent(
  params: SoftDeleteStudentParams,
): Promise<void> {
  // Verify the user exists, is a student, and is currently active
  const user = await db.user.findUnique({
    where:  { id: params.studentId },
    select: { id: true, role: true, is_active: true },
  });

  if (!user)                  throw new Error("User not found");
  if (user.role === "ADMIN")  throw new Error("Admin accounts cannot be deactivated this way");
  if (!user.is_active)        throw new Error("User is already inactive");

  const now = new Date();

  await db.$transaction([
    db.user.update({
      where:  { id: params.studentId },
      data:   { is_active: false },
      select: { id: true },
    }),
    db.refreshToken.updateMany({
      where: { user_id: params.studentId, revoked_at: null },
      data:  { revoked_at: now },
    }),
  ]);

  // Mark them as departed in whichever term they were in, rather than removing
  // the row — the instructor of that term keeps a truthful record.
  await syncMemberLeave(params.studentId);

  void writeAuditLog({
    actorId:    params.deletedBy,
    action:     "STUDENT_SOFT_DELETED",
    entityType: "user",
    entityId:   params.studentId,
    ipAddress:  params.ipAddress,
  });
}

// ── Restore soft-deleted student ──────────────────────────────────────────────

export interface RestoreStudentParams {
  studentId:  string;
  restoredBy: string;
  ipAddress:  string;
}

export async function restoreStudent(
  params: RestoreStudentParams,
): Promise<void> {
  // Atomically restore — only updates a row that is currently soft-deleted (is_active: false) and is a STUDENT
  const result = await db.user.updateMany({
    where: { id: params.studentId, is_active: false, role: "STUDENT" },
    data:  { is_active: true },
  });

  if (result.count === 0) {
    // Determine whether the user simply doesn't exist or is already active
    const user = await db.user.findUnique({
      where:  { id: params.studentId, role: "STUDENT" },
      select: { is_active: true },
    });
    if (!user) throw new Error("Student not found");
    throw new Error("Student is already active");
  }

  const restored = await db.user.findUnique({
    where:  { id: params.studentId },
    select: { section_id: true },
  });
  await syncMemberRejoin(restored?.section_id ?? null, params.studentId);

  void writeAuditLog({
    actorId:    params.restoredBy,
    action:     "STUDENT_RESTORED",
    entityType: "user",
    entityId:   params.studentId,
    metadata:   { restoredBy: params.restoredBy },
    ipAddress:  params.ipAddress,
  });
}

// ── Demote ClassAdmin back to Student ─────────────────────────────────────────

export interface DemoteToStudentParams {
  studentId:  string;
  demotedBy:  string;
  ipAddress:  string;
}

export async function demoteToStudent(
  params: DemoteToStudentParams,
): Promise<void> {
  const result = await db.user.updateMany({
    where: { id: params.studentId, role: "CLASSADMIN", is_active: true },
    data:  { role: "STUDENT" },
  });

  if (result.count === 0) {
    const user = await db.user.findUnique({
      where:  { id: params.studentId, is_active: true },
      select: { role: true },
    });
    if (!user) throw new Error("User not found");
    throw new Error("Only class admins can be demoted to student");
  }

  void writeAuditLog({
    actorId:    params.demotedBy,
    action:     "CLASSADMIN_PROMOTED",
    entityType: "user",
    entityId:   params.studentId,
    metadata:   { demoted: true, demotedBy: params.demotedBy },
    ipAddress:  params.ipAddress,
  });
}
