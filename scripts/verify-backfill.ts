/**
 * scripts/verify-backfill.ts — read-only integrity gate before Push 2.
 * Every check must pass; a failure means tightening would corrupt or fail.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
}

async function scalar(sql: Promise<unknown>): Promise<number> {
  const rows = (await sql) as Array<{ n: number | bigint }>;
  return Number(rows[0]?.n ?? 0);
}

async function main() {
  console.log("\n── Integrity checks ───────────────────────────────\n");

  // 1. Every re-pointed row's offering must belong to the SAME section it came from.
  const mismatchEval = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM student_task_evaluations v JOIN class_offerings o ON o.id = v.offering_id WHERE o.section_id <> v.section_id`);
  check("evaluations → offering section matches", mismatchEval === 0, `${mismatchEval} mismatched`);

  const mismatchAssign = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM task_assignments t JOIN class_offerings o ON o.id = t.offering_id WHERE o.section_id <> t.section_id`);
  check("task_assignments → section matches", mismatchAssign === 0, `${mismatchAssign} mismatched`);

  const mismatchSess = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM lab_sessions l JOIN class_offerings o ON o.id = l.offering_id WHERE o.section_id <> l.section_id`);
  check("lab_sessions → section matches", mismatchSess === 0, `${mismatchSess} mismatched`);

  const mismatchReq = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM student_requests q JOIN class_offerings o ON o.id = q.offering_id WHERE o.section_id <> q.section_id`);
  check("student_requests → section matches", mismatchReq === 0, `${mismatchReq} mismatched`);

  const mismatchConv = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM conversations c JOIN class_offerings o ON o.id = c.offering_id JOIN users u ON u.id = c.student_id WHERE o.section_id IS DISTINCT FROM u.section_id`);
  check("conversations → owner's section matches", mismatchConv === 0, `${mismatchConv} mismatched`);

  // 2. One active offering per section — the active_key invariant.
  const dupActive = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM (SELECT section_id FROM class_offerings WHERE is_active = true GROUP BY section_id HAVING COUNT(*) > 1) x`);
  check("one active offering per section", dupActive === 0, `${dupActive} sections with >1`);

  const keyDrift = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM class_offerings WHERE (is_active = true AND active_key IS DISTINCT FROM section_id) OR (is_active = false AND active_key IS NOT NULL)`);
  check("active_key ⟺ is_active invariant", keyDrift === 0, `${keyDrift} drifted`);

  // 3. Roster completeness: every section member has a membership row.
  const missingMember = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM users u JOIN class_offerings o ON o.section_id = u.section_id AND o.is_active = true WHERE u.role IN ('STUDENT','CLASSADMIN') AND NOT EXISTS (SELECT 1 FROM offering_members m WHERE m.offering_id = o.id AND m.student_id = u.id)`);
  check("every section member has a roster row", missingMember === 0, `${missingMember} missing`);

  const softDeleted = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM offering_members m JOIN users u ON u.id = m.student_id WHERE u.is_active = false AND m.left_at IS NULL`);
  check("soft-deleted members marked as left", softDeleted === 0, `${softDeleted} unmarked`);

  // 4. Tasks are gradeable: course set, and a rubric exists for their marks.
  const noRubric = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM tasks t WHERE t.course_id IS NULL OR NOT EXISTS (SELECT 1 FROM course_prompts p WHERE p.course_id = t.course_id AND p.total_marks = t.total_marks AND p.is_active = true)`);
  check("every task has a matching active rubric", noRubric === 0, `${noRubric} without`);

  // 5. No score exceeds its task's denominator (would break the new grade math).
  const overscore = await scalar(db.$queryRaw`SELECT COUNT(*)::int AS n FROM student_task_evaluations v JOIN tasks t ON t.id = v.task_id WHERE v.score IS NOT NULL AND v.score > t.total_marks`);
  check("no score exceeds task total_marks", overscore === 0, `${overscore} over`);

  console.log(`\n${failed === 0 ? "✅ All checks passed — safe to tighten." : `❌ ${failed} check(s) failed — DO NOT run Push 2.`}\n`);
  if (failed) process.exitCode = 1;
}
main().finally(() => db.$disconnect());
