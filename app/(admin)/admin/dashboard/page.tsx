"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Users, BookOpen, ClipboardList, LayoutDashboard } from "lucide-react";
import { StatSkeleton } from "@/components/ui/skeleton";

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

      {loading ? (
        <StatSkeleton count={4} />
      ) : (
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
            highlight={stats.pendingRequests > 0}
          />
        </div>
      )}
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
