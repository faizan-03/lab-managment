"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  roll_number: string | null;
  is_verified: boolean;
  is_active: boolean;
};

type Section = {
  id: string;
  name: string;
  batch: string;
};

export default function SectionDetailPage() {
  const params = useParams();
  const sectionId = params.sectionId as string;

  const [section, setSection] = useState<Section | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/sections").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sections?: Section[] }>;
      }),
      fetch(`/api/admin/students?sectionId=${sectionId}`).then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ users?: User[] }>;
      }),
    ])
      .then(([s, u]) => {
        setSection(s.sections?.find((sec) => sec.id === sectionId) ?? null);
        setUsers(u.users ?? []);
      })
      .catch(() => toast.error("Failed to load section"))
      .finally(() => setLoading(false));
  }, [sectionId]);

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;
  if (!section)
    return <p className="text-[--color-destructive]">Section not found.</p>;

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{section.name}</h1>
        <p className="text-sm text-[--color-muted-foreground]">
          Batch: {section.batch}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Students ({users.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {users.length === 0 ? (
            <p className="px-6 py-4 text-sm text-[--color-muted-foreground]">
              No students in this section.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs">
                  <th className="text-left px-6 py-3">Name</th>
                  <th className="text-left px-4 py-3">Roll No</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">Verified</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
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
                    <td className="px-4 py-3">{u.roll_number ?? "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{u.role}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.is_verified ? "success" : "secondary"}>
                        {u.is_verified ? "Yes" : "No"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
