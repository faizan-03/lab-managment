/** Read-only integration smoke test for lib/auth/scope.ts against live data. */
import "dotenv/config";
import { db } from "../lib/db/prisma";
import {
  resolveScope, resolveWriteScope, offeringWhere, isEmptyScope,
  activeOfferingForSection, activeOfferingForStudent, canReachOffering,
} from "../lib/auth/scope";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
};

async function main() {
  console.log("\n── Scope integration (read-only) ──────────────────\n");

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");

  // ADMIN → unfiltered
  const adminScope = await resolveScope({ userId: admin.id, role: "ADMIN" });
  check("ADMIN resolves to unfiltered scope", adminScope.kind === "all");
  check("ADMIN filter is empty (no constraint)", JSON.stringify(offeringWhere(adminScope)) === "{}");

  // An attendant who owns nothing must deny everything, end to end.
  const ghost = await resolveScope({ userId: "does-not-exist", role: "LAB_ATTENDANT" });
  check("unknown attendant resolves to empty scope", isEmptyScope(ghost));
  const ghostWhere = offeringWhere(ghost) as { offering_id?: { in: readonly string[] } };
  check("empty scope still emits a filter (denies all)", ghostWhere.offering_id?.in.length === 0);

  const anyOffering = await db.classOffering.findFirst({ select: { id: true, section_id: true } });
  check("empty scope reaches no offering", !canReachOffering(ghost, anyOffering!.id));

  // The admin currently holds every legacy offering, so his write scope is all.
  const writeScope = await resolveWriteScope({ userId: admin.id, role: "ADMIN" });
  check("ADMIN write scope is unfiltered", writeScope.kind === "all");

  // The active_key probe must resolve a taught section to ITS offering, and an
  // untaught one to null. Asserting every section has an offering was wrong:
  // "not assigned" is a state the product supports, so the original check
  // started failing the moment a class was created without an instructor.
  const sections = await db.section.findMany({
    select: { id: true, name: true, offerings: { where: { is_active: true }, select: { id: true } } },
  });
  let taughtOk = 0, untaughtOk = 0, wrong = 0;
  for (const s of sections) {
    const off = await activeOfferingForSection(s.id);
    const expected = s.offerings[0]?.id ?? null;
    if ((off?.id ?? null) !== expected || (off && off.section_id !== s.id)) wrong++;
    else if (expected) taughtOk++;
    else untaughtOk++;
  }
  check("active_key probe resolves taught and untaught sections", wrong === 0,
    `${taughtOk} taught, ${untaughtOk} unassigned, ${wrong} wrong`);

  // A real student resolves to their section's offering
  const student = await db.user.findFirst({
    where: { role: "STUDENT", section_id: { not: null } },
    select: { id: true, section_id: true },
  });
  const studentOffering = await activeOfferingForStudent(student!.id);
  check("student resolves to their active offering", studentOffering?.section_id === student!.section_id);
  check("offering carries grading config", typeof studentOffering?.attendance_max_pts === "number",
    `max_pts=${studentOffering?.attendance_max_pts} weights=${studentOffering?.attendance_weight}/${studentOffering?.task_weight}/${studentOffering?.quiz_weight}`);
  check("legacy offering keeps the wrap-up module", studentOffering?.wrapup_enabled === true);

  // A student with no section has no offering (must not throw, must not leak)
  const orphan = await db.user.findFirst({ where: { role: "STUDENT", section_id: null }, select: { id: true } });
  if (orphan) check("sectionless student resolves to null", (await activeOfferingForStudent(orphan.id)) === null);

  console.log(`\n${failed === 0 ? "✅ Scope layer verified against live data." : `❌ ${failed} failed.`}\n`);
  if (failed) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
