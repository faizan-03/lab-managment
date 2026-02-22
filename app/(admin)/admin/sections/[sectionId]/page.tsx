"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton, Skeleton } from "@/components/ui/skeleton";
import { Users } from "lucide-react";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  roll_number: string | null;
  is_verified: boolean;
  is_active: boolean;
};

type Section = { id: string; name: string; batch: string };

export default function SectionDetailPage() {
  const params = useParams();
  const sectionId = params.sectionId as string;

  const [section, setSection] = useState<Section | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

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
        const found = s.sections?.find((sec) => sec.id === sectionId) ?? null;
        if (!found) setNotFound(true);
        setSection(found);
        setUsers(u.users ?? []);
      })
      .catch(() => toast.error("Failed to load section"))
      .finally(() => setLoading(false));
  }, [sectionId]);

  if (loading) {
    return (
      <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-32" />
        </div>
        <TableSkeleton cols={4} rows={5} />
      </div>
    );
  }

  if (notFound || !section) {
    return (
      <div className="max-w-3xl">
        <div className="rounded-xl border border-[hsl(0_72%_58%/0.3)] bg-[hsl(0_72%_58%/0.08)] p-10 text-center">
          <p className="text-lg font-semibold text-[hsl(0_72%_70%)]">
            Section not found
          </p>
          <p className="text-sm text-[--color-muted-foreground] mt-1">
            The section ID{" "}
            <code className="font-mono text-xs">{sectionId}</code> does not
            exist.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-[--color-foreground]">
          {section.name}
        </h1>
        <p className="text-sm text-[--color-muted-foreground] mt-1">
          Batch:{" "}
          <span className="text-[--color-foreground]">{section.batch}</span>
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users size={16} className="text-[--color-primary]" />
            Students
            <Badge variant="secondary" className="ml-auto">
              {users.length}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {users.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[--color-muted-foreground]">
              No students in this section yet.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs uppercase tracking-wider">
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
                    <td className="px-4 py-3 font-mono text-xs">
                      {u.roll_number ?? "—"}
                    </td>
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
