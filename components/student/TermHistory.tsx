"use client";

/**
 * A student's record across every term they have taken.
 *
 * The point of this screen is to answer a question the dashboard creates: after
 * a class is promoted, the grade there restarts at zero, and without somewhere
 * to look that reads as lost work. Each past term is shown graded exactly as it
 * was, with its own weights, alongside a plain statement that only the current
 * term feeds the dashboard.
 */

import { useEffect, useState } from "react";
import { History, Lock, CheckCircle2 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { rise, stagger } from "@/lib/ui/motion";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

type Grade = {
  overallPct: number;
  letter: string;
  taskPct: number;
  attendancePct: number;
  quizPct: number;
  quizTaken: boolean;
  taskPointsEarned: number;
  taskPointsPossible: number;
  totalTasks: number;
  scoredTasks: number;
  totalSessions: number;
  sessionsAttended: number;
};

type Term = {
  offeringId: string;
  term: string;
  className: string;
  course: { code: string; name: string };
  isCurrent: boolean;
  startedAt: string;
  endedAt: string | null;
  leftAt: string | null;
  grade: Grade | null;
};

/** Letters carry the same meaning as every other state in the app. */
const letterColor: Record<string, string> = {
  A: "text-[hsl(var(--success))]",
  B: "text-[hsl(var(--info))]",
  C: "text-[hsl(var(--warning))]",
  D: "text-[hsl(var(--warning))]",
  F: "text-[hsl(var(--destructive))]",
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" });

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="t-caption">{label}</p>
      <p className="mt-0.5 text-sm font-semibold tabular-nums text-[--color-foreground]">
        {value}
      </p>
      {sub && <p className="t-caption mt-0.5">{sub}</p>}
    </div>
  );
}

function TermCard({ t }: { t: Term }) {
  return (
    <Card
      className={
        t.isCurrent
          ? "overflow-hidden border-[hsl(var(--accent-role)/0.45)]"
          : "overflow-hidden"
      }
    >
      {t.isCurrent && <div className="h-0.5 bg-[hsl(var(--accent-role))]" />}
      <CardContent className="space-y-4 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="t-h2 text-[--color-foreground]">{t.className}</span>
              {t.isCurrent ? (
                <Badge>Current</Badge>
              ) : (
                <Badge variant="secondary">Completed</Badge>
              )}
            </div>
            <p className="t-caption mt-1">
              {t.course.code} · {t.course.name} · {t.term}
            </p>
            <p className="t-caption mt-0.5">
              {fmt(t.startedAt)}
              {t.endedAt ? ` – ${fmt(t.endedAt)}` : t.isCurrent ? " – now" : ""}
              {t.leftAt && ` · left ${fmt(t.leftAt)}`}
            </p>
          </div>

          {t.grade && (
            <div className="text-right">
              <p
                className={`text-3xl font-bold leading-none ${letterColor[t.grade.letter] ?? "text-[--color-foreground]"}`}
              >
                {t.grade.letter}
              </p>
              <p className="t-caption mt-1 tabular-nums">{t.grade.overallPct}%</p>
            </div>
          )}
        </div>

        {t.grade ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 border-t border-[--color-border] pt-4 sm:grid-cols-4">
            <Stat
              label="Tasks"
              value={`${t.grade.taskPct}%`}
              sub={`${t.grade.taskPointsEarned} / ${t.grade.taskPointsPossible} marks`}
            />
            <Stat
              label="Attendance"
              value={`${t.grade.attendancePct}%`}
              sub={`${t.grade.sessionsAttended} / ${t.grade.totalSessions} sessions`}
            />
            <Stat
              label="Quiz"
              value={t.grade.quizTaken ? `${t.grade.quizPct}%` : "—"}
              sub={t.grade.quizTaken ? undefined : "not taken"}
            />
            <Stat
              label="Marked"
              value={`${t.grade.scoredTasks} / ${t.grade.totalTasks}`}
              sub="tasks graded"
            />
          </div>
        ) : (
          <p className="t-caption flex items-center gap-1.5 border-t border-[--color-border] pt-4">
            <Lock size={12} />
            Results for this term were not published.
          </p>
        )}

        {!t.isCurrent && (
          <p className="t-caption">
            Kept for your reference. This term does not count toward your current grade.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function TermHistory() {
  const [terms, setTerms] = useState<Term[] | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/history")
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error ?? "Failed to load your record");
        return body as { terms: Term[]; currentTerm: string | null };
      })
      .then((d) => {
        if (cancelled) return;
        setTerms(d.terms);
        setCurrent(d.currentTerm);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : "Failed to load"));
    return () => {
      cancelled = true;
    };
  }, []);

  const past = terms?.filter((t) => !t.isCurrent) ?? [];

  return (
    <ErrorBoundary>
      <div className="max-w-3xl space-y-6">
        <PageHeader
          title="My Record"
          description={
            current ? (
              <>
                Every lab class you have taken. Your dashboard grade comes from{" "}
                <strong className="font-semibold text-[--color-foreground]">{current}</strong>{" "}
                only — earlier terms are kept here for reference and do not affect it.
              </>
            ) : (
              "Every lab class you have taken. Earlier terms are kept here for your reference."
            )
          }
        />

        {error ? (
          <EmptyState
            icon={<History size={20} />}
            title="Could not load your record"
            hint={error}
            tone="blocked"
          />
        ) : terms === null ? (
          <TableSkeleton />
        ) : terms.length === 0 ? (
          <EmptyState
            icon={<History size={20} />}
            title="No classes on record yet"
            hint="Once you are enrolled in a lab class, that term and its result appear here — including every term after it."
          />
        ) : (
          <motion.div
            variants={reduce ? undefined : stagger}
            initial={reduce ? undefined : "hidden"}
            animate={reduce ? undefined : "show"}
            className="space-y-4"
          >
            {terms.map((t) => (
              <motion.div key={t.offeringId} variants={reduce ? undefined : rise}>
                <TermCard t={t} />
              </motion.div>
            ))}
            {past.length > 0 && (
              <p className="t-caption flex items-center gap-1.5 pt-1">
                <CheckCircle2 size={12} />
                {past.length} completed term{past.length === 1 ? "" : "s"} on record. Nothing is
                ever removed when a class moves up.
              </p>
            )}
          </motion.div>
        )}
      </div>
    </ErrorBoundary>
  );
}
