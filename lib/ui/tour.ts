/**
 * lib/ui/tour.ts
 *
 * The guided tour scripts, one per role.
 *
 * A tour earns its place only if it teaches the *model* of the app — what is
 * scoped to whom, what has to happen before what. Narrating the obvious ("this
 * button says Dashboard") wastes the one moment a new user is actually paying
 * attention, so every step below answers something the screen alone does not.
 *
 * Steps are data, not components, so a script can be read end to end and
 * checked for sense without reading any layout code.
 */

import type { Role } from "@prisma/client";

export type TourStep = {
  /** Stable key. Used for React keys and to re-measure on step change. */
  id: string;
  title: string;
  body: string;
  /**
   * Navigate here before showing the step. The tour pushes the route and waits
   * for `target` to appear, so a step may point at content that does not exist
   * until its page has loaded.
   */
  route?: string;
  /**
   * CSS selector to spotlight. Omit for a centred card with no cut-out — right
   * for an opening or closing note that is about the portal as a whole.
   *
   * Prefer a selector the page cannot change out from under the tour: a nav
   * `href`, or one of the shared `data-tour` anchors on Hero/PageHeader.
   */
  target?: string;
  /** Preferred side for the card. The engine flips it when it will not fit. */
  placement?: "top" | "bottom" | "left" | "right";
};

/**
 * Bump to re-run the tour for everyone after a change that alters what the
 * portal *is*, not merely how it looks. Stored completion is keyed on this, so
 * a bump re-surfaces the tour exactly once per user.
 */
export const TOUR_VERSION = "v1";

const nav = (href: string) => `a[href="${href}"]`;

// ── Lab attendant ─────────────────────────────────────────────────────────────

/**
 * The instructor tour. Longest of the four because an attendant's portal looks
 * identical to the admin's while meaning something quite different: every
 * figure on it is theirs alone. That distinction is invisible on screen, which
 * is precisely why it is the first and last thing the tour says.
 */
const attendantTour: TourStep[] = [
  {
    id: "welcome",
    title: "This is your portal",
    body:
      "Everything in here is scoped to the classes you teach. You will not see another instructor's students, tasks or marks — and they will not see yours. Two minutes and you will know where everything lives.",
  },
  {
    id: "brand",
    title: "Amber means instructor",
    body:
      "Each portal carries its own colour, so a glance at the edge of the screen tells you which one you are in. Admin is indigo, class admin sky, student green.",
    target: '[data-tour="brand"]',
    placement: "right",
  },
  {
    id: "dashboard",
    title: "Dashboard",
    body:
      "Where you land. The term at a glance: how many students you have, how many tasks you have set, and anything waiting on you.",
    route: "/admin/dashboard",
    target: nav("/admin/dashboard"),
    placement: "right",
  },
  {
    id: "dashboard-figures",
    title: "These counts are yours only",
    body:
      "Not the department's. Each figure is filtered to your sections before it is counted, so the number you see is the number you are responsible for.",
    target: '[data-tour="hero"]',
    placement: "bottom",
  },
  {
    id: "classes",
    title: "Classes — start here",
    body:
      "A section you create belongs to you for the term, automatically. No one has to assign it to you, and no other instructor can open it.",
    route: "/admin/sections",
    target: nav("/admin/sections"),
    placement: "right",
  },
  {
    id: "classes-create",
    title: "Section first, students second",
    body:
      "Create the section here, then add students to it. Admin sets which courses you teach; the section is yours to run.",
    target: '[data-tour="page-header"]',
    placement: "bottom",
  },
  {
    id: "students",
    title: "Students",
    body:
      "Everyone across your sections. Add them, correct their details, and promote one per class to class admin — they will take attendance for you.",
    route: "/admin/students",
    target: nav("/admin/students"),
    placement: "right",
  },
  {
    id: "tasks",
    title: "Tasks",
    body:
      "Set a task and pick its course and total marks. The AI marking rubric is loaded from that course for that marks scheme — you never write the prompt yourself.",
    route: "/admin/tasks",
    target: nav("/admin/tasks"),
    placement: "right",
  },
  {
    id: "requests",
    title: "Requests",
    body:
      "When your class admin needs a correction — a wrong attendance mark, a student detail — it comes here, to you, not to the admin.",
    route: "/admin/requests",
    target: nav("/admin/requests"),
    placement: "right",
  },
  {
    id: "chat",
    title: "Messages",
    body:
      "Your students can write to you directly, one conversation each. Nothing here is shared with other instructors.",
    route: "/admin/chat",
    target: nav("/admin/chat"),
    placement: "right",
  },
  {
    id: "analytics",
    title: "Analytics",
    body:
      "How the cohort is actually tracking — completion, attendance and the spread of grades — so you can spot a struggling group before the end of term.",
    route: "/admin/analytics",
    target: nav("/admin/analytics"),
    placement: "right",
  },
  {
    id: "class-report",
    title: "Class Report",
    body:
      "The final picture per student: tasks, attendance and quiz combined into one grade, ready to hand in.",
    route: "/admin/class-report",
    target: nav("/admin/class-report"),
    placement: "right",
  },
  {
    id: "finish",
    title: "One more thing",
    body:
      "When a class is promoted to the next semester, its grades reset and the incoming instructor starts clean — your term stays readable to you, and only to you. Replay this tour any time from the bottom of the sidebar.",
  },
];

