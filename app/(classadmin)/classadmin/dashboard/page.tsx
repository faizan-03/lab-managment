"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { CalendarDays, ClipboardList, Bell, Lock, Unlock } from "lucide-react";

type Session = {
  id: string;
  session_date: string;
  session_number: number;
  is_locked: boolean;
  marked_at: string | null;
};

type Request = {
  id: string;
  type: string;
  status: string;
  created_at: string;
};

export default function ClassAdminDashboardPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [requests, setRequests] = useState<{ studentRequests: Request[] }>({
    studentRequests: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/classadmin/attendance").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sessions?: Session[] }>;
      }),
      fetch("/api/classadmin/requests").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ studentRequests?: Request[] }>;
      }),
    ])
      .then(([s, r]) => {
        setSessions(s.sessions ?? []);
        setRequests({ studentRequests: r.studentRequests ?? [] });
      })
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const pending = requests.studentRequests.filter(
    (r) => r.status === "PENDING",
  ).length;
  const recent = sessions.slice(0, 5);

  if (loading)
    return (
      <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
        <div className="h-8 w-56 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={2} />
        <TableSkeleton cols={2} rows={5} />
      </div>
    );

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Class Admin Dashboard</h1>
        <p className="text-sm text-[--color-muted-foreground] mt-1">Section overview</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard
          label="Sessions Marked"
          value={sessions.length}
          icon={<CalendarDays size={18} />}
          iconBg="bg-blue-500/15"
          iconColor="text-blue-400"
          border="border-blue-500/20"
        />
        <StatCard
          label="Pending Requests"
          value={pending}
          icon={<Bell size={18} />}
          iconBg={pending > 0 ? "bg-orange-500/15" : "bg-[hsl(220_16%_18%)]"}
          iconColor={pending > 0 ? "text-orange-400" : "text-[--color-muted-foreground]"}
          border={pending > 0 ? "border-orange-500/30" : "border-[--color-border]"}
          valueColor={pending > 0 ? "text-orange-400" : undefined}
        />
      </div>

      {/* Recent Sessions */}
      <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
        <CardHeader className="border-b border-[--color-border]/50 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarDays size={15} className="text-primary" />
            Recent Sessions
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <CalendarDays size={28} className="opacity-30 text-[--color-muted-foreground]" />
              <p className="text-sm text-[--color-muted-foreground]">No sessions yet.</p>
            </div>
          ) : (
            <ul>
              {recent.map((s, idx) => (
                <li
                  key={s.id}
                  className={`flex items-center justify-between px-6 py-3.5 transition-colors hover:bg-[hsl(220_16%_16%)] ${idx % 2 !== 0 ? "bg-[hsl(220_16%_12%/50%)]" : ""}`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-1.5 rounded-md ${s.is_locked ? "bg-green-500/10" : "bg-blue-500/10"}`}>
                      {s.is_locked
                        ? <Lock size={13} className="text-green-400" />
                        : <Unlock size={13} className="text-blue-400" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium">
                        {new Date(s.session_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        <span className="ml-2 text-[--color-muted-foreground] font-normal">· Session {s.session_number}</span>
                      </p>
                      {s.marked_at && (
                        <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                          Marked at {new Date(s.marked_at).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  </div>
                  <Badge variant={s.is_locked ? "success" : "default"} className="shrink-0">
                    {s.is_locked ? "Locked" : "Open"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  iconBg,
  iconColor,
  border,
  valueColor,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  border: string;
  valueColor?: string;
}) {
  return (
    <Card className={`border bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] ${border} transition-all hover:scale-[1.02]`}>
      <CardContent className="pt-4 pb-4 px-4">
        <div className={`p-1.5 rounded-lg ${iconBg} w-fit mb-2`}>
          <span className={iconColor}>{icon}</span>
        </div>
        <p className={`text-2xl font-bold tabular-nums ${valueColor ?? ""}`}>{value}</p>
        <p className="text-xs text-[--color-muted-foreground] mt-0.5">{label}</p>
      </CardContent>
    </Card>
  );
}
