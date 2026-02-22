"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";

type AttendanceRecord = {
  id: string;
  status: "PRESENT" | "ABSENT" | "LATE";
  lab_session: {
    session_date: string;
    session_number: number;
    is_locked: boolean;
  };
};

type UserProfile = {
  name: string;
  roll_number: string | null;
};

export default function StudentAttendancePage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch("/api/student/attendance", { signal: controller.signal }).then(
        async (r) => {
          if (!r.ok) throw new Error(await r.text());
          return r.json() as Promise<{ records?: AttendanceRecord[] }>;
        },
      ),
      fetch("/api/student/profile", { signal: controller.signal }).then(
        async (r) => {
          if (!r.ok) return { user: null };
          return r.json() as Promise<{ user?: UserProfile }>;
        },
      ),
    ])
      .then(([att, prof]) => {
        setRecords(att.records ?? []);
        if (prof.user) setProfile(prof.user);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        toast.error("Failed to load attendance");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const total = records.length;
  const present = records.filter((r) => r.status === "PRESENT").length;
  const late = records.filter((r) => r.status === "LATE").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;
  const pct = total > 0 ? Math.round(((present + late) / total) * 100) : null;

  const variant = (s: string) =>
    s === "PRESENT" ? "success" : s === "LATE" ? "secondary" : "destructive";

  if (loading)
    return (
      <div className="max-w-3xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-48 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={4} />
        <TableSkeleton cols={2} rows={6} />
      </div>
    );

  return (
    <div className="max-w-3xl space-y-4">
      {/* Header with roll number */}
      <div>
        <h1 className="text-2xl font-semibold">My Attendance</h1>
        {profile && (
          <p className="text-sm text-[--color-muted-foreground] mt-0.5">
            {profile.name}
            {profile.roll_number && (
              <span className="ml-2 font-medium text-[--color-foreground]">
                · Roll No: {profile.roll_number}
              </span>
            )}
          </p>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total", value: total, cls: "" },
          { label: "Present", value: present, cls: "text-green-600" },
          { label: "Late", value: late, cls: "text-yellow-600" },
          { label: "Absent", value: absent, cls: "text-red-600" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-5">
              <p className={`text-2xl font-bold ${s.cls}`}>{s.value}</p>
              <p className="text-xs text-[--color-muted-foreground] mt-1">
                {s.label}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {pct !== null && (
        <p
          className={`text-sm font-medium ${pct >= 75 ? "text-green-600" : "text-red-600"}`}
        >
          Attendance rate: {pct}% {pct < 75 ? "⚠ Below 75%" : "✓"}
        </p>
      )}

      {/* Records table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Session History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {records.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No attendance records yet.
            </p>
          ) : (
            <ul className="divide-y divide-[--color-border]">
              {records
                .slice()
                .sort(
                  (a, b) =>
                    new Date(b.lab_session.session_date).getTime() -
                    new Date(a.lab_session.session_date).getTime(),
                )
                .map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center justify-between px-6 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {new Date(
                          r.lab_session.session_date,
                        ).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        — Session {r.lab_session.session_number}
                      </p>
                    </div>
                    <Badge
                      variant={
                        variant(r.status) as
                          | "success"
                          | "secondary"
                          | "destructive"
                      }
                    >
                      {r.status}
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