// ── Admin ─────────────────────────────────────────────────────────────────────

const adminTour: TourStep[] = [
  {
    id: "welcome",
    title: "Admin portal",
    body:
      "You see everything: every class, every instructor, every student. Instructors see only their own. Two minutes on where the controls that are yours alone live.",
  },
  {
    id: "dashboard",
    title: "Dashboard",
    body: "Totals across the whole department, not one class.",
    route: "/admin/dashboard",
    target: nav("/admin/dashboard"),
    placement: "right",
  },
  {
    id: "courses",
    title: "Courses own the AI rubrics",
    body:
      "A course carries one marking rubric per marks scheme. When an instructor sets a 10-mark task on that course, this is the prompt that marks it — which is why only you can edit it.",
    route: "/admin/courses",
    target: nav("/admin/courses"),
    placement: "right",
  },
  {
    id: "instructors",
    title: "Instructors",
    body:
      "Create a lab attendant and assign the courses they may teach. Their password starts as the part of their email before the @, and they are emailed to change it.",
    route: "/admin/attendants",
    target: nav("/admin/attendants"),
    placement: "right",
  },
  {
    id: "classes",
    title: "Classes",
    body:
      "Every section in the department. Starting a term on an existing section is yours to do, not an instructor's — it hands over a roster.",
    route: "/admin/sections",
    target: nav("/admin/sections"),
    placement: "right",
  },
  {
    id: "analytics",
    title: "Analytics",
    body: "The same charts an instructor sees, across every class rather than one.",
    route: "/admin/analytics",
    target: nav("/admin/analytics"),
    placement: "right",
  },
  {
    id: "audit",
    title: "Audit Logs",
    body:
      "Who changed what, and when. Promotions, grade edits and account changes are all recorded here.",
    route: "/admin/audit-logs",
    target: nav("/admin/audit-logs"),
    placement: "right",
  },
  {
    id: "settings",
    title: "Settings",
    body:
      "Grade weighting lives here and applies everywhere. Set a component to zero and it is removed from the calculation rather than scored as a zero.",
    route: "/admin/settings",
    target: nav("/admin/settings"),
    placement: "right",
  },
  {
    id: "finish",
    title: "That is the shape of it",
    body:
      "Courses and rubrics are yours; running a class is the instructor's. Replay this tour any time from the bottom of the sidebar.",
  },
];

// ── Student ───────────────────────────────────────────────────────────────────

