"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/page-header";
import { Hero } from "@/components/ui/hero";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { rise, stagger } from "@/lib/ui/motion";
import { CalendarDays, Bell, Lock, Unlock, CheckCheck } from "lucide-react";

type Session = {
  id: string;
  session_date: string;
  session_number: number;
  is_locked: boolean;
  marked_at: string | null;
};

type Request = {
  id: string;
  type: string;
  status: string;
  created_at: string;
};

export default function ClassAdminDashboardPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [requests, setRequests] = useState<{ studentRequests: Request[] }>({
    studentRequests: [],
  });
  const [loading, setLoading] = useState(true);
  const reduce = useReducedMotion();

  useEffect(() => {
    Promise.all([
      fetch("/api/classadmin/attendance").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sessions?: Session[] }>;
      }),
      fetch("/api/classadmin/requests").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ studentRequests?: Request[] }>;
      }),
    ])
      .then(([s, r]) => {
        setSessions(s.sessions ?? []);
        setRequests({ studentRequests: r.studentRequests ?? [] });
      })
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  const pending = requests.studentRequests.filter(
    (r) => r.status === "PENDING",
  ).length;
  const recent = sessions.slice(0, 5);
  const locked = sessions.filter((s) => s.is_locked).length;

  if (loading)
    return (
      <div className="max-w-4xl space-y-6 animate-in fade-in duration-300">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[hsl(var(--surface-3))]" />
        <StatSkeleton count={3} />
        <TableSkeleton cols={2} rows={5} />
      </div>
    );

  return (
    <motion.div
      variants={reduce ? undefined : stagger}
      initial={reduce ? undefined : "hidden"}
      animate={reduce ? undefined : "show"}
      className="max-w-4xl space-y-6"
    >
      <motion.div variants={reduce ? undefined : rise}>
        <Hero
          eyebrow="Class admin"
          title="Class admin"
          description="The duties you carry for your section — sessions, attendance and the requests you send the admin. Your own student record lives under Student View."
          actions={
            <Button asChild size="sm">
              <Link href="/classadmin/attendance/mark">Mark attendance</Link>
            </Button>
          }
        />
      </motion.div>

      <motion.div
        variants={reduce ? undefined : rise}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4"
      >
        <StatCard
          label="Sessions"
          value={sessions.length}
          hint="Created for your section"
          icon={<CalendarDays size={18} />}
          tone="accent"
        />
        <StatCard
          label="Locked"
          value={locked}
          hint="Finalised, no longer editable"
          icon={<CheckCheck size={18} />}
          tone={locked > 0 ? "success" : "neutral"}
        />
        <StatCard
          className="col-span-2 sm:col-span-1"
          label="Pending requests"
          value={pending}
          hint={pending > 0 ? "Waiting on the admin" : "Nothing outstanding"}
          icon={<Bell size={18} />}
          tone={pending > 0 ? "warning" : "neutral"}
        />
      </motion.div>

      <motion.section variants={reduce ? undefined : rise} className="space-y-3">
        <SectionHeading
          count={sessions.length}
          action={
            sessions.length > 0 ? (
              <Button asChild variant="ghost" size="xs">
                <Link href="/classadmin/attendance/sessions">View all</Link>
              </Button>
            ) : undefined
          }
        >
          Recent sessions
        </SectionHeading>

        {recent.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={20} />}
            title="No sessions yet"
            hint="A session is the lab class you mark attendance against. Create one and it will appear here."
            action={
              <Button asChild size="sm">
                <Link href="/classadmin/attendance/sessions">
                  Create a session
                </Link>
              </Button>
            }
          />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-[--color-border]">
                {recent.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden
                        className={
                          s.is_locked
                            ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--success-surface))] text-[hsl(var(--success))]"
                            : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--accent-role)/0.12)] text-[hsl(var(--accent-role))]"
                        }
                      >
                        {s.is_locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {new Date(s.session_date).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                          <span className="ml-2 font-normal text-[--color-muted-foreground]">
                            · Session {s.session_number}
                          </span>
                        </p>
                        {s.marked_at && (
                          <p className="t-caption truncate">
                            Marked at{" "}
                            {new Date(s.marked_at).toLocaleTimeString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <Badge
                      variant={s.is_locked ? "success" : "info"}
                      className="shrink-0"
                    >
                      {s.is_locked ? "Locked" : "Open"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </motion.section>
    </motion.div>
  );
}
