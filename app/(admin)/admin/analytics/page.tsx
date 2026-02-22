"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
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
import { StatSkeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

type Stats = {
  totalStudents: number;
  verifiedStudents: number;
  totalTasks: number;
  totalSections: number;
  pendingRequests: number;
};

export default function AnalyticsPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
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
      .then(([studentsData, tasksData, sectionsData, requestsData]) => {
        const students = (studentsData.users || []).filter(
          (u) => u.role === "STUDENT",
        );
        const tasks = tasksData.tasks || [];
        const sections = sectionsData.sections || [];
        const sRequests = requestsData.studentRequests || [];
        const cRequests = requestsData.correctionRequests || [];

        setStats({
          totalStudents: students.length,
          verifiedStudents: students.filter((u) => u.is_verified).length,
          totalTasks: tasks.length,
          totalSections: sections.length,
          pendingRequests: sRequests.length + cRequests.length,
        });
      })
      .catch(() => toast.error("Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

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

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatSkeleton count={4} />
        </div>
      ) : stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={<Users className="text-blue-500" size={20} />}
            label="Total Students"
            value={stats.totalStudents}
            description={`${stats.verifiedStudents} verified`}
          />
          <StatCard
            icon={<CheckCircle className="text-green-500" size={20} />}
            label="Verified Enrollment"
            value={stats.verifiedStudents}
            description={`${Math.round((stats.verifiedStudents / stats.totalStudents) * 100) || 0}% of total`}
          />
          <StatCard
            icon={<BookOpen className="text-purple-500" size={20} />}
            label="Lab Tasks"
            value={stats.totalTasks}
            description="Across all sections"
          />
          <StatCard
            icon={<Clock className="text-amber-500" size={20} />}
            label="Pending Actions"
            value={stats.pendingRequests}
            description="Requests needing review"
            highlight={stats.pendingRequests > 0}
          />
        </div>
      ) : null}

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
              {loading ? (
                <div className="h-5 w-10 bg-[--color-muted] animate-pulse rounded" />
              ) : (
                <span className="font-semibold">{stats?.totalSections}</span>
              )}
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
              <strong>{stats?.totalSections} lab sections</strong> with a total
              of
              <strong> {stats?.totalStudents} registered students</strong>.
              {stats?.pendingRequests && stats.pendingRequests > 0 ? (
                <span className="text-amber-500 font-medium block mt-2">
                  Attention: There are {stats.pendingRequests} requests awaiting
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