const studentTour: TourStep[] = [
  {
    id: "welcome",
    title: "Welcome to LabTrack",
    body:
      "This is where your lab work, attendance and grade live for the term. A quick look around — under a minute.",
  },
  {
    id: "dashboard",
    title: "Dashboard",
    body: "Your grade so far and what is due next, in one place.",
    route: "/student/dashboard",
    target: nav("/student/dashboard"),
    placement: "right",
  },
  {
    id: "tasks",
    title: "Tasks",
    body:
      "Open a task to read it and submit your work before the deadline. A task turns amber as its deadline approaches and red once it has passed.",
    route: "/student/tasks",
    target: nav("/student/tasks"),
    placement: "right",
  },
  {
    id: "attendance",
    title: "Attendance",
    body:
      "Every session, as your class admin recorded it. If something is wrong, say so here — the correction goes to your instructor.",
    route: "/student/attendance",
    target: nav("/student/attendance"),
    placement: "right",
  },
  {
    id: "task-report",
    title: "Task Report",
    body:
      "How each task was marked and what your instructor wrote about it. This is where feedback lands.",
    route: "/student/task-report",
    target: nav("/student/task-report"),
    placement: "right",
  },
  {
    id: "chat",
    title: "Messages",
    body: "Ask your instructor something directly. Only the two of you can read it.",
    route: "/student/chat",
    target: nav("/student/chat"),
    placement: "right",
  },
  {
    id: "history",
    title: "My Record",
    body:
      "Past semesters stay here. When you move up a semester your grade starts fresh, but everything you have already done remains readable.",
    route: "/student/history",
    target: nav("/student/history"),
    placement: "right",
  },
  {
    id: "profile",
    title: "Profile",
    body:
      "Your photo, your details, and your password. Keep your email current — it is where verification codes go.",
    route: "/student/profile",
    target: nav("/student/profile"),
    placement: "right",
  },
  {
    id: "finish",
    title: "You are set",
    body: "Replay this tour any time from the bottom of the sidebar.",
  },
];

// ── Class admin ───────────────────────────────────────────────────────────────

const classadminTour: TourStep[] = [
  {
    id: "welcome",
    title: "You are a class admin now",
    body:
      "You keep your own student account and everything in it. What is new is a second set of screens for running the class — that is what the sidebar splits into.",
  },
  {
    id: "dashboard",
    title: "Class Admin — Dashboard",
    body: "How your class is doing as a whole, not just you.",
    route: "/classadmin/dashboard",
    target: nav("/classadmin/dashboard"),
    placement: "right",
  },
  {
    id: "sessions",
    title: "Sessions",
    body:
      "Open a session and mark the register. This is the job: attendance is yours to record, and it feeds everyone's grade.",
    route: "/classadmin/attendance/sessions",
    target: nav("/classadmin/attendance/sessions"),
    placement: "right",
  },
  {
    id: "requests",
    title: "Session Record",
    body:
      "Got a mark wrong? Raise a correction here and it goes to your instructor to approve — you cannot silently change a record, by design.",
    route: "/classadmin/attendance/requests",
    target: nav("/classadmin/attendance/requests"),
    placement: "right",
  },
  {
    id: "student-data",
    title: "Update Student Data",
    body: "Ask for a classmate's details to be corrected. Same route: your instructor approves it.",
    route: "/classadmin/students/requests",
    target: nav("/classadmin/students/requests"),
    placement: "right",
  },
  {
    id: "student-view",
    title: "Your own student screens",
    body:
      "Everything below this label is your student account — your tasks, your attendance, your grade. Unchanged by the promotion.",
    route: "/classadmin/student-view/dashboard",
    target: nav("/classadmin/student-view/dashboard"),
    placement: "right",
  },
  {
    id: "finish",
    title: "That is both halves",
    body: "Replay this tour any time from the bottom of the sidebar.",
  },
];

/** The script for a role, or an empty list where a role has no tour. */
export function tourFor(role: Role | string): TourStep[] {
  switch (role) {
    case "LAB_ATTENDANT":
      return attendantTour;
    case "ADMIN":
      return adminTour;
    case "STUDENT":
      return studentTour;
    case "CLASSADMIN":
      return classadminTour;
    default:
      return [];
  }
}

/**
 * Per-user, per-version. Keyed on the user rather than the role so two people
 * sharing a browser do not inherit each other's "already seen it".
 */
export function tourStorageKey(userId: string): string {
  return `labtrack:tour:${userId}:${TOUR_VERSION}`;
}
