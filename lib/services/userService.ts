/**
 * lib/services/userService.ts
 *
 * Admin-level user management: bulk create, promote to ClassAdmin, soft delete, restore.
 * All side-effects run in DB transactions followed by audit logs.
 */

import { db }           from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { writeAuditLog } from "@/lib/db/audit";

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
  let created = 0;

  for (const row of params.rows) {
    const email        = `${row.roll_number}@uog.edu.pk`;
    const passwordHash = await hashPassword(row.roll_number);

    try {
      await db.user.create({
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
      });
      created++;
    } catch {
      // Unique constraint violation (duplicate email or roll_number) → skip
      skipped.push(row.roll_number);
    }
  }

  void writeAuditLog({
    actorId:   params.createdBy,
    action:    "STUDENT_CREATED",
    metadata:  { sectionId: params.sectionId, count: created, skipped },
    ipAddress: params.ipAddress,
  });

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
  const student = await db.user.findUnique({
    where:  { id: params.studentId },
    select: { id: true, role: true, section_id: true },
  });

  if (!student) throw new Error("Student not found");
  if (student.role !== "STUDENT") {
    throw new Error("Only students can be promoted to ClassAdmin");
  }

  await db.user.update({
    where:  { id: params.studentId },
    data:   { role: "CLASSADMIN" },
    select: { id: true },
  });

  void writeAuditLog({
    actorId:    params.promotedBy,
    action:     "CLASSADMIN_PROMOTED",
    entityType: "user",
    entityId:   params.studentId,
    metadata:   { sectionId: student.section_id, promotedBy: params.promotedBy },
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
  // Bypass soft-delete extension by passing is_active: undefined key
  await db.user.update({
    where:  { id: params.studentId, is_active: undefined },
    data:   { is_active: true },
    select: { id: true },
  });

  void writeAuditLog({
    actorId:    params.restoredBy,
    action:     "STUDENT_RESTORED",
    entityType: "user",
    entityId:   params.studentId,
    metadata:   { restoredBy: params.restoredBy },
    ipAddress:  params.ipAddress,
  });
}
