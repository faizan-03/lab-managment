/**
 * scripts/backfill-offerings.ts
 *
 * One-off backfill between Push 1 (additive columns) and Push 2 (tightening).
 *
 * Gives every pre-existing row an owning ClassOffering so that Push 2 can make
 * offering_id NOT NULL without losing anything. Creates the legacy OOP course,
 * one active offering per section owned by the admin, and the frozen roster.
 *
 * Idempotent — safe to re-run. Every write is an upsert, a skipDuplicates
 * createMany, or an UPDATE guarded by `IS NULL`, so a second run is a no-op.
 *
 * Usage:
 *   npx tsx scripts/backfill-offerings.ts --term="Spring 2026"
 *   npx tsx scripts/backfill-offerings.ts --dry-run
 */

import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

// ── Args ──────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const DRY_RUN = argv.includes("--dry-run");
const TERM =
  argv.find((a) => a.startsWith("--term="))?.slice("--term=".length) ?? "Spring 2026";

const LEGACY_COURSE_CODE = "CS-103";
const LEGACY_COURSE_NAME = "Object Oriented Programming";

/**
 * The marks-specific half of the prompt currently hard-coded in lib/ai/gemini.ts.
 *
 * Only the parts that vary by course and by marks scheme move into the database:
 * the rubric, the status thresholds and the scoring edge cases. The evaluator
 * persona, the prompt-injection fence and the strict JSON response contract stay
 * in code — a bad row in this table should produce a bad grade, never a broken
 * parser or an open injection path.
 */
const LEGACY_PROMPT_5 = `━━━━━━━━ SCORING RUBRIC (USE EXACTLY) ━━━━━━━━
0.0 = Not attempted or blank/corrupt PDF
0.5 = Submission present but completely off-topic or irrelevant
1.0 = Attempted but mostly incorrect or major misunderstanding
1.5 = Significant gaps — some effort visible but far from acceptable
2.0 = Below expectations — multiple key requirements missing
2.5 = Partially meets requirements — roughly half done correctly
3.0 = Meets minimum requirements — acceptable but room for improvement
3.5 = Above minimum — most requirements met with minor gaps
4.0 = Good — all core requirements met, minor issues only
4.5 = Very good — thorough and well-presented with negligible issues
5.0 = Excellent — fully correct, complete, and well-structured

━━━━━━━━ STATUS RULES ━━━━━━━━
Core requirements are the mandatory functional requirements explicitly stated in the task description.

If any explicitly required feature is completely missing, status must be INCOMPLETE regardless of score.

COMPLETE   = score ≥ 3.0 AND all core requirements addressed
INCOMPLETE = score < 3.0 OR any core requirement missing entirely

━━━━━━━━ EDGE CASES ━━━━━━━━
- Blank or unreadable PDF → score 0.0, status INCOMPLETE
- Clearly for a different task → score 0.5, status INCOMPLETE
- Only theory OR only code when both are required → maximum score 2.5`;

/** Same rubric rescaled to a 10-mark denominator, so attendants have both schemes. */
const LEGACY_PROMPT_10 = `━━━━━━━━ SCORING RUBRIC (USE EXACTLY) ━━━━━━━━
0.0 = Not attempted or blank/corrupt PDF
1.0 = Submission present but completely off-topic or irrelevant
2.0 = Attempted but mostly incorrect or major misunderstanding
3.0 = Significant gaps — some effort visible but far from acceptable
4.0 = Below expectations — multiple key requirements missing
5.0 = Partially meets requirements — roughly half done correctly
6.0 = Meets minimum requirements — acceptable but room for improvement
7.0 = Above minimum — most requirements met with minor gaps
8.0 = Good — all core requirements met, minor issues only
9.0 = Very good — thorough and well-presented with negligible issues
10.0 = Excellent — fully correct, complete, and well-structured

━━━━━━━━ STATUS RULES ━━━━━━━━
Core requirements are the mandatory functional requirements explicitly stated in the task description.

If any explicitly required feature is completely missing, status must be INCOMPLETE regardless of score.

COMPLETE   = score ≥ 6.0 AND all core requirements addressed
INCOMPLETE = score < 6.0 OR any core requirement missing entirely

━━━━━━━━ EDGE CASES ━━━━━━━━
- Blank or unreadable PDF → score 0.0, status INCOMPLETE
- Clearly for a different task → score 1.0, status INCOMPLETE
- Only theory OR only code when both are required → maximum score 5.0`;

