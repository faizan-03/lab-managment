"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type AnalyticsData = {
  totalStudents: number;
  verifiedStudents: number;
  totalTasks: number;
  completedEvals: number;
  totalSessions: number;
  presentCount: number;
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Aggregate from existing endpoints
    Promise.all([
      fetch("/api/admin/students").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{
          users?: Array<{ is_verified: boolean; role: string }>;
        }>;
      }),
      fetch("/api/admin/tasks").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: unknown[] }>;
      }),
    ])
      .then(([u, t]) => {
        const students = (u.users ?? []).filter((s) => s.role === "STUDENT");
        setData({
          totalStudents: students.length,
          verifiedStudents: students.filter((s) => s.is_verified).length,
          totalTasks: t.tasks?.length ?? 0,
          completedEvals: 0,
          totalSessions: 0,
          presentCount: 0,
        });
      })
      .catch(() => toast.error("Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;
  if (!data)
    return <p className="text-[--color-destructive]">Failed to load.</p>;

  const verifiedPct =
    data.totalStudents > 0
      ? Math.round((data.verifiedStudents / data.totalStudents) * 100)
      : 0;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Analytics</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <MetricCard label="Total Students" value={data.totalStudents} />
        <MetricCard
          label="Email Verified"
          value={`${data.verifiedStudents} (${verifiedPct}%)`}
        />
        <MetricCard label="Total Tasks" value={data.totalTasks} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Verification Rate</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-3 rounded-full bg-[--color-muted] overflow-hidden">
            <div
              className="h-full rounded-full bg-[--color-primary] transition-all"
              style={{ width: `${verifiedPct}%` }}
            />
          </div>
          <p className="text-xs text-[--color-muted-foreground] mt-1">
            {data.verifiedStudents} of {data.totalStudents} students verified
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-[--color-muted-foreground] mt-1">{label}</p>
      </CardContent>
    </Card>
  );
}
