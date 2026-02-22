"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type StudentRequest = {
  id:        string;
  type:      string;
  status:    string;
  payload:   unknown;
  submitter: { name: string; email: string };
  section:   { name: string; batch: string };
};

type CorrectionRequest = {
  id:               string;
  requested_status: string;
  status:           string;
  reason:           string;
  expires_at:       string;
  requestor:        { name: string };
  subject:          { name: string; roll_number: string | null };
  lab_session:      { session_date: string; session_number: number };
};

export default function AdminRequestsPage() {
  const [studentReqs,    setStudentReqs]    = useState<StudentRequest[]>([]);
  const [correctionReqs, setCorrectionReqs] = useState<CorrectionRequest[]>([]);
  const [loading, setLoading]              = useState(true);
  const [reviewing, setReviewing]          = useState<string | null>(null);

  function fetchRequests() {
    setLoading(true);
    fetch("/api/admin/requests")
      .then((r) => r.json() as Promise<{ studentRequests?: StudentRequest[]; correctionRequests?: CorrectionRequest[] }>)
      .then((d) => {
        setStudentReqs(d.studentRequests ?? []);
        setCorrectionReqs(d.correctionRequests ?? []);
      })
      .catch(() => toast.error("Failed to load requests"))
      .finally(() => setLoading(false));
  }

  useEffect(() => { fetchRequests(); }, []);

  async function review(requestId: string, decision: "APPROVED" | "REJECTED", type: "student" | "attendance") {
    setReviewing(requestId);
    try {
      const res = await fetch(`/api/admin/requests?type=${type}`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ requestId, decision }),
      });
      const data = await res.json() as { error?: string };
      if (!res.ok) { toast.error(data.error ?? "Failed"); return; }
      toast.success(`Request ${decision.toLowerCase()}`);
      fetchRequests();
    } catch {
      toast.error("Network error");
    } finally {
      setReviewing(null);
    }
  }

  if (loading) return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold">Pending Requests</h1>

      {/* Student Requests */}
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Student Requests ({studentReqs.length})</h2>
        {studentReqs.length === 0 ? (
          <p className="text-sm text-[--color-muted-foreground]">No pending student requests.</p>
        ) : (
          studentReqs.map((r) => (
            <Card key={r.id}>
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{r.type}</Badge>
                      <span className="text-sm font-medium">by {r.submitter.name}</span>
                    </div>
                    <p className="text-xs text-[--color-muted-foreground]">
                      Section: {r.section.name} ({r.section.batch})
                    </p>
                    <pre className="text-xs bg-[--color-muted] rounded p-2 max-w-md overflow-x-auto">
                      {JSON.stringify(r.payload, null, 2)}
                    </pre>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      disabled={reviewing === r.id}
                      onClick={() => review(r.id, "APPROVED", "student")}
                    >
                      {reviewing === r.id && <Loader2 className="animate-spin" size={12} />}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={reviewing === r.id}
                      onClick={() => review(r.id, "REJECTED", "student")}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </section>

      {/* Attendance Correction Requests */}
      <section className="space-y-3">
        <h2 className="text-lg font-medium">Attendance Correction Requests ({correctionReqs.length})</h2>
        {correctionReqs.length === 0 ? (
          <p className="text-sm text-[--color-muted-foreground]">No pending correction requests.</p>
        ) : (
          correctionReqs.map((r) => (
            <Card key={r.id}>
              <CardContent className="pt-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {r.subject.name} — {new Date(r.lab_session.session_date).toLocaleDateString()} S{r.lab_session.session_number}
                    </p>
                    <p className="text-xs text-[--color-muted-foreground]">
                      Requested: <Badge variant="secondary">{r.requested_status}</Badge>
                      {" · "}Expires: {new Date(r.expires_at).toLocaleString()}
                    </p>
                    <p className="text-xs">Reason: {r.reason}</p>
                    <p className="text-xs text-[--color-muted-foreground]">By: {r.requestor.name}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button size="sm" disabled={reviewing === r.id} onClick={() => review(r.id, "APPROVED", "attendance")}>
                      {reviewing === r.id && <Loader2 className="animate-spin" size={12} />}
                      Approve
                    </Button>
                    <Button size="sm" variant="destructive" disabled={reviewing === r.id} onClick={() => review(r.id, "REJECTED", "attendance")}>
                      Reject
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
