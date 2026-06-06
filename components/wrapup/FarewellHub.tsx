"use client";

/**
 * Student/class-admin "Farewell" hub — a guided, sequential see-off.
 *
 * Flow: the Exit Survey must be completed FIRST; that unlocks Feedback,
 * Lab Wrapped and Hall of Fame. An Overview checklist tracks what's left; when
 * every required step is done, a see-off celebration plays and the Certificate
 * of Completion unlocks for download.
 *
 * Everything a student submits here is admin-only and locked after one submit.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  PartyPopper, Trophy, Star, ClipboardList, ShieldAlert,
  Loader2, Lock, Send, Download, Sparkles, CheckCircle2, Circle, ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useCountUp } from "@/hooks/useCountUp";
import { SURVEY_QUESTIONS, type SurveyQuestion } from "@/lib/survey/questions";
import { CompletionCelebration } from "./CompletionCelebration";
import { HallOfFameList, type HofStudent } from "./HallOfFameList";
import { QuizTab } from "./QuizTab";

type Tab = "overview" | "survey" | "feedback" | "quiz" | "wrapped" | "hof";

type Status = {
  open: boolean;
  survey: boolean;
  feedback: boolean;
  quiz: boolean;
  allDone: boolean;
};

// ── Shared bits ─────────────────────────────────────────────────────────────────

function ClosedState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-10 text-center">
      <Lock size={28} className="mb-3 text-[--color-muted-foreground]" />
      <p className="text-sm font-medium text-[--color-foreground]">The wrap-up isn&apos;t open yet</p>
      <p className="mt-1 text-xs text-[--color-muted-foreground]">
        Your lab admin will open the see-off when the course concludes. Check back soon. 💜
      </p>
    </div>
  );
}

function LockedNotice({ onGoToSurvey }: { onGoToSurvey: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-10 text-center">
      <Lock size={26} className="mb-3 text-[--color-muted-foreground]" />
      <p className="text-sm font-medium text-[--color-foreground]">Complete the Exit Survey to unlock this</p>
      <p className="mt-1 mb-4 text-xs text-[--color-muted-foreground]">
        The exit survey comes first — once it&apos;s done, everything else opens up.
      </p>
      <Button size="sm" onClick={onGoToSurvey} className="gap-2">
        <ClipboardList size={15} /> Go to Exit Survey
      </Button>
    </div>
  );
}

function TabLoading() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

function Stars({ value, onChange, readOnly }: { value: number; onChange?: (n: number) => void; readOnly?: boolean }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={readOnly} onClick={() => onChange?.(n)}
          className={cn("transition-transform", !readOnly && "hover:scale-110", readOnly && "cursor-default")}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}>
          <Star size={26} className={n <= value ? "fill-amber-400 text-amber-400" : "text-[--color-muted-foreground]"} />
        </button>
      ))}
    </div>
  );
}

const textareaClass =
  "w-full rounded-md border border-[--color-border] bg-[--color-input] px-3 py-2 text-sm text-[--color-foreground] outline-none focus:ring-2 focus:ring-[hsl(var(--ring))] disabled:opacity-60";

// ── Overview (checklist + see-off + certificate) ──────────────────────────────────

const REQUIRED: { key: keyof Status; label: string; tab: Tab; icon: React.ReactNode }[] = [
  { key: "survey", label: "Exit Survey", tab: "survey", icon: <ClipboardList size={16} /> },
  { key: "feedback", label: "Feedback", tab: "feedback", icon: <Star size={16} /> },
  { key: "quiz", label: "OOP Final Quiz", tab: "quiz", icon: <ShieldAlert size={16} /> },
];

const CELEB_KEY = "uog-wrapup-celebrated:v1";

type Phase = "idle" | "celebrating" | "done";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function webglAvailable(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function OverviewTab({ status, goTo, mock }: { status: Status; goTo: (t: Tab) => void; mock?: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [celeb, setCeleb] = useState<{ name?: string; grade?: string | null }>({});
  const fired = useRef(false);

  const done = REQUIRED.filter((r) => status[r.key]).length;
  const total = REQUIRED.length;

  // Decide once when completion is reached: celebrate (first time) or unlock.
  useEffect(() => {
    if (!status.allDone || fired.current) return;
    fired.current = true;
    const already =
      !mock && typeof window !== "undefined" && localStorage.getItem(CELEB_KEY) === "1";
    setPhase(already || prefersReducedMotion() || !webglAvailable() ? "done" : "celebrating");
  }, [status.allDone, mock]);

  // Name + grade for the headline / certificate, fetched once we reach the end state.
  useEffect(() => {
    if (phase === "idle") return;
    if (mock) {
      setCeleb({ name: "Ayesha Khan", grade: "A" });
      return;
    }
    let active = true;
    fetch("/api/student/wrapped")
      .then((r) => r.json())
      .then((d: { wrapped: { student: { name: string }; grade: { letter: string } | null } | null }) => {
        if (active && d.wrapped) {
          setCeleb({ name: d.wrapped.student.name, grade: d.wrapped.grade?.letter ?? null });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [phase, mock]);

  function finishCelebration() {
    if (!mock && typeof window !== "undefined") localStorage.setItem(CELEB_KEY, "1");
    setPhase("done");
  }

  async function downloadCertificate() {
    // MOCK (remove later): sample certificate, no API needed.
    if (mock) {
      const { generateCertificate } = await import("@/lib/pdf/certificate");
      await generateCertificate({
        name: "Ayesha Khan", rollNumber: "21-CS-101", section: "BSCS-6A",
        grade: "A", issuedAt: new Date(),
      });
      return;
    }
    setDownloading(true);
    try {
      const res = await fetch("/api/student/wrapped");
      const d = (await res.json()) as {
        wrapped: { student: { name: string; rollNumber: string | null; section: string | null }; attendance: { pct: number }; grade: { letter: string } | null } | null;
      };
      if (!d.wrapped) return toast.error("Could not load your details");
      const { generateCertificate } = await import("@/lib/pdf/certificate");
      await generateCertificate({
        name: d.wrapped.student.name,
        rollNumber: d.wrapped.student.rollNumber,
        section: d.wrapped.student.section,
        grade: d.wrapped.grade?.letter ?? null,
        issuedAt: new Date(),
      });
    } catch {
      toast.error("Could not generate the certificate");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-5">
      {phase === "celebrating" && (
        <CompletionCelebration
          name={celeb.name}
          grade={celeb.grade}
          onDone={finishCelebration}
          onSkip={finishCelebration}
        />
      )}

      {/* Progress */}
      <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-semibold text-[--color-foreground]">
            <ListChecks size={16} /> Your see-off checklist
          </span>
          <span className="text-xs text-[--color-muted-foreground]">{done} / {total} complete</span>
        </div>
        <div className="h-2 overflow-hidden rounded bg-[hsl(220_16%_18%)]">
          <div className="h-full rounded bg-[hsl(var(--primary))] transition-all duration-500"
            style={{ width: `${Math.round((done / total) * 100)}%` }} />
        </div>
      </div>

      {/* Checklist */}
      <div className="space-y-2">
        {REQUIRED.map((r, i) => {
          const complete = Boolean(status[r.key]);
          // Sequential: survey first; the rest need survey done.
          const locked = r.key !== "survey" && !status.survey;
          return (
            <button key={r.key} disabled={locked} onClick={() => goTo(r.tab)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                complete ? "border-emerald-500/40 bg-emerald-500/5" : "border-[--color-border] bg-[--color-card]",
                locked ? "opacity-50" : "hover:bg-[hsl(220_16%_16%)]",
              )}>
              {complete ? <CheckCircle2 size={20} className="shrink-0 text-emerald-400" />
                : locked ? <Lock size={18} className="shrink-0 text-[--color-muted-foreground]" />
                : <Circle size={20} className="shrink-0 text-[--color-muted-foreground]" />}
              <span className="shrink-0 text-[--color-muted-foreground]">{r.icon}</span>
              <span className="flex-1 text-sm font-medium text-[--color-foreground]">
                {i === 0 ? "1. " : ""}{r.label}
                {r.key === "survey" && !complete && <span className="ml-2 text-[11px] text-[hsl(var(--primary))]">start here</span>}
              </span>
              {complete && <Badge variant="success" className="shrink-0">Done</Badge>}
              {locked && <Badge variant="outline" className="shrink-0">Locked</Badge>}
            </button>
          );
        })}
      </div>

      {/* See-off + certificate — unlocked only AFTER the celebration finishes */}
      {status.allDone && phase === "done" ? (
        <motion.div initial={{ opacity: 0, scale: 0.96, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
          className="rounded-xl border border-[hsl(var(--primary)/0.4)] bg-gradient-to-br from-[hsl(var(--primary)/0.18)] to-transparent p-6 text-center">
          <motion.div initial={{ rotate: -10, scale: 0.8 }} animate={{ rotate: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 12 }}>
            <PartyPopper size={36} className="mx-auto mb-2 text-[hsl(var(--primary))]" />
          </motion.div>
          <h2 className="text-lg font-bold text-[--color-foreground]">That&apos;s a wrap — you&apos;re all set! 🎉</h2>
          <p className="mt-1 mb-4 text-xs text-[--color-muted-foreground]">
            Thank you for everything. Here&apos;s your Certificate of Completion.
          </p>
          <Button onClick={downloadCertificate} disabled={downloading} className="gap-2">
            {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            Download Certificate
          </Button>
        </motion.div>
      ) : status.allDone ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-4">
          <Lock size={18} className="shrink-0 text-[--color-muted-foreground]" />
          <p className="text-xs text-[--color-muted-foreground]">Preparing your celebration…</p>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-4">
          <Lock size={18} className="shrink-0 text-[--color-muted-foreground]" />
          <p className="text-xs text-[--color-muted-foreground]">
            Complete all {total} steps to unlock the see-off celebration and your Certificate of Completion.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Lab Wrapped ──────────────────────────────────────────────────────────────────

type Wrapped = {
  student: { name: string; rollNumber: string | null; section: string | null };
  attendance: { present: number; late: number; absent: number; total: number; pct: number };
  tasks: { complete: number; incomplete: number; pending: number; total: number; scored: number; bestScore: number | null };
  grade: { overallPct: number; taskPct: number; attendancePct: number; letter: string } | null;
  standing: { rank: number; total: number; percentile: number } | null;
  badges: string[];
};

function BigStat({ value, suffix, label }: { value: number; suffix?: string; label: string }) {
  const n = useCountUp(value, 1100, true);
  return (
    <div className="rounded-xl border border-[--color-border] bg-[hsl(220_16%_13%)] p-5 text-center">
      <p className="text-3xl font-bold tabular-nums text-[--color-foreground]">{n}{suffix}</p>
      <p className="mt-1 text-xs text-[--color-muted-foreground]">{label}</p>
    </div>
  );
}

function WrappedTab() {
  const [data, setData] = useState<Wrapped | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/student/wrapped").then((r) => r.json())
      .then((d: { wrapped: Wrapped | null }) => setData(d.wrapped))
      .catch(() => toast.error("Failed to load your recap"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <TabLoading />;
  if (!data) return <p className="text-sm text-[--color-muted-foreground]">No recap available.</p>;

  return (
    <div className="space-y-5 animate-in fade-in duration-500">
      <div className="rounded-xl border border-[hsl(var(--primary)/0.4)] bg-gradient-to-br from-[hsl(var(--primary)/0.18)] to-transparent p-6 text-center">
        <Sparkles size={26} className="mx-auto mb-2 text-[hsl(var(--primary))]" />
        <h2 className="text-xl font-bold text-[--color-foreground]">{data.student.name}, your semester in numbers</h2>
        <p className="mt-1 text-xs text-[--color-muted-foreground]">{data.student.section ?? "Your lab"}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <BigStat value={data.attendance.pct} suffix="%" label="Attendance" />
        <BigStat value={data.tasks.complete} label="Tasks Completed" />
        <BigStat value={data.tasks.scored} label="Tasks Scored" />
        {data.grade
          ? <BigStat value={data.grade.overallPct} suffix="%" label="Overall Score" />
          : <BigStat value={data.attendance.present} label="Sessions Present" />}
      </div>

      {(data.grade || data.standing || data.badges.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[--color-border] bg-[--color-card] p-4">
          {data.grade && <Badge variant="success" className="text-sm">Final Grade: {data.grade.letter}</Badge>}
          {data.standing && (
            <Badge variant="secondary" className="text-sm">
              Rank #{data.standing.rank} of {data.standing.total} · top {data.standing.percentile}%
            </Badge>
          )}
          {data.badges.map((b) => <Badge key={b} variant="outline" className="text-sm">{b}</Badge>)}
        </div>
      )}
    </div>
  );
}

// ── Hall of Fame ──────────────────────────────────────────────────────────────────

function HallOfFameTab() {
  const [students, setStudents] = useState<HofStudent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/student/hall-of-fame").then((r) => r.json())
      .then((d: { students: HofStudent[] }) => setStudents(d.students))
      .catch(() => toast.error("Failed to load Hall of Fame"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <TabLoading />;

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      <div className="flex items-center gap-2">
        <Trophy size={18} className="text-amber-400" />
        <h2 className="text-lg font-bold text-[--color-foreground]">Hall of Fame</h2>
      </div>
      <HallOfFameList students={students} />
    </div>
  );
}

// ── Feedback ──────────────────────────────────────────────────────────────────────

type OwnFeedback = { id: string; rating: number; comment: string; is_anonymous: boolean; created_at: string };

function FeedbackTab({ onDone }: { onDone: () => void }) {
  const [own, setOwn] = useState<OwnFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [anon, setAnon] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/student/feedback").then((r) => r.json())
      .then((d: { feedback: OwnFeedback | null }) => setOwn(d.feedback))
      .catch(() => toast.error("Failed to load feedback"))
      .finally(() => setLoading(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (rating < 1) return toast.error("Please pick a rating");
    if (!comment.trim()) return toast.error("Please write a comment");
    setSubmitting(true);
    try {
      const res = await fetch("/api/student/feedback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment: comment.trim(), is_anonymous: anon }),
      });
      const d = (await res.json()) as { feedback?: OwnFeedback; error?: string };
      if (!res.ok || !d.feedback) return toast.error(d.error ?? "Failed to submit");
      setOwn(d.feedback);
      toast.success("Thank you for your feedback! 💜");
      onDone();
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <TabLoading />;

  if (own) {
    return (
      <div className="space-y-3 animate-in fade-in duration-300">
        <div className="flex items-center gap-2 text-sm text-[--color-muted-foreground]">
          <Lock size={14} /> You&apos;ve shared your feedback — thank you! (Only one per person.)
        </div>
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
          <Stars value={own.rating} readOnly />
          <p className="mt-3 whitespace-pre-wrap text-sm text-[--color-foreground]">{own.comment}</p>
          {own.is_anonymous && <Badge variant="outline" className="mt-3">Submitted anonymously</Badge>}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 animate-in fade-in duration-300">
      <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-4"
        title="You can only give one feedback — feel free to drop your honest thoughts">
        <p className="mb-2 text-sm font-medium text-[--color-foreground]">How was your lab experience?</p>
        <p className="mb-4 text-xs text-[--color-muted-foreground]">
          You can only give <strong>one</strong> feedback — feel free to drop your honest thoughts.
        </p>
        <Stars value={rating} onChange={setRating} />
        <textarea className={cn(textareaClass, "mt-4 min-h-28")} maxLength={2000} value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Share what worked, what didn't, and anything you'd like us to know…" />
        <label className="mt-3 flex items-center gap-2 text-sm text-[--color-foreground]">
          <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
          Submit anonymously (your name won&apos;t be shown to the admin)
        </label>
      </div>
      <Button type="submit" disabled={submitting} className="gap-2">
        {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Submit feedback
      </Button>
    </form>
  );
}

// ── Exit Survey ────────────────────────────────────────────────────────────────────

function SurveyTab({ onDone }: { onDone: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/student/survey").then((r) => r.json())
      .then((d: { answers: Record<string, string | number> | null }) => {
        if (d.answers) { setAnswers(d.answers); setSubmitted(true); }
      })
      .catch(() => toast.error("Failed to load survey"))
      .finally(() => setLoading(false));
  }, []);

  function setAnswer(id: string, value: string | number) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    for (const q of SURVEY_QUESTIONS) {
      if ((q.type === "rating" || q.type === "choice") && answers[q.id] === undefined) {
        return toast.error("Please answer all rating and choice questions");
      }
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/student/survey", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const d = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) return toast.error(d.error ?? "Failed to submit");
      setSubmitted(true);
      toast.success("Survey submitted — the rest is now unlocked! 🎉");
      onDone();
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <TabLoading />;

  return (
    <form onSubmit={submit} className="space-y-4 animate-in fade-in duration-300">
      {!submitted && (
        <div className="rounded-lg border border-[hsl(var(--primary)/0.35)] bg-[hsl(var(--primary)/0.1)] px-4 py-3 text-xs text-[--color-foreground]">
          Complete this exit survey first — it unlocks Feedback, Yearbook, Kudos, Lab Wrapped and your Certificate.
        </div>
      )}
      {submitted && (
        <div className="flex items-center gap-2 text-sm text-[--color-muted-foreground]">
          <Lock size={14} /> You&apos;ve completed the exit survey. Thank you!
        </div>
      )}
      {SURVEY_QUESTIONS.map((q: SurveyQuestion) => (
        <div key={q.id} className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
          <p className="mb-3 text-sm font-medium text-[--color-foreground]">{q.label}</p>
          {q.type === "rating" && (
            <Stars value={Number(answers[q.id] ?? 0)} readOnly={submitted} onChange={(n) => setAnswer(q.id, n)} />
          )}
          {q.type === "choice" && (
            <div className="flex flex-wrap gap-2">
              {q.options.map((opt) => (
                <button key={opt} type="button" disabled={submitted} onClick={() => setAnswer(q.id, opt)}
                  className={cn("rounded-full border px-3 py-1 text-xs transition-colors",
                    answers[q.id] === opt
                      ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.2)] text-[--color-foreground]"
                      : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(220_16%_16%)]")}>
                  {opt}
                </button>
              ))}
            </div>
          )}
          {q.type === "text" && (
            <textarea className={cn(textareaClass, "min-h-20")} maxLength={2000} disabled={submitted}
              value={String(answers[q.id] ?? "")} onChange={(e) => setAnswer(q.id, e.target.value)} placeholder="Optional…" />
          )}
        </div>
      ))}
      {!submitted && (
        <Button type="submit" disabled={submitting} className="gap-2">
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Submit survey
        </Button>
      )}
    </form>
  );
}

// ── Hub shell ────────────────────────────────────────────────────────────────────

const TABS: { id: Tab; label: string; icon: React.ReactNode; gated?: boolean }[] = [
  { id: "overview", label: "Overview", icon: <ListChecks size={15} /> },
  { id: "survey", label: "Exit Survey", icon: <ClipboardList size={15} /> },
  { id: "feedback", label: "Feedback", icon: <Star size={15} />, gated: true },
  { id: "quiz", label: "OOP Quiz", icon: <ShieldAlert size={15} />, gated: true },
  { id: "wrapped", label: "Lab Wrapped", icon: <Sparkles size={15} />, gated: true },
  { id: "hof", label: "Hall of Fame", icon: <Trophy size={15} />, gated: true },
];

// MOCK (remove later): everything marked complete so the see-off + certificate
// can be previewed via ?mock=1 without filling any forms.
const MOCK_STATUS: Status = { open: true, survey: true, feedback: true, quiz: true, allDone: true };

export function FarewellHub() {
  const [tab, setTab] = useState<Tab>("overview");
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  // MOCK (remove later): ?mock=1 previews the see-off without filling anything.
  const [mock] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("mock"));

  const refresh = useCallback(() => {
    return fetch("/api/student/wrap-up-status")
      .then((r) => r.json())
      .then((d: Status) => setStatus(d))
      .catch(() => toast.error("Failed to load wrap-up"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (mock) {
      // MOCK (remove later): defer the state set so it isn't a sync setState-in-effect.
      void Promise.resolve().then(() => { setStatus(MOCK_STATUS); setLoading(false); });
      return;
    }
    void refresh();
  }, [mock, refresh]);

  const surveyDone = Boolean(status?.survey);
  const isLocked = (t: Tab) => Boolean(TABS.find((x) => x.id === t)?.gated) && !surveyDone;

  function handleTab(t: Tab) {
    if (isLocked(t)) {
      toast.error("Complete the exit survey first to unlock this");
      return;
    }
    setTab(t);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center gap-3">
        <PartyPopper size={22} className="text-[hsl(var(--primary))]" />
        <div>
          <h1 className="text-xl font-bold text-[--color-foreground]">Semester See-Off</h1>
          <p className="text-xs text-[--color-muted-foreground]">
            Start with the exit survey — then your recap, certificate, and a few words.
          </p>
        </div>
      </div>

      {loading ? (
        <TabLoading />
      ) : !status?.open ? (
        <ClosedState />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            {TABS.map((t) => {
              const locked = isLocked(t.id);
              return (
                <button key={t.id} onClick={() => handleTab(t.id)}
                  className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                    tab === t.id ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)] text-[--color-foreground]"
                      : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(220_16%_16%)]",
                    locked && "opacity-50")}>
                  {locked ? <Lock size={13} /> : t.icon}
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* MOCK (remove later) */}
          {mock && (
            <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
              🧪 Mock preview mode — all steps shown as complete. Remove <code>?mock=1</code> to use the real flow.
            </div>
          )}

          {tab === "overview" && <OverviewTab status={status} goTo={handleTab} mock={mock} />}
          {tab === "survey" && <SurveyTab onDone={refresh} />}
          {tab === "feedback" && (isLocked("feedback") ? <LockedNotice onGoToSurvey={() => setTab("survey")} /> : <FeedbackTab onDone={refresh} />)}
          {tab === "quiz" && (isLocked("quiz") ? <LockedNotice onGoToSurvey={() => setTab("survey")} /> : <QuizTab mock={mock} onDone={() => { void refresh(); setTab("overview"); }} />)}
          {tab === "wrapped" && (isLocked("wrapped") ? <LockedNotice onGoToSurvey={() => setTab("survey")} /> : <WrappedTab />)}
          {tab === "hof" && (isLocked("hof") ? <LockedNotice onGoToSurvey={() => setTab("survey")} /> : <HallOfFameTab />)}
        </>
      )}
    </div>
  );
}
