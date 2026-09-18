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
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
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

const letterColor: Record<string, string> = {
  A: "text-[hsl(152_60%_65%)]",
  B: "text-[hsl(200_80%_65%)]",
  C: "text-[hsl(45_90%_65%)]",
  D: "text-[hsl(25_85%_65%)]",
  F: "text-[hsl(0_72%_70%)]",
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", year: "numeric" });

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-[--color-muted-foreground]">{label}</p>
      <p className="text-sm font-medium text-[--color-foreground]">{value}</p>
      {sub && <p className="text-xs text-[--color-muted-foreground]">{sub}</p>}
    </div>
  );
}

function TermCard({ t }: { t: Term }) {
  return (
    <Card className={t.isCurrent ? "border-[hsl(var(--primary)/0.45)]" : undefined}>
      <CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-[--color-foreground]">{t.className}</span>
              <Badge>{t.course.code}</Badge>
              <Badge variant="secondary">{t.term}</Badge>
              {t.isCurrent ? (
                <Badge>Current</Badge>
              ) : (
                <Badge variant="secondary">Completed</Badge>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[--color-muted-foreground]">
              {t.course.name} · {fmt(t.startedAt)}
              {t.endedAt ? ` – ${fmt(t.endedAt)}` : t.isCurrent ? " – now" : ""}
              {t.leftAt && ` · left ${fmt(t.leftAt)}`}
            </p>
          </div>

          {t.grade && (
            <div className="text-right">
              <p className={`text-2xl font-semibold ${letterColor[t.grade.letter] ?? ""}`}>
                {t.grade.letter}
              </p>
              <p className="text-xs text-[--color-muted-foreground]">{t.grade.overallPct}%</p>
            </div>
          )}
        </div>

        {t.grade ? (
          <div className="grid grid-cols-2 gap-3 border-t border-[--color-border] pt-3 sm:grid-cols-4">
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
          <p className="flex items-center gap-1.5 border-t border-[--color-border] pt-3 text-xs text-[--color-muted-foreground]">
            <Lock size={12} />
            Results for this term were not published.
          </p>
        )}

        {!t.isCurrent && (
          <p className="text-xs text-[--color-muted-foreground]">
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
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">My Record</h1>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            Every lab class you have taken. {current
              ? <>Your grade on the dashboard comes from <strong>{current}</strong> only — earlier terms are kept here for your reference and do not affect it.</>
              : "Earlier terms are kept here for your reference."}
          </p>
        </div>

        {error ? (
          <p className="text-sm text-[--color-destructive]">{error}</p>
        ) : terms === null ? (
          <TableSkeleton />
        ) : terms.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[--color-muted-foreground]">
              <History size={24} className="mx-auto mb-2 opacity-50" />
              No classes on record yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {terms.map((t) => (
              <TermCard key={t.offeringId} t={t} />
            ))}
            {past.length > 0 && (
              <p className="flex items-center gap-1.5 pt-1 text-xs text-[--color-muted-foreground]">
                <CheckCircle2 size={12} />
                {past.length} completed term{past.length === 1 ? "" : "s"} on record. Nothing is
                ever removed when a class moves up.
              </p>
            )}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
