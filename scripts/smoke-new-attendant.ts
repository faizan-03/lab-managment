/**
 * scripts/smoke-new-attendant.ts
 *
 * The first five minutes of a brand-new instructor's account: created, signs
 * in, and has no class assigned yet.
 *
 * This is the state everything else skips over. An empty scope is the correct
 * answer to "which classes are yours", but every screen has to survive it —
 * returning nothing, not erroring — and every endpoint their pages call has to
 * actually admit them. A page that 403s on a list it needs is indistinguishable
 * from a broken app.
 *
 * ZZNEW-prefixed fixtures, removed afterwards, global counts compared.
 */

import "dotenv/config";
import { db } from "../lib/db/prisma";
import {
  resolveScope, resolveWriteScope, isEmptyScope,
  offeringWhere, rosterWhere, sectionWhere,
  activeOfferingForStudent,
} from "../lib/auth/scope";
import { createAttendant, listOfferings } from "../lib/services/offeringService";
import { listCourses } from "../lib/services/courseService";
import { listConversations } from "../lib/services/chatService";
import { getAllTasks } from "../lib/db/tasks";
import { getAllSections } from "../lib/db/sections";
import { getAllUsers } from "../lib/db/users";

const P = "ZZNEW";
const IP = "127.0.0.1";

let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`  ${ok ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed++;
};

/** Runs a page's data call and reports whether it survived an empty scope. */
async function survives(name: string, fn: () => Promise<unknown>) {
  try {
    const out = await fn();
    const n = Array.isArray(out) ? out.length : typeof out === "number" ? out : null;
    check(name, true, n === null ? "ok" : `${n} row(s)`);
  } catch (e) {
    check(name, false, e instanceof Error ? e.message.split("\n").map(l => l.trim()).filter(Boolean)[0] : String(e));
  }
}

async function cleanup() {
  const users = await db.user.findMany({
    where: {
      is_active: undefined,
      OR: [
        { email: { contains: P, mode: "insensitive" } },
        { name: { startsWith: P } },
      ],
    },
    select: { id: true },
  });
  const ids = users.map((u) => u.id);
  if (ids.length > 0) {
    await db.auditLog.deleteMany({ where: { actor_id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
}

async function counts() {
  const [users, offerings] = await Promise.all([
    db.user.count({ where: { is_active: undefined } }),
    db.classOffering.count(),
  ]);
  return { users, offerings };
}

async function main() {
  console.log("\n── New instructor, no class assigned ──────────────\n");
  await cleanup();
  const before = await counts();

  const admin = await db.user.findFirst({ where: { role: "ADMIN" }, select: { id: true } });
  if (!admin) throw new Error("no admin");

  // ── Account creation ──────────────────────────────────────────────────────
  const created = await createAttendant({
    name: `${P} Fresh`,
    email: `${P}-22021519-040@uog.edu.pk`,
    createdBy: admin.id,
    ipAddress: IP,
    notify: false,
  });
  const actor = { userId: created.id, role: "LAB_ATTENDANT" as const, sectionId: null };

  check("password is the local part of the address",
    created.tempPassword === `${P}-22021519-040`.toLowerCase(), created.tempPassword);

  const row = await db.user.findUnique({
    where: { id: created.id },
    select: { must_change_password: true, is_active: true, role: true },
  });
  check("must change password at first sign-in", row?.must_change_password === true);
  check("account is active and an instructor",
    row?.is_active === true && row?.role === "LAB_ATTENDANT");

  // ── Scope ─────────────────────────────────────────────────────────────────
  console.log("\n── Scope with no classes ──");
  const scope = await resolveScope(actor);
  const writeScope = await resolveWriteScope(actor);
  check("read scope resolves and is empty", isEmptyScope(scope));
  check("write scope resolves and is empty", isEmptyScope(writeScope));
  check("the filter denies rather than opens",
    JSON.stringify(offeringWhere(scope)) === '{"offering_id":{"in":[]}}');

  // ── Every page's data call must return empty, not throw ───────────────────
  console.log("\n── Pages an instructor can open ──");
  await survives("Classes   → listOfferings", () => listOfferings(scope));
  await survives("Classes   → listCourses (was ADMIN-only)", () => listCourses());
  await survives("Tasks     → getAllTasks", () => getAllTasks(scope, actor.userId));
  await survives("Students  → getAllUsers", () => getAllUsers(scope));
  await survives("Sections  → getAllSections", () => getAllSections(scope));
  await survives("Messages  → listConversations", () => listConversations(scope));
  await survives("Dashboard → student count", () => db.user.count({ where: rosterWhere(scope) }));
  await survives("Dashboard → section count", () => db.section.count({ where: sectionWhere(scope) }));
  await survives("Dashboard → task count",
    () => db.task.count({ where: { assignments: { some: offeringWhere(scope) } } }));
  await survives("Requests  → pending student requests",
    () => db.studentRequest.count({ where: { status: "PENDING", ...offeringWhere(scope) } }));
  await survives("Requests  → pending corrections",
    () => db.attendanceUpdateRequest.count({
      where: { status: "PENDING", lab_session: offeringWhere(scope) },
    }));

  // ── And they must all be EMPTY, not someone else's data ───────────────────
  console.log("\n── Nothing leaks in while the scope is empty ──");
  const [offs, tasks, users, secs, convos] = await Promise.all([
    listOfferings(scope),
    getAllTasks(scope, actor.userId),
    getAllUsers(scope),
    getAllSections(scope),
    listConversations(scope),
  ]);
  check("no classes", offs.length === 0);
  check("no tasks", tasks.length === 0);
  check("no students", users.length === 0, `${users.length}`);
  check("no sections", secs.length === 0, `${secs.length}`);
  check("no conversations", convos.length === 0, `${convos.length}`);

  // Courses are global reference data and SHOULD be visible — that is what
  // lets them create their first class.
  const courses = await listCourses();
  check("courses ARE visible (needed to create a class)", courses.length > 0,
    `${courses.length} course(s)`);

  // An instructor is not a student; this must be null rather than throw.
  await survives("no student record of their own", async () =>
    (await activeOfferingForStudent(created.id)) === null ? 0 : 1);

  await cleanup();
  const after = await counts();
  console.log("\n── Cleanup ──");
  const clean = JSON.stringify(before) === JSON.stringify(after);
  check("fixtures removed, global counts unchanged", clean,
    clean ? JSON.stringify(after) : `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);

  console.log(`\n${failed === 0 ? "✅ A brand-new instructor's account works end to end." : `❌ ${failed} check(s) failed.`}\n`);
  if (failed) process.exitCode = 1;
}

main()
  .catch(async (e) => {
    console.error("\n❌ Threw:", e);
    await cleanup().catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
