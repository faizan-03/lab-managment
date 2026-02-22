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

type StudentRequest = {
  id: string;
  type: string;
  status: string;
  created_at: string;
  reviewed_at: string | null;
};

type RequestType = "ADD" | "UPDATE" | "DELETE";

export default function StudentRequestsPage() {
  const [requests, setRequests] = useState<StudentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [reqType, setReqType] = useState<RequestType>("ADD");

  // ADD fields
  const [name, setName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  // UPDATE fields
  const [studentId, setStudentId] = useState("");
  const [updateName, setUpdateName] = useState("");
  const [updateWhatsapp, setUpdateWhatsapp] = useState("");
  // DELETE field
  const [deleteStudentId, setDeleteStudentId] = useState("");

  const [submitting, setSubmitting] = useState(false);

  function fetchRequests() {
    setLoading(true);
    fetch("/api/classadmin/requests")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ studentRequests?: StudentRequest[] }>;
      })
      .then((d) => setRequests(d.studentRequests ?? []))
      .catch(() => toast.error("Failed to load requests"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    fetchRequests();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);

    let payload: Record<string, unknown>;
    if (reqType === "ADD") payload = { name, roll_number: rollNumber };
    else if (reqType === "UPDATE") {
      const changes: Record<string, string> = {};
      if (updateName) changes["name"] = updateName;
      if (updateWhatsapp) changes["whatsapp_number"] = updateWhatsapp;
      if (Object.keys(changes).length === 0) {
        toast.error(
          "Provide at least one field to update (name or WhatsApp number)",
        );
        setSubmitting(false);
        return;
      }
      payload = { student_id: studentId, changes };
    } else {
      payload = { student_id: deleteStudentId };
    }

    try {
      const res = await fetch("/api/classadmin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestCategory: "student",
          type: reqType,
          payload,
        }),
      });
      if (res.ok) {
        toast.success("Request submitted");
        setShowForm(false);
        fetchRequests();
      } else {
        let msg = "Failed to submit";
        try {
          const d = (await res.json()) as { error?: string };
          msg = d.error ?? msg;
        } catch {
          try {
            msg = await res.text();
          } catch {
            /* ignore */
          }
        }
        toast.error(msg);
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  const statusVariant = (
    s: string,
  ): "default" | "success" | "destructive" | "secondary" =>
    s === "APPROVED" ? "success" : s === "REJECTED" ? "destructive" : "default";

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
        <h1 className="text-2xl font-semibold">Update Student Data</h1>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} /> New Request
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Submit Request</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1">
                <Label>Request Type</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as RequestType)}
                >
                  <option value="ADD">Add Student</option>
                  <option value="UPDATE">Update Student</option>
                  <option value="DELETE">Delete Student</option>
                </select>
              </div>

              {reqType === "ADD" && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Student Name</Label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Roll Number</Label>
                    <Input
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              {reqType === "UPDATE" && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label>Student ID</Label>
                    <Input
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>New Name (optional)</Label>
                      <Input
                        value={updateName}
                        onChange={(e) => setUpdateName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>New WhatsApp (optional)</Label>
                      <Input
                        value={updateWhatsapp}
                        onChange={(e) => setUpdateWhatsapp(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {reqType === "DELETE" && (
                <div className="space-y-1">
                  <Label>Student ID</Label>
                  <Input
                    value={deleteStudentId}
                    onChange={(e) => setDeleteStudentId(e.target.value)}
                    required
                  />
                </div>
              )}

              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="animate-spin" size={14} />}
                Submit Request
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
                <li
                  key={r.id}
                  className="flex items-center justify-between px-6 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{r.type}</p>
                    <p className="text-xs text-[--color-muted-foreground]">
                      {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={statusVariant(r.status)}>{r.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
