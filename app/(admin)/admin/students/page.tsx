"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, UserPlus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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

export default function AdminStudentsPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Bulk create state
  const [sectionId, setSectionId] = useState("");
  const [bulkInput, setBulkInput] = useState("");
  const [creating, setCreating] = useState(false);

  function fetchUsers() {
    setLoading(true);
    fetch("/api/admin/students")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ users?: User[] }>;
      })
      .then((d) => setUsers(d.users ?? []))
      .catch(() => toast.error("Failed to load users"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    fetchUsers();
  }, []);

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!sectionId.trim()) {
      toast.error("Section ID is required");
      return;
    }

    const rows = bulkInput
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(",").map((p) => p.trim());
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
        let msg = "Failed";
        try {
          const d = (await res.json()) as { error?: string };
          msg = d.error ?? msg;
        } catch {
          /* non-JSON body */
        }
        toast.error(msg);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Network error");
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
        let msg = "Failed";
        try {
          const d = (await res.json()) as { error?: string };
          msg = d.error ?? msg;
        } catch {
          /* non-JSON body */
        }
        toast.error(msg);
      }
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Network error");
    }
  }

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="space-y-6 max-w-5xl">
      <h1 className="text-2xl font-semibold">Students</h1>

      {/* Bulk create */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bulk Create Students</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleBulkCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Section ID</Label>
              <Input
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                placeholder="Section UUID"
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Students (one per line: Name, RollNumber)</Label>
              <textarea
                className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm font-mono"
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
                placeholder={"Ali Khan, 2021-CS-001\nSara Malik, 2021-CS-002"}
                required
              />
            </div>
            <Button type="submit" disabled={creating}>
              {creating && <Loader2 className="animate-spin" size={14} />}
              <UserPlus size={14} /> Create Students
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* User list */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <CardTitle className="text-base flex-1">All Users</CardTitle>
            <Input
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-[200px] h-8 text-sm"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs">
                <th className="text-left px-6 py-3">Name</th>
                <th className="text-left px-4 py-3">Role</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-[--color-border] hover:bg-[--color-muted]/30"
                >
                  <td className="px-6 py-3">
                    <p className="font-medium">{u.name}</p>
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
                    className="px-6 py-4 text-center text-[--color-muted-foreground]"
                  >
                    No users found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
