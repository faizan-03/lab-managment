import { Users, BookOpen, ClipboardList, LayoutDashboard, TrendingUp, TrendingDown, Activity } from "lucide-react";
import { db } from "@/lib/db/prisma";
import { TaskCompletionChartWrapper } from "@/components/admin/TaskCompletionChartWrapper";
import { AttendanceChartWrapper } from "@/components/admin/AttendanceChartWrapper";
import { GradeDistributionChartWrapper } from "@/components/admin/GradeDistributionChartWrapper";
import { SystemHealthDashboard } from "@/components/admin/SystemHealthDashboard";
import { DeadlineCalendarWrapper } from "@/components/admin/DeadlineCalendarWrapper";

/**
 * Server component — data is fetched at request time using lightweight
 * COUNT queries instead of downloading every record.  The h1 (LCP element)
 * is part of the initial server-rendered HTML so it paints instantly.
 */
export default async function AdminDashboardPage() {
  const [users, tasks, sections, pendingStudentReqs, pendingCorrectionReqs] =
    await Promise.all([
      db.user.count(),
      db.task.count(),
      db.section.count(),
      db.studentRequest.count({ where: { status: "PENDING" } }),
      db.attendanceUpdateRequest.count({ where: { status: "PENDING" } }),
    ]);

  const pendingRequests = pendingStudentReqs + pendingCorrectionReqs;

  return (
    <div className="space-y-8 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[--color-foreground] tracking-tight">
            Dashboard
          </h1>
          <p className="text-sm text-[--color-muted-foreground] mt-1.5 flex items-center gap-2">
            <Activity size={14} className="text-[hsl(var(--primary))]" />
            Real-time system overview and analytics
          </p>
        </div>
      </div>

      {/* Stats Grid - Modern Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Users size={22} />}
          label="Total Users"
          value={users}
          gradient="from-blue-500/10 to-blue-600/5"
          iconColor="text-blue-500"
        />
        <StatCard
          icon={<BookOpen size={22} />}
          label="Active Tasks"
          value={tasks}
          gradient="from-purple-500/10 to-purple-600/5"
          iconColor="text-purple-500"
        />
        <StatCard
          icon={<LayoutDashboard size={22} />}
          label="Sections"
          value={sections}
          gradient="from-green-500/10 to-green-600/5"
          iconColor="text-green-500"
        />
        <StatCard
          icon={<ClipboardList size={22} />}
          label="Pending Requests"
          value={pendingRequests}
          highlight={pendingRequests > 0}
          gradient="from-amber-500/10 to-amber-600/5"
          iconColor="text-amber-500"
        />
      </div>

      {/* System Health */}
      <SystemHealthDashboard />

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <TaskCompletionChartWrapper />
        <AttendanceChartWrapper />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <GradeDistributionChartWrapper />
        <DeadlineCalendarWrapper />
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  highlight = false,
  trend,
  gradient,
  iconColor,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  highlight?: boolean;
  trend?: string;
  gradient?: string;
  iconColor?: string;
}) {
  return (
    <div
      className={`
        relative overflow-hidden rounded-xl border border-[--color-border] 
        bg-gradient-to-br ${gradient || "from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]"}
        p-6 transition-all duration-300 hover:shadow-lg hover:shadow-black/20
        hover:border-[hsl(var(--primary)/0.5)] group
      `}
    >
      {/* Background decoration */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-white/5 to-transparent rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 group-hover:scale-150 transition-transform duration-500" />

      <div className="relative">
        <div className="flex items-start justify-between mb-4">
          <div
            className={`
              p-3 rounded-lg bg-gradient-to-br from-white/10 to-white/5
              backdrop-blur-sm border border-white/10
              ${iconColor || "text-[hsl(var(--primary))]"}
              group-hover:scale-110 transition-transform duration-300
            `}
          >
            {icon}
          </div>
          {trend && (() => {
            const isNegative = parseFloat(trend) < 0;
            return (
              <div className={`flex items-center gap-1 text-xs font-medium ${isNegative ? "text-red-500" : "text-green-500"}`}>
                {isNegative ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                {trend}
              </div>
            );
          })()}
        </div>

        <div className="space-y-1">
          <p
            className={`
              text-3xl font-bold tracking-tight
              ${highlight ? "text-amber-400" : "text-[--color-foreground]"}
            `}
          >
            {value.toLocaleString()}
          </p>
          <p className="text-sm text-[--color-muted-foreground] font-medium">
            {label}
          </p>
        </div>
      </div>

      {/* Highlight pulse effect */}
      {highlight && value > 0 && (
        <div className="absolute inset-0 bg-amber-500/5 animate-pulse pointer-events-none" />
      )}
    </div>
  );
}
