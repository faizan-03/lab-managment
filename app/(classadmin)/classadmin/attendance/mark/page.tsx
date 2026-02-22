"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type AttendanceEntry = {
  studentId: string;
  status: "PRESENT" | "ABSENT" | "LATE";
};

export default function MarkAttendancePage() {
  const [sessionDate, setSessionDate] = useState(
    new Date().toLocaleDateString("en-CA"), // YYYY-MM-DD in local time
  );
  const [sessionNumber, setSessionNumber] = useState<1 | 2>(1);
  const [entries, setEntries] = useState<AttendanceEntry[]>([
    { studentId: "", status: "PRESENT" },
  ]);
  const [loading, setLoading] = useState(false);

  function addEntry() {
    setEntries((prev) => [...prev, { studentId: "", status: "PRESENT" }]);
  }

  function removeEntry(i: number) {
    setEntries((prev) => prev.filter((_, idx) => idx !== i));
  }

  function updateEntry(i: number, field: keyof AttendanceEntry, value: string) {
    setEntries((prev) =>
      prev.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (entries.some((e) => !e.studentId.trim())) {
      toast.error("All student IDs must be filled");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/classadmin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionDate,
          sessionNumber,
          records: entries.map((e) => ({
            studentId: e.studentId.trim(),
            status: e.status,
          })),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        markedCount?: number;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to mark attendance");
      } else {
        toast.success(`Attendance marked for ${data.markedCount} student(s)`);
        setEntries([{ studentId: "", status: "PRESENT" }]);
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold">Mark Attendance</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Session Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Session Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="session">Session Number</Label>
                <select
                  id="session"
                  className="flex h-10 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                  value={sessionNumber}
                  onChange={(e) =>
                    setSessionNumber(Number(e.target.value) as 1 | 2)
                  }
                >
                  <option value={1}>Session 1</option>
                  <option value={2}>Session 2</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Students</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addEntry}
                >
                  <Plus size={14} /> Add
                </Button>
              </div>

              {entries.map((entry, i) => (
                <div key={i} className="flex gap-2 items-center">
                  <Input
                    placeholder="Student ID"
                    value={entry.studentId}
                    onChange={(e) =>
                      updateEntry(i, "studentId", e.target.value)
                    }
                    className="flex-1"
                    required
                  />
                  <select
                    className="h-10 rounded-md border border-[--color-input] bg-[--color-background] px-2 text-sm"
                    value={entry.status}
                    onChange={(e) => updateEntry(i, "status", e.target.value)}
                  >
                    <option value="PRESENT">Present</option>
                    <option value="ABSENT">Absent</option>
                    <option value="LATE">Late</option>
                  </select>
                  {entries.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeEntry(i)}
                      aria-label={`Remove entry ${i + 1}`}
                    >
                      <Trash2 size={14} />
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="animate-spin" size={16} />}
              {loading ? "Submitting…" : "Submit Attendance"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
