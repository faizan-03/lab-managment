"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, BookOpen, ClipboardList, LayoutDashboard } from "lucide-react";

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({
    users: 0,
    tasks: 0,
    sections: 0,
    pendingRequests: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/students").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ users?: unknown[] }>;
      }),
      fetch("/api/admin/tasks").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: unknown[] }>;
      }),
      fetch("/api/admin/sections").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sections?: unknown[] }>;
      }),
      fetch("/api/admin/requests").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{
          studentRequests?: unknown[];
          correctionRequests?: unknown[];
        }>;
      }),
    ])
      .then(([u, t, s, r]) => {
        setStats({
          users: u.users?.length ?? 0,
          tasks: t.tasks?.length ?? 0,
          sections: s.sections?.length ?? 0,
          pendingRequests:
            (r.studentRequests?.length ?? 0) +
            (r.correctionRequests?.length ?? 0),
        });
      })
      .catch(() => toast.error("Failed to load stats"))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-2xl font-semibold">Admin Dashboard</h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          icon={<Users size={20} />}
          label="Total Users"
          value={stats.users}
        />
        <StatCard
          icon={<BookOpen size={20} />}
          label="Tasks"
          value={stats.tasks}
        />
        <StatCard
          icon={<LayoutDashboard size={20} />}
          label="Sections"
          value={stats.sections}
        />
        <StatCard
          icon={<ClipboardList size={20} />}
          label="Pending Requests"
          value={stats.pendingRequests}
          color="text-yellow-600"
        />
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  color = "",
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center gap-3">
          <div className="text-[--color-muted-foreground]">{icon}</div>
          <div>
            <p className={`text-xl font-bold ${color}`}>{value}</p>
            <p className="text-xs text-[--color-muted-foreground]">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
