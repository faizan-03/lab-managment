"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-2xl font-semibold">Class Admin Dashboard</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label="Sessions Marked" value={sessions.length} />
        <StatCard
          label="Pending Requests"
          value={pending}
          color="text-yellow-600"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Sessions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {recent.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No sessions yet.
            </p>
          ) : (
            <ul className="divide-y divide-[--color-border]">
              {recent.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between px-6 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {new Date(s.session_date).toLocaleDateString()} — Session{" "}
                      {s.session_number}
                    </p>
                    {s.marked_at && (
                      <p className="text-xs text-[--color-muted-foreground]">
                        Marked at {new Date(s.marked_at).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                  <Badge variant={s.is_locked ? "secondary" : "default"}>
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
  color = "",
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className={`text-2xl font-bold ${color}`}>{value}</p>
        <p className="text-xs text-[--color-muted-foreground] mt-1">{label}</p>
      </CardContent>
    </Card>
  );
}
