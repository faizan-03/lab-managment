import { Card, CardContent } from "@/components/ui/card";
import { Users, BookOpen, ClipboardList, LayoutDashboard } from "lucide-react";
import { db } from "@/lib/db/prisma";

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
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[--color-foreground]">
          Admin Dashboard
        </h1>
        <p className="text-sm text-[--color-muted-foreground] mt-1">
          System overview
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          icon={<Users size={20} />}
          label="Total Users"
          value={users}
        />
        <StatCard
          icon={<BookOpen size={20} />}
          label="Tasks"
          value={tasks}
        />
        <StatCard
          icon={<LayoutDashboard size={20} />}
          label="Sections"
          value={sections}
        />
        <StatCard
          icon={<ClipboardList size={20} />}
          label="Pending Requests"
          value={pendingRequests}
          highlight={pendingRequests > 0}
        />
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-3">
          <div
            className="rounded-lg p-2"
            style={{
              background: highlight
                ? "hsl(38 92% 50% / 0.12)"
                : "hsl(var(--primary) / 0.12)",
              color: highlight ? "hsl(38 92% 68%)" : "hsl(var(--primary))",
            }}
          >
            {icon}
          </div>
          <div>
            <p
              className="text-xl font-bold"
              style={{
                color: highlight ? "hsl(38 92% 68%)" : "hsl(var(--foreground))",
              }}
            >
              {value}
            </p>
            <p className="text-xs text-[--color-muted-foreground]">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
