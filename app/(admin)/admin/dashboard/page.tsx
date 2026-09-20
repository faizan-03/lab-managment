import { Users, BookOpen, LayoutDashboard } from "lucide-react";
import { db } from "@/lib/db/prisma";
import { requireSession } from "@/lib/auth/session";
import { resolveScope, rosterWhere, offeringWhere, sectionWhere } from "@/lib/auth/scope";
import { SectionHeading } from "@/components/ui/page-header";
import { Hero } from "@/components/ui/hero";
import { StatCard } from "@/components/ui/stat-card";
import { TaskCompletionChartWrapper } from "@/components/admin/TaskCompletionChartWrapper";
import { AttendanceChartWrapper } from "@/components/admin/AttendanceChartWrapper";
import { GradeDistributionChartWrapper } from "@/components/admin/GradeDistributionChartWrapper";
import { SystemHealthDashboard } from "@/components/admin/SystemHealthDashboard";
import { DeadlineCalendarWrapper } from "@/components/admin/DeadlineCalendarWrapper";
import { PendingRequestsCard } from "@/components/admin/PendingRequestsCard";

/**
 * Server component — data is fetched at request time using lightweight
 * COUNT queries instead of downloading every record.  The h1 (LCP element)
 * is part of the initial server-rendered HTML so it paints instantly.
 *
 * The counts are scoped like everything else. This page queries the database
 * directly rather than going through an API route, so it does not inherit the
 * route layer's filtering and has to apply the scope itself — an attendant
 * seeing system-wide totals here would be a leak even though they are only
 * aggregates.
 */
export default async function AdminDashboardPage() {
  const session = await requireSession();
  const scope = await resolveScope(session);
  const isAdmin = scope.kind === "all";

  const [users, tasks, sections] = await Promise.all([
    db.user.count({ where: rosterWhere(scope) }),
    scope.kind === "all"
      ? db.task.count()
      : db.task.count({ where: { assignments: { some: offeringWhere(scope) } } }),
    db.section.count({ where: sectionWhere(scope) }),
  ]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-8">
      <Hero
        eyebrow={isAdmin ? "Administrator" : "Instructor"}
        title="Dashboard"
        description={
          isAdmin
            ? "Everything across every class — students, tasks, attendance and requests."
            : "Your classes at a glance — the students you teach, the tasks you have set, and anything waiting on you."
        }
      >
        {/* The figures sit INSIDE the hero band so the page opens with one
            composed region rather than a heading floating above four cards. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
          icon={<Users size={18} />}
          label={isAdmin ? "Total Users" : "My Students"}
          value={users.toLocaleString()}
          tone="accent"
        />
        <StatCard
          icon={<BookOpen size={18} />}
          label={isAdmin ? "Active Tasks" : "My Tasks"}
          value={tasks.toLocaleString()}
          tone="info"
        />
        <StatCard
          icon={<LayoutDashboard size={18} />}
          label={isAdmin ? "Sections" : "My Classes"}
          value={sections.toLocaleString()}
          tone="success"
        />
          <PendingRequestsCard />
        </div>
      </Hero>

      {/* System Health — ADMIN-only endpoint, so only rendered for admins. */}
      {isAdmin && (
        <section className="space-y-3">
          <SectionHeading>System health</SectionHeading>
          <SystemHealthDashboard />
        </section>
      )}

      <section className="space-y-3">
        <SectionHeading>Activity</SectionHeading>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <TaskCompletionChartWrapper />
          <AttendanceChartWrapper />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeading>Outcomes &amp; deadlines</SectionHeading>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <GradeDistributionChartWrapper />
          <DeadlineCalendarWrapper />
        </div>
      </section>
    </div>
  );
}
