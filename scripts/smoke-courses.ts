/** Read-only end-to-end check of the course → rubric → task path. */
import "dotenv/config";
import { db } from "../lib/db/prisma";
import { listCourses, getRubric, availableMarks, MissingRubricError } from "../lib/services/courseService";
import { buildPrompt, makeResponseSchema } from "../lib/ai/gemini";

let failed = 0;
const check = (n: string, ok: boolean, d = "") => { console.log(`  ${ok ? "✓" : "✗"} ${n}${d ? ` — ${d}` : ""}`); if (!ok) failed++; };

async function main() {
  console.log("\n── Course / rubric integration ────────────────────\n");

  const courses = await listCourses();
  check("legacy course is listed", courses.length >= 1, courses.map((c) => c.code).join(", "));

  const oop = courses.find((c) => c.code === "CS-103");
  check("CS-103 exists", !!oop);
  check("offers both marks schemes", JSON.stringify(oop?.marksOptions) === "[5,10]", `marksOptions=${JSON.stringify(oop?.marksOptions)}`);
  check("counts its offerings and tasks", (oop?.offeringCount ?? 0) === 4 && (oop?.taskCount ?? 0) === 11,
    `${oop?.offeringCount} offerings, ${oop?.taskCount} tasks`);

  const marks = await availableMarks(oop!.id);
  check("availableMarks matches the summary", JSON.stringify(marks) === JSON.stringify(oop!.marksOptions));

  // The rubric an attendant's task would actually be graded with.
  const rubric5 = await getRubric(oop!.id, 5);
  check("5-mark rubric loads", rubric5.includes("SCORING RUBRIC") && rubric5.includes("5.0 = Excellent"));
  const rubric10 = await getRubric(oop!.id, 10);
  check("10-mark rubric loads and is scaled", rubric10.includes("10.0 = Excellent") && rubric10.includes("score ≥ 6.0"));

  // A scale with no rubric must fail loudly, not fall back.
  let threw = false;
  try { await getRubric(oop!.id, 7); } catch (e) { threw = e instanceof MissingRubricError; }
  check("missing rubric throws instead of defaulting", threw);

  // Full prompt assembly with the real DB rubric.
  const task = await db.task.findFirst({ select: { title: true, description: true, guidelines: true, total_marks: true, course_id: true } });
  const prompt = buildPrompt(task!.title, task!.description, task!.guidelines, rubric5, task!.total_marks);
  check("assembled prompt embeds the DB rubric", prompt.includes(rubric5));
  check("assembled prompt states the task scale", prompt.includes(`marked out of ${task!.total_marks}`));
  check("assembled prompt keeps the JSON contract", prompt.includes("RESPONSE FORMAT (STRICT)"));

  // Output contract bound to the real task.
  const schema = makeResponseSchema(task!.total_marks);
  const ok = schema.safeParse({ status: "COMPLETE", score: task!.total_marks, feedback: "x", report: "y" });
  const bad = schema.safeParse({ status: "COMPLETE", score: task!.total_marks + 1, feedback: "x", report: "y" });
  check("schema accepts a full-marks score", ok.success);
  check("schema rejects an over-scale score", !bad.success);

  // Every existing task must still be gradeable.
  const tasks = await db.task.findMany({ select: { id: true, course_id: true, total_marks: true } });
  let gradeable = 0;
  for (const t of tasks) { try { await getRubric(t.course_id!, t.total_marks); gradeable++; } catch { /* counted below */ } }
  check("every existing task resolves a rubric", gradeable === tasks.length, `${gradeable}/${tasks.length}`);

  console.log(`\n${failed === 0 ? "✅ Course/rubric path verified." : `❌ ${failed} failed.`}\n`);
  if (failed) process.exitCode = 1;
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
