"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, UserPlus, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableSkeleton } from "@/components/ui/skeleton";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  roll_number: string | null;
  section_id: string | null;
  is_active: boolean;
  is_verified: boolean;
};

type Section = { id: string; name: string; batch: string };

export default function AdminStudentsPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Bulk create state
  const [sectionId, setSectionId] = useState("");
  const [bulkInput, setBulkInput] = useState("");
  const [creating, setCreating] = useState(false);

  function fetchUsers() {
    setLoading(true);
    Promise.all([
      fetch("/api/admin/students").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ users?: User[] }>;
      }),
      fetch("/api/admin/sections").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sections?: Section[] }>;
      }),
    ])
      .then(([u, s]) => {
        setUsers(u.users ?? []);
        setSections(s.sections ?? []);
        if ((s.sections ?? []).length > 0 && !sectionId) {
          setSectionId((s.sections ?? [])[0]?.id ?? "");
        }
      })
      .catch(() => toast.error("Failed to load data"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    fetchUsers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!sectionId.trim()) {
      toast.error("Select a section");
      return;
    }

    const rows = bulkInput
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const parts = l.split(",").map((p) => p.trim());
        return { name: parts[0] ?? "", roll_number: parts[1] ?? "" };
      });

    if (rows.some((r) => !r.name || !r.roll_number)) {
      toast.error("Each line must be: Name, RollNumber");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectionId, rows }),
      });
      const data = (await res.json()) as {
        error?: string;
        created?: number;
        skipped?: string[];
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create");
        return;
      }
      toast.success(
        `Created ${data.created} student(s)${data.skipped?.length ? `, skipped ${data.skipped.length}` : ""}`,
      );
      setBulkInput("");
      fetchUsers();
    } catch {
      toast.error("Network error");
    } finally {
      setCreating(false);
    }
  }

  async function handlePromote(studentId: string) {
    try {
      const res = await fetch("/api/admin/students?action=promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      if (res.ok) {
        toast.success("Promoted to Class Admin");
        fetchUsers();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(d.error ?? "Failed");
      }
    } catch {
      toast.error("Network error");
    }
  }

  async function handleDelete(studentId: string) {
    try {
      const res = await fetch("/api/admin/students?action=delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
      });
      if (res.ok) {
        toast.success("Student deactivated");
        fetchUsers();
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(d.error ?? "Failed");
      }
    } catch {
      toast.error("Network error");
    }
  }

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">
            Students
          </h1>
          <p className="text-sm text-[--color-muted-foreground] mt-1">
            Manage all users and sections
          </p>
        </div>
        {!loading && <Badge variant="secondary">{users.length} users</Badge>}
      </div>

      {/* Bulk create */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <UserPlus size={16} className="text-[--color-primary]" /> Bulk
            Create Students
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleBulkCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="section-select">Section</Label>
              {loading ? (
                <div className="h-10 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
              ) : sections.length === 0 ? (
                <p className="text-xs text-[--color-muted-foreground] py-2">
                  No sections available.{" "}
                  <a
                    href="/admin/sections"
                    className="text-[--color-primary] underline"
                  >
                    Create one first →
                  </a>
                </p>
              ) : (
                <select
                  id="section-select"
                  value={sectionId}
                  onChange={(e) => setSectionId(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-[--color-input] bg-[hsl(220_18%_14%)] px-3 py-2 text-sm text-[--color-foreground] shadow-[inset_0_1px_3px_hsl(220_20%_4%/0.5)] focus:outline-none focus:border-[--color-primary]/70 focus:ring-2 focus:ring-[--color-ring]/40"
                  required
                >
                  {sections.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      style={{ background: "hsl(220 20% 13%)" }}
                    >
                      {s.name} — {s.batch}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Students (one per line: Name, RollNumber)</Label>
              <textarea
                className="flex min-h-[100px] w-full rounded-lg border border-[--color-input] bg-[hsl(220_18%_14%)] px-3 py-2 text-sm font-mono text-[--color-foreground] shadow-[inset_0_1px_3px_hsl(220_20%_4%/0.5)] focus:outline-none focus:border-[--color-primary]/70 focus:ring-2 focus:ring-[--color-ring]/40 placeholder:text-[--color-muted-foreground]"
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                placeholder={"Ali Khan, 2021-CS-001\nSara Malik, 2021-CS-002"}
                required
              />
            </div>
            <Button type="submit" disabled={creating || sections.length === 0}>
              {creating ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <UserPlus size={14} />
              )}
              Create Students
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* User list */}
      {loading ? (
        <TableSkeleton cols={4} rows={6} />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <CardTitle className="text-base flex-1 flex items-center gap-2">
                <Users size={16} className="text-[--color-primary]" /> All Users
              </CardTitle>
              <Input
                placeholder="Search by name or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="max-w-[220px] h-8 text-sm"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs uppercase tracking-wider">
                  <th className="text-left px-6 py-3">Name</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => (
                  <tr
                    key={u.id}
                    className="border-b border-[--color-border] last:border-0 hover:bg-[--color-muted]/20 transition-colors"
                  >
                    <td className="px-6 py-3">
                      <p className="font-medium text-[--color-foreground]">
                        {u.name}
                      </p>
                      <p className="text-xs text-[--color-muted-foreground]">
                        {u.email}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{u.role}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.is_active ? "success" : "destructive"}>
                        {u.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 justify-end">
                        {u.role === "STUDENT" && u.is_active && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handlePromote(u.id)}
                          >
                            Promote
                          </Button>
                        )}
                        {u.is_active && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleDelete(u.id)}
                          >
                            Delete
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-6 py-10 text-center text-[--color-muted-foreground]"
                    >
                      No users found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
