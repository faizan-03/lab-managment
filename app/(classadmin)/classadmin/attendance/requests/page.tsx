"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";

type CorrectionRequest = {
  id: string;
  requested_status: string;
  status: string;
  expires_at: string;
  created_at: string;
  subject: { name: string; roll_number: string | null };
  lab_session: { session_date: string; session_number: number };
};

export default function AttendanceRequestsPage() {
  const [requests, setRequests] = useState<CorrectionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  // Form state
  const [labSessionId, setLabSessionId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [requestedStatus, setRequestedStatus] = useState("PRESENT");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function fetchRequests() {
    setLoading(true);
    fetch("/api/classadmin/requests")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{
          correctionRequests?: CorrectionRequest[];
        }>;
      })
      .then((d) => setRequests(d.correctionRequests ?? []))
      .catch(() => toast.error("Failed to load requests"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    fetchRequests();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/classadmin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestCategory: "attendance",
          labSessionId,
          studentId,
          requestedStatus,
          reason,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to submit");
        return;
      }
      toast.success("Correction request submitted");
      setShowForm(false);
      fetchRequests();
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  const statusVariant = (s: string) =>
    s === "APPROVED"
      ? "success"
      : s === "REJECTED"
        ? "destructive"
        : s === "EXPIRED"
          ? "secondary"
          : "default";

  if (loading)
    return (
      <div className="max-w-3xl space-y-4">
        <div className="h-8 w-56 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <TableSkeleton cols={3} rows={5} />
      </div>
    );

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Session Record</h1>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} /> New Request
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Submit Correction Request
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Lab Session ID</Label>
                  <Input
                    value={labSessionId}
                    onChange={(e) => setLabSessionId(e.target.value)}
                    placeholder="Session ID"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Student ID</Label>
                  <Input
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="Student ID"
                    required
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Requested Status</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                  value={requestedStatus}
                  onChange={(e) => setRequestedStatus(e.target.value)}
                >
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                  <option value="LATE">Late</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Reason (min 10 chars)</Label>
                <textarea
                  className="flex min-h-20 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                  minLength={10}
                />
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="animate-spin" size={14} />}
                Submit
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">My Requests</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {requests.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No requests yet.
            </p>
          ) : (
            <ul className="divide-y divide-[--color-border]">
              {requests.map((r) => (
                <li key={r.id} className="px-6 py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">
                        {r.subject.name} —{" "}
                        {new Date(
                          r.lab_session.session_date,
                        ).toLocaleDateString()}{" "}
                        S{r.lab_session.session_number}
                      </p>
                      <p className="text-xs text-[--color-muted-foreground]">
                        Requested: {r.requested_status} · Expires:{" "}
                        {new Date(r.expires_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge
                      variant={
                        statusVariant(r.status) as
                          | "default"
                          | "success"
                          | "destructive"
                          | "secondary"
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