// ── Helpers ───────────────────────────────────────────────────────────────────

const log = (step: string, detail: string) => console.log(`  ${step.padEnd(28)} ${detail}`);

/** Counts rows still missing an owning offering — the Push 2 readiness gate. */
async function pendingCounts() {
  const [assignments, sessions, evals, requests, convos, tasks] = await Promise.all([
    db.taskAssignment.count({ where: { offering_id: null } }),
    db.labSession.count({ where: { offering_id: null } }),
    db.studentTaskEvaluation.count({ where: { offering_id: null } }),
    db.studentRequest.count({ where: { offering_id: null } }),
    db.conversation.count({ where: { offering_id: null } }),
    db.task.count({ where: { course_id: null } }),
  ]);
  return { assignments, sessions, evals, requests, convos, tasks };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  console.log(`\n── Backfill${DRY_RUN ? " (DRY RUN — no writes)" : ""} ─────────────────────────────`);
  console.log(`   term label: "${TERM}"\n`);

  console.log("BEFORE — rows missing an offering:");
  console.table(await pendingCounts());

  // ── 1. Owning admin ────────────────────────────────────────────────────────
  // Oldest ADMIN becomes the instructor of record for every legacy offering.
  // Admin is allowed to hold offerings; this is what keeps the historic data
  // reachable until it is reassigned to a real attendant.
  const admin = await db.user.findFirst({
    where: { role: "ADMIN" },
    orderBy: { created_at: "asc" },
    select: { id: true, name: true, email: true },
  });
  if (!admin) throw new Error("No ADMIN user found — cannot assign legacy offerings.");
  log("instructor of record", `${admin.name} <${admin.email}>`);

  if (DRY_RUN) {
    const sections = await db.section.findMany({ select: { name: true, _count: { select: { students: true } } } });
    console.log("\nWould create:");
    log("course", `${LEGACY_COURSE_CODE} — ${LEGACY_COURSE_NAME}`);
    log("prompts", "2 (5-mark, 10-mark)");
    log("offerings", `${sections.length} (one per section, wrapup_enabled=true)`);
    log("members", `${sections.reduce((n, s) => n + s._count.students, 0)} roster rows`);
    console.log("\nNo writes performed.\n");
    return;
  }

  // ── 2. Legacy course + its two rubrics ─────────────────────────────────────
  const course = await db.course.upsert({
    where: { code: LEGACY_COURSE_CODE },
    update: {},
    create: {
      code: LEGACY_COURSE_CODE,
      name: LEGACY_COURSE_NAME,
      description: "Legacy course created during the multi-instructor backfill.",
      created_by: admin.id,
    },
    select: { id: true },
  });
  log("course", `${LEGACY_COURSE_CODE} (${course.id})`);

  for (const [marks, prompt] of [[5, LEGACY_PROMPT_5], [10, LEGACY_PROMPT_10]] as const) {
    await db.coursePrompt.upsert({
      where: { course_id_total_marks: { course_id: course.id, total_marks: marks } },
      update: {},
      create: { course_id: course.id, total_marks: marks, system_prompt: prompt },
    });
  }
  log("prompts", "5-mark + 10-mark rubrics ready");

  // ── 3. One active offering per section ─────────────────────────────────────
  // Carries the current global GradeSettings forward so no student's grade moves
  // as a side effect of this migration.
  const settings = await db.gradeSettings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });

  const sections = await db.section.findMany({ select: { id: true, name: true, batch: true } });
  for (const section of sections) {
    const existing = await db.classOffering.findFirst({
      where: { section_id: section.id, is_active: true },
      select: { id: true },
    });
    if (existing) continue;

    await db.classOffering.create({
      data: {
        section_id: section.id,
        course_id: course.id,
        instructor_id: admin.id,
        created_by: admin.id,
        term: TERM,
        section_label_snapshot: section.name,
        is_active: true,
        active_key: section.id, // paired with is_active — see schema
        attendance_max_pts: settings.attendance_max_pts,
        grades_visible: settings.is_visible,
        show_percentage: settings.show_percentage,
        show_letter_grade: settings.show_letter_grade,
        wrapup_enabled: true, // the original cohort keeps the farewell module
      },
    });
  }
  log("offerings", `${sections.length} active (wrapup_enabled=true)`);

  // ── 4. Frozen roster ───────────────────────────────────────────────────────
  // Soft-deleted students are recorded as members who have left, so the
  // previous instructor keeps a truthful record of who was in his class.
  const offerings = await db.classOffering.findMany({
    where: { is_active: true },
    select: { id: true, section_id: true },
  });
  const offeringBySection = new Map(offerings.map((o) => [o.section_id, o.id]));

  const members = await db.user.findMany({
    where: {
      section_id: { in: [...offeringBySection.keys()] },
      role: { in: ["STUDENT", "CLASSADMIN"] },
      is_active: undefined, // bypass the soft-delete extension — we want everyone
    },
    select: { id: true, section_id: true, is_active: true, updated_at: true },
  });

  const { count: memberRows } = await db.offeringMember.createMany({
    data: members.map((m) => ({
      offering_id: offeringBySection.get(m.section_id!)!,
      student_id: m.id,
      left_at: m.is_active ? null : m.updated_at,
    })),
    skipDuplicates: true,
  });
  log("members", `${memberRows} roster rows inserted (${members.length} total in scope)`);

  // ── 5. Re-point existing rows ──────────────────────────────────────────────
  // Set-based UPDATE...FROM: one statement per table instead of one round trip
  // per row. `IS NULL` guards make each statement idempotent.
  const [a, s, e, r] = await Promise.all([
    db.$executeRaw`UPDATE task_assignments t SET offering_id = o.id
                   FROM class_offerings o
                   WHERE o.section_id = t.section_id AND o.is_active = true AND t.offering_id IS NULL`,
    db.$executeRaw`UPDATE lab_sessions l SET offering_id = o.id
                   FROM class_offerings o
                   WHERE o.section_id = l.section_id AND o.is_active = true AND l.offering_id IS NULL`,
    db.$executeRaw`UPDATE student_task_evaluations v SET offering_id = o.id
                   FROM class_offerings o
                   WHERE o.section_id = v.section_id AND o.is_active = true AND v.offering_id IS NULL`,
    db.$executeRaw`UPDATE student_requests q SET offering_id = o.id
                   FROM class_offerings o
                   WHERE o.section_id = q.section_id AND o.is_active = true AND q.offering_id IS NULL`,
  ]);
  log("task_assignments", `${a} rows`);
  log("lab_sessions", `${s} rows`);
  log("evaluations", `${e} rows`);
  log("student_requests", `${r} rows`);

  // Conversations reach their offering through the owning student's section.
  const c = await db.$executeRaw`
    UPDATE conversations cv SET offering_id = o.id
    FROM users u
    JOIN class_offerings o ON o.section_id = u.section_id AND o.is_active = true
    WHERE u.id = cv.student_id AND cv.offering_id IS NULL`;
  log("conversations", `${c} rows`);

  const t = await db.task.updateMany({ where: { course_id: null }, data: { course_id: course.id } });
  log("tasks → course", `${t.count} rows (total_marks already defaulted to 5)`);

  // ── 6. Verify ──────────────────────────────────────────────────────────────
  console.log("\nAFTER — rows still missing an offering:");
  const after = await pendingCounts();
  console.table(after);

  const stragglers = Object.entries(after).filter(([, n]) => n > 0);
  if (stragglers.length === 0) {
    console.log("\n✅ Backfill complete — every row has an owning offering. Ready for Push 2.\n");
  } else {
    console.log("\n⚠️  NOT ready for Push 2. Unowned rows remain:");
    for (const [table, n] of stragglers) console.log(`     ${table}: ${n}`);
    console.log("\n   These are rows whose section has no active offering (e.g. a");
    console.log("   conversation owned by a student with section_id = NULL).");
    console.log("   Resolve them before tightening, or Push 2 will fail.\n");
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error("\n❌ Backfill failed:", err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
