"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type AttendanceRecord = {
  id: string;
  status: "PRESENT" | "ABSENT" | "LATE";
  lab_session: {
    session_date: string;
    session_number: number;
    is_locked: boolean;
  };
};

export default function StudentAttendancePage() {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/student/attendance", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ records?: AttendanceRecord[] }>;
      })
      .then((d) => setRecords(d.records ?? []))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        toast.error("Failed to load attendance");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, []);

  const total = records.length;
  const present = records.filter((r) => r.status === "PRESENT").length;
  const late = records.filter((r) => r.status === "LATE").length;
  const absent = records.filter((r) => r.status === "ABSENT").length;
  const pct = total > 0 ? Math.round(((present + late) / total) * 100) : null;

  const variant = (s: string) =>
    s === "PRESENT" ? "success" : s === "LATE" ? "secondary" : "destructive";

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">My Attendance</h1>

      {/* Summary */}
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
                    <Badge variant={variant(r.status)}>{r.status}</Badge>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
