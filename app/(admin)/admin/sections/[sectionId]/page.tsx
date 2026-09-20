"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton, Skeleton } from "@/components/ui/skeleton";
import { SearchX, Users } from "lucide-react";
import { rise, stagger } from "@/lib/ui/motion";
import type { User, Section } from "@/hooks/useAdminData";

export default function SectionDetailPage() {
  const params = useParams();
  const sectionId = params.sectionId as string;

  const [section, setSection] = useState<Section | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const reduce = useReducedMotion();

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
      <div className="max-w-3xl space-y-6">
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
        <EmptyState
          tone="blocked"
          icon={<SearchX size={20} />}
          title="Section not found"
          hint={
            <>
              The section ID <code className="font-mono text-xs">{sectionId}</code> does not
              exist. It may have been deleted since this link was made.
            </>
          }
          action={
            <Button variant="outline" asChild>
              <Link href="/admin/sections">Back to classes</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title={section.name}
        description={
          <>
            Batch <span className="text-[--color-foreground]">{section.batch}</span>
          </>
        }
      />

      <section className="space-y-3">
        <SectionHeading count={users.length}>Students</SectionHeading>

        {users.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title="No students in this section yet."
            hint="Add them in bulk from the Students page — one “Name, RollNumber” per line."
            action={
              <Button asChild>
                <Link href="/admin/students">Add students</Link>
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              {/* Column labels, desktop only */}
              <div className="hidden border-b border-[--color-border] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] sm:grid sm:grid-cols-[1fr_8rem_7rem_5rem] sm:gap-3">
                <span>Name</span>
                <span>Roll No</span>
                <span>Role</span>
                <span>Verified</span>
              </div>

              <motion.div
                className="divide-y divide-[--color-border]"
                variants={reduce ? undefined : stagger}
                initial={reduce ? undefined : "hidden"}
                animate={reduce ? undefined : "show"}
              >
                {users.map((u) => (
                  <motion.div
                    key={u.id}
                    variants={reduce ? undefined : rise}
                    className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:grid sm:grid-cols-[1fr_8rem_7rem_5rem] sm:items-center sm:gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={u.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[--color-foreground]">{u.name}</p>
                        <p className="t-caption truncate">{u.email}</p>
                      </div>
                    </div>

                    <span className="font-mono text-xs text-[--color-muted-foreground]">
                      {u.roll_number ?? "—"}
                    </span>

                    <div className="flex items-center gap-2 sm:contents">
                      <Badge variant="secondary">{u.role}</Badge>
                      <Badge variant={u.is_verified ? "success" : "secondary"}>
                        {u.is_verified ? "Yes" : "No"}
                      </Badge>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
