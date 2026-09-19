import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  CheckCircle,
  BookOpen,
  Clock,
  LayoutDashboard,
  ClipboardList,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db/prisma";
import { requireSession } from "@/lib/auth/session";
import { resolveScope, rosterWhere, offeringWhere, sectionWhere } from "@/lib/auth/scope";

/**
 * Server component — lightweight COUNT queries instead of fetching all records.
 *
 * Scoped like the rest: this page reaches the database directly rather than
 * through an API route, so it does not inherit the route layer's filtering and
 * must apply the scope itself.
 */
export default async function AnalyticsPage() {
  const session = await requireSession();
  const scope = await resolveScope(session);
  const roster = rosterWhere(scope);

  const [
    totalStudents,
    verifiedStudents,
    totalTasks,
    totalSections,
    pendingStudentReqs,
    pendingCorrectionReqs,
  ] = await Promise.all([
    db.user.count({ where: { role: "STUDENT", ...roster } }),
    db.user.count({ where: { role: "STUDENT", is_verified: true, ...roster } }),
    scope.kind === "all"
      ? db.task.count()
      : db.task.count({ where: { assignments: { some: offeringWhere(scope) } } }),
    db.section.count({ where: sectionWhere(scope) }),
    db.studentRequest.count({ where: { status: "PENDING", ...offeringWhere(scope) } }),
    db.attendanceUpdateRequest.count({
      where: { status: "PENDING", lab_session: offeringWhere(scope) },
    }),
  ]);

  const pendingRequests = pendingStudentReqs + pendingCorrectionReqs;
  const verifiedPercent =
    totalStudents > 0
      ? Math.round((verifiedStudents / totalStudents) * 100)
      : 0;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">
            Analytics
          </h1>
          <p className="text-sm text-[--color-muted-foreground] mt-1">
            System-wide performance and engagement metrics
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-[--color-primary] bg-[--color-primary]/10 px-3 py-1.5 rounded-full">
          <TrendingUp size={14} />
          Live Metrics
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Users className="text-blue-500" size={20} />}
          label="Total Students"
          value={totalStudents}
          description={`${verifiedStudents} verified`}
        />
        <StatCard
          icon={<CheckCircle className="text-green-500" size={20} />}
          label="Verified Enrollment"
          value={verifiedStudents}
          description={`${verifiedPercent}% of total`}
        />
        <StatCard
          icon={<BookOpen className="text-purple-500" size={20} />}
          label="Lab Tasks"
          value={totalTasks}
          description="Across all sections"
        />
        <StatCard
          icon={<Clock className="text-amber-500" size={20} />}
          label="Pending Actions"
          value={pendingRequests}
          description="Requests needing review"
          highlight={pendingRequests > 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <LayoutDashboard size={18} className="text-[--color-primary]" />
              Infrastructure
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center py-2 border-b border-[--color-border] last:border-0">
              <span className="text-sm text-[--color-muted-foreground]">
                Total Sections
              </span>
              <span className="font-semibold">{totalSections}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-[--color-border] last:border-0">
              <span className="text-sm text-[--color-muted-foreground]">
                Database Health
              </span>
              <Badge
                variant="success"
                className="bg-green-500/10 text-green-500 border-green-500/20"
              >
                Operational
              </Badge>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-[--color-border] last:border-0">
              <span className="text-sm text-[--color-muted-foreground]">
                Storage System
              </span>
              <Badge
                variant="success"
                className="bg-green-500/10 text-green-500 border-green-500/20"
              >
                Labs Bucket Active
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardList size={18} className="text-[--color-primary]" />
              Quick Summary
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-[--color-muted-foreground] leading-relaxed">
              The system currently manages{" "}
              <strong>{totalSections} lab sections</strong> with a total of
              <strong> {totalStudents} registered students</strong>.
              {pendingRequests > 0 ? (
                <span className="text-amber-500 font-medium block mt-2">
                  Attention: There are {pendingRequests} requests awaiting
                  admin approval.
                </span>
              ) : (
                <span className="text-green-500 font-medium block mt-2">
                  All requests have been processed.
                </span>
              )}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  description,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  description: string;
  highlight?: boolean;
}) {
  return (
    <Card
      className={
        highlight
          ? "ring-1 ring-amber-500/50 bg-amber-500/5 transition-all"
          : "transition-all"
      }
    >
      <CardContent className="pt-6">
        <div className="flex items-center gap-4">
          <div className="rounded-xl p-3 bg-[--color-muted]/30">{icon}</div>
          <div>
            <p className="text-2xl font-bold tracking-tight">{value}</p>
            <p className="text-xs font-medium text-[--color-muted-foreground] uppercase tracking-wider">
              {label}
            </p>
          </div>
        </div>
        <p className="mt-4 text-xs text-[--color-muted-foreground] font-medium border-t border-[--color-border] pt-3">
          {description}
        </p>
      </CardContent>
    </Card>
  );
}
