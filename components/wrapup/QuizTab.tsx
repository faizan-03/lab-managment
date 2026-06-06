"use client";

/**
 * components/wrapup/QuizTab.tsx
 *
 * The OOP final quiz. Unlike the survey (an inline panel), the quiz is a
 * full-screen immersive takeover: on Start it requests browser fullscreen and a
 * fixed inset-0 overlay covers the sidebar/tabs/hub — only the quiz is on screen.
 *
 * Up to MAX_ATTEMPTS attempts; each attempt draws from a different question pool
 * and the BEST score counts. Flow: intro (attempts/best so far) → running (one
 * question at a time, Next/Submit, 7-min shared timer, anti-cheat) → result
 * (with a Retake option while attempts remain). Timing & grading are
 * server-authoritative (lib/services/quizService.ts).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ShieldAlert, Clock, AlertTriangle, CheckCircle2, ArrowRight,
  Loader2, Send, Maximize2, RotateCcw, Trophy, FileCheck2, Hourglass, ChevronLeft, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { QUIZ_DURATION_MS, QUIZ_TOTAL, MAX_VIOLATIONS, MAX_ATTEMPTS, LABTRACK_GRADE_NOTE } from "@/lib/quiz/config";

type Phase = "loading" | "choice" | "intro" | "running" | "result" | "skip_pending" | "skip_approved";
type ExemptionStatus = "none" | "pending" | "approved" | "rejected";

interface ClientQuestion {
  id: string;
  question: string;
  options: { id: string; text: string }[];
}

interface Overview {
  attemptsUsed: number;
  maxAttempts: number;
  bestScore: number | null;
  total: number;
  canStart: boolean;
  hasInProgress: boolean;
  quizStarted: boolean;
  exemptionStatus: ExemptionStatus;
  canRequestSkip: boolean;
  quizOpen: boolean;
  quizDeadline: string;
}

/** Live ticking countdown to the quiz deadline (updates every second). */
function DeadlineCountdown({ iso }: { iso: string }) {
  const [left, setLeft] = useState(() => new Date(iso).getTime() - Date.now());
  useEffect(() => {
    const id = setInterval(() => setLeft(new Date(iso).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);

  if (left <= 0) return <span>The quiz period has ended</span>;
  const pad = (n: number) => String(n).padStart(2, "0");
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const clock = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
  return <>Quiz closes in <span className="font-semibold tabular-nums text-[--color-foreground]">{clock}</span></>;
}

interface ResultData {
  score: number;
  total: number;
  bestScore: number | null;
  attemptsUsed: number;
  maxAttempts: number;
  canRetake: boolean;
}

function fmt(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

async function enterFullscreen() {
  try {
    if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
  } catch { /* best-effort; the overlay still covers the app */ }
}
async function exitFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
  } catch { /* ignore */ }
}

export function QuizTab({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);

  const [questions, setQuestions] = useState<ClientQuestion[]>([]);
  const [attemptNumber, setAttemptNumber] = useState(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(QUIZ_DURATION_MS);
  const [submitting, setSubmitting] = useState(false);
  const [warning, setWarning] = useState(false);
  const [result, setResult] = useState<ResultData | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [requestingSkip, setRequestingSkip] = useState(false);

  const deadlineRef = useRef<number>(0);
  const answersRef = useRef<Record<string, string>>({});
  const endedRef = useRef(false);
  answersRef.current = answers;

  // ── Load overview and route to the right starting phase ────────────────────
  useEffect(() => {
    let active = true;
    fetch("/api/student/quiz")
      .then((r) => r.json())
      .then((d: Overview) => {
        if (!active) return;
        setOverview(d);
        if (d.exemptionStatus === "approved") setPhase("skip_approved");
        else if (d.exemptionStatus === "pending") setPhase("skip_pending");
        else if (d.quizStarted) setPhase("intro"); // already committed to the quiz path
        else setPhase("choice"); // undecided (or previously rejected) → offer both options
      })
      .catch(() => { if (active) { toast.error("Failed to load the quiz"); setPhase("choice"); } });
    return () => { active = false; };
  }, []);

  // ── Submit ─────────────────────────────────────────────────────────────────
  const doSubmit = useCallback(
    async (reason: "manual" | "timeup" | "violation") => {
      if (endedRef.current) return;
      endedRef.current = true;
      setSubmitting(true);

      try {
        const res = await fetch("/api/student/quiz/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers: answersRef.current, reason }),
        });
        const data = (await res.json()) as Partial<ResultData> & { error?: string };
        await exitFullscreen();
        if (!res.ok || data.score === undefined) {
          toast.error(data.error ?? "Could not submit the quiz");
          setResult({ score: 0, total: QUIZ_TOTAL, bestScore: data.bestScore ?? 0, attemptsUsed: data.attemptsUsed ?? attemptNumber, maxAttempts: MAX_ATTEMPTS, canRetake: false });
        } else {
          setResult({
            score: data.score,
            total: data.total ?? QUIZ_TOTAL,
            bestScore: data.bestScore ?? data.score,
            attemptsUsed: data.attemptsUsed ?? attemptNumber,
            maxAttempts: data.maxAttempts ?? MAX_ATTEMPTS,
            canRetake: Boolean(data.canRetake),
          });
        }
        setPhase("result");
      } catch {
        await exitFullscreen();
        toast.error("Network error while submitting");
        setResult({ score: 0, total: QUIZ_TOTAL, bestScore: 0, attemptsUsed: attemptNumber, maxAttempts: MAX_ATTEMPTS, canRetake: false });
        setPhase("result");
      } finally {
        setSubmitting(false);
      }
    },
    [attemptNumber],
  );

  // ── Anti-cheat violation (warn once → auto-submit on the 2nd) ──────────────
  const handleViolation = useCallback(() => {
    if (endedRef.current || phase !== "running") return;
    void fetch("/api/student/quiz/violation", { method: "POST" })
      .then((r) => r.json())
      .then((d: { violations?: number; forceSubmit?: boolean }) => {
        if (d.forceSubmit) {
          toast.error("Quiz auto-submitted due to repeated tab switching.");
          void doSubmit("violation");
        } else {
          setWarning(true);
          toast.warning(`Warning ${d.violations ?? 1}/${MAX_VIOLATIONS}: leaving again will auto-submit your quiz.`);
        }
      })
      .catch(() => undefined);
  }, [phase, doSubmit]);

  // ── Start / resume / retake ────────────────────────────────────────────────
  async function start() {
    setStarting(true);
    setAnswers({});
    setIndex(0);
    setWarning(false);
    endedRef.current = false;
    await enterFullscreen();

    try {
      const res = await fetch("/api/student/quiz/start", { method: "POST" });
      const data = (await res.json()) as {
        state?: "in_progress" | "submitted" | "exhausted";
        questions?: ClientQuestion[];
        remainingMs?: number;
        attemptNumber?: number;
        score?: number; total?: number; bestScore?: number | null;
        attemptsUsed?: number; maxAttempts?: number; canRetake?: boolean;
        error?: string;
      };
      if (!res.ok) {
        await exitFullscreen();
        toast.error(data.error ?? "Could not start the quiz");
        return;
      }
      if (data.state === "submitted" || data.state === "exhausted") {
        await exitFullscreen();
        endedRef.current = true;
        setResult({
          score: data.score ?? data.bestScore ?? 0,
          total: data.total ?? QUIZ_TOTAL,
          bestScore: data.bestScore ?? null,
          attemptsUsed: data.attemptsUsed ?? 0,
          maxAttempts: data.maxAttempts ?? MAX_ATTEMPTS,
          canRetake: Boolean(data.canRetake),
        });
        setPhase("result");
        return;
      }
      setQuestions(data.questions ?? []);
      setAttemptNumber(data.attemptNumber ?? 1);
      deadlineRef.current = Date.now() + (data.remainingMs ?? QUIZ_DURATION_MS);
      setRemaining(data.remainingMs ?? QUIZ_DURATION_MS);
      setPhase("running");
    } catch {
      await exitFullscreen();
      toast.error("Network error starting the quiz");
    } finally {
      setStarting(false);
    }
  }

  function retake() {
    setResult(null);
    setOverview((o) => (o ? { ...o, attemptsUsed: result?.attemptsUsed ?? o.attemptsUsed } : o));
    setPhase("intro");
    setAgreed(false);
  }

  async function requestSkip() {
    setRequestingSkip(true);
    try {
      const res = await fetch("/api/student/quiz/exemption", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) { toast.error(data.error ?? "Could not send the request"); return; }
      toast.success("Skip request sent for admin approval.");
      setOverview((o) => (o ? { ...o, exemptionStatus: "pending", canRequestSkip: false, canStart: false } : o));
      setPhase("skip_pending");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setRequestingSkip(false);
      setConfirmSkip(false);
    }
  }

  // ── Countdown + anti-cheat listeners (active only while running) ────────────
  useEffect(() => {
    if (phase !== "running") return;

    const tick = setInterval(() => {
      const left = deadlineRef.current - Date.now();
      setRemaining(left);
      if (left <= 0) { clearInterval(tick); void doSubmit("timeup"); }
    }, 250);

    const onHide = () => { if (document.hidden) handleViolation(); };
    const onFsChange = () => { if (!document.fullscreenElement) handleViolation(); };
    const onBlur = () => handleViolation();
    const prevent = (e: Event) => e.preventDefault();

    document.addEventListener("visibilitychange", onHide);
    document.addEventListener("fullscreenchange", onFsChange);
    window.addEventListener("blur", onBlur);
    document.addEventListener("contextmenu", prevent);
    document.addEventListener("copy", prevent);
    document.addEventListener("cut", prevent);
    document.addEventListener("paste", prevent);
    document.addEventListener("selectstart", prevent);

    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onHide);
      document.removeEventListener("fullscreenchange", onFsChange);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("contextmenu", prevent);
      document.removeEventListener("copy", prevent);
      document.removeEventListener("cut", prevent);
      document.removeEventListener("paste", prevent);
      document.removeEventListener("selectstart", prevent);
    };
  }, [phase, doSubmit, handleViolation]);

  // ── Render: loading ────────────────────────────────────────────────────────
  if (phase === "loading") {
    return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[--color-muted-foreground]" /></div>;
  }

  // ── Render: choice (quiz vs. skip) ─────────────────────────────────────────
  if (phase === "choice") {
    const quizOpen = overview?.quizOpen ?? true;
    return (
      <div className="mx-auto max-w-2xl space-y-4 animate-in fade-in duration-300">
        <div>
          <h2 className="text-lg font-bold text-[--color-foreground]">One last step — choose how to unlock your certificate</h2>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            You can take the OOP quiz, or skip it and unlock your certificate on your current grade.
            You can pick <span className="font-semibold text-[--color-foreground]">only one</span>.
          </p>
        </div>

        {overview && (
          <div className={cn("flex items-center gap-2 rounded-lg border px-4 py-2 text-xs",
            !quizOpen ? "border-rose-500/40 bg-rose-500/10 text-rose-200" : "border-[--color-border] bg-[--color-card] text-[--color-muted-foreground]")}>
            <Clock size={14} />
            {!quizOpen
              ? "The quiz period has ended — only the skip option is available."
              : <span><DeadlineCountdown iso={overview.quizDeadline} /> <span className="opacity-70">· 8 Jun, 11:59 PM PKT</span></span>}
          </div>
        )}

        {overview?.exemptionStatus === "rejected" && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            <AlertTriangle size={14} /> Your previous skip request was rejected — {quizOpen ? "take the quiz, or request a skip again." : "request a skip again."}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Take the quiz */}
          {quizOpen ? (
            <div className="flex flex-col rounded-2xl border border-[hsl(var(--primary)/0.35)] bg-gradient-to-br from-[hsl(var(--primary)/0.12)] to-transparent p-5">
              <Trophy className="mb-2 text-[hsl(var(--primary))]" size={22} />
              <h3 className="text-base font-bold text-[--color-foreground]">Take the quiz</h3>
              <ul className="mt-2 mb-4 flex-1 space-y-1.5 text-xs text-[--color-muted-foreground]">
                <li>• {QUIZ_TOTAL} questions · counts toward your final grade</li>
                <li>• Stay eligible for the Hall of Fame</li>
                <li>• Up to {MAX_ATTEMPTS} attempts — best score counts</li>
              </ul>
              <Button onClick={() => { setAgreed(false); setPhase("intro"); }} className="w-full">Choose the quiz</Button>
            </div>
          ) : (
            <div className="flex flex-col rounded-2xl border border-[--color-border] bg-[--color-card] p-5 opacity-70">
              <Clock className="mb-2 text-[--color-muted-foreground]" size={22} />
              <h3 className="text-base font-bold text-[--color-foreground]">Quiz closed</h3>
              <p className="mt-2 flex-1 text-xs text-[--color-muted-foreground]">
                The deadline (8 Jun, 11:59 PM PKT) has passed, so the quiz is no longer available.
                Request a skip to unlock your certificate on your present grade.
              </p>
            </div>
          )}

          {/* Skip the quiz */}
          <div className="flex flex-col rounded-2xl border border-[--color-border] bg-[--color-card] p-5">
            <FileCheck2 className="mb-2 text-[--color-muted-foreground]" size={22} />
            <h3 className="text-base font-bold text-[--color-foreground]">Skip & unlock on current grade</h3>
            <ul className="mt-2 mb-4 flex-1 space-y-1.5 text-xs text-[--color-muted-foreground]">
              <li>• Request the admin to unlock your certificate</li>
              <li>• Certificate uses your present grade (no quiz)</li>
              <li className="text-amber-300/90">• You&apos;ll be removed from the Hall of Fame</li>
            </ul>
            {confirmSkip ? (
              <div className="space-y-2">
                <p className="text-[11px] text-amber-200">This is final — you won&apos;t be able to take the quiz afterward.</p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setConfirmSkip(false)} className="flex-1" disabled={requestingSkip}>Cancel</Button>
                  <Button onClick={requestSkip} disabled={requestingSkip} className="flex-1 gap-2">
                    {requestingSkip ? <Loader2 size={15} className="animate-spin" /> : null} Confirm
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setConfirmSkip(true)} className="w-full">Request to skip</Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── Render: skip pending ───────────────────────────────────────────────────
  if (phase === "skip_pending") {
    return (
      <div className="mx-auto max-w-xl space-y-5 text-center animate-in fade-in duration-300">
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/12 to-transparent p-8">
          <Hourglass size={36} className="mx-auto mb-3 text-amber-400" />
          <h2 className="text-lg font-bold text-[--color-foreground]">Skip request pending</h2>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            Waiting for an admin to approve. Once approved, your certificate unlocks on your present
            grade. You&apos;ve been removed from the Hall of Fame for choosing this option.
          </p>
        </div>
        <Button onClick={onDone} className="w-full">Back to see-off</Button>
      </div>
    );
  }

  // ── Render: skip approved ──────────────────────────────────────────────────
  if (phase === "skip_approved") {
    return (
      <div className="mx-auto max-w-xl space-y-5 text-center animate-in fade-in duration-300">
        <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/12 to-transparent p-8">
          <CheckCircle2 size={36} className="mx-auto mb-3 text-emerald-400" />
          <h2 className="text-lg font-bold text-[--color-foreground]">Quiz skipped — certificate unlocked</h2>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            Your certificate is unlocked on your present grade. You opted out of the Hall of Fame
            by skipping the quiz.
          </p>
        </div>
        <Button onClick={onDone} className="w-full">Back to see-off</Button>
      </div>
    );
  }

  // ── Render: intro ──────────────────────────────────────────────────────────
  if (phase === "intro") {
    const used = overview?.attemptsUsed ?? 0;
    const left = MAX_ATTEMPTS - used;
    const exhausted = !(overview?.canStart ?? true);
    const nextAttempt = used + 1;
    const minutes = Math.round(QUIZ_DURATION_MS / 60000);

    return (
      <div className="mx-auto max-w-xl space-y-5 animate-in fade-in duration-300">
        {overview?.canRequestSkip && (
          <button onClick={() => setPhase("choice")}
            className="flex items-center gap-1 text-xs text-[--color-muted-foreground] transition-colors hover:text-[--color-foreground]">
            <ChevronLeft size={14} /> Choose a different option
          </button>
        )}
        {overview?.quizOpen && (
          <div className="flex items-center gap-2 rounded-lg border border-[--color-border] bg-[--color-card] px-4 py-2 text-xs text-[--color-muted-foreground]">
            <Clock size={14} /> <DeadlineCountdown iso={overview.quizDeadline} /> <span className="opacity-70">· 8 Jun, 11:59 PM PKT</span>
          </div>
        )}
        <div className="rounded-2xl border border-[hsl(var(--primary)/0.35)] bg-gradient-to-br from-[hsl(var(--primary)/0.12)] to-transparent p-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="text-[hsl(var(--primary))]" size={22} />
            <h2 className="text-lg font-bold text-[--color-foreground]">OOP Final Quiz</h2>
          </div>

          {(used > 0 || overview?.bestScore != null) && (
            <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
              {overview?.bestScore != null && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-300">
                  Best so far: {overview.bestScore}/{overview.total}
                </span>
              )}
              <span className="rounded-full border border-[--color-border] px-2.5 py-1 text-[--color-muted-foreground]">
                Attempts used: {used}/{MAX_ATTEMPTS}
              </span>
            </div>
          )}

          <p className="mb-4 text-sm text-[--color-muted-foreground]">
            {QUIZ_TOTAL} multiple-choice questions covering the whole OOP course. Completing
            this quiz is <span className="font-semibold text-[--color-foreground]">compulsory to unlock your certificate</span>,
            and it has a heavy impact on your final LabTrack grade — read the rules before you begin.
          </p>
          <ul className="space-y-2 text-sm text-[--color-foreground]">
            {[
              `Up to ${MAX_ATTEMPTS} attempts — your BEST score is the one that counts.`,
              `Each attempt uses a different set of ${QUIZ_TOTAL} questions.`,
              `A single ${minutes}-minute timer per attempt; it auto-submits at 0.`,
              `One question at a time — Next moves forward and you cannot go back.`,
              `Runs in fullscreen. Switching tabs / leaving fullscreen warns once, then auto-submits.`,
              `Copy, paste and right-click are disabled during the quiz.`,
            ].map((r) => (
              <li key={r} className="flex items-start gap-2">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[hsl(var(--primary))]" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-1.5 rounded-lg border border-[--color-border] bg-[--color-card] px-3 py-2 text-[11px] text-[--color-muted-foreground]">
            <Info size={13} className="mt-0.5 shrink-0" /> {LABTRACK_GRADE_NOTE}
          </p>
        </div>

        {exhausted ? (
          <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-5 text-center">
            <CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-400" />
            <p className="text-sm font-medium text-[--color-foreground]">You&apos;ve used all {MAX_ATTEMPTS} attempts.</p>
            <p className="mt-1 text-xs text-[--color-muted-foreground]">
              Your best score ({overview?.bestScore ?? 0}/{overview?.total ?? QUIZ_TOTAL}) counts toward your grade.
            </p>
          </div>
        ) : (
          <>
            <label className="flex items-start gap-3 rounded-xl border border-[--color-border] bg-[--color-card] p-4 text-sm text-[--color-foreground]">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" />
              I understand the rules and I&apos;m ready to start now.
            </label>
            <Button onClick={start} disabled={!agreed || starting} className="w-full gap-2">
              {starting ? <Loader2 size={16} className="animate-spin" /> : <Maximize2 size={16} />}
              {overview?.hasInProgress ? "Resume Quiz in Fullscreen" : `Start Attempt ${nextAttempt} of ${MAX_ATTEMPTS} (${left} left)`}
            </Button>
          </>
        )}
      </div>
    );
  }

  // ── Render: result ─────────────────────────────────────────────────────────
  if (phase === "result") {
    const score = result?.score ?? 0;
    const total = result?.total ?? QUIZ_TOTAL;
    const best = result?.bestScore ?? score;
    const pct = total > 0 ? Math.round((score / total) * 100) : 0;
    const canRetake = Boolean(result?.canRetake);
    const left = (result?.maxAttempts ?? MAX_ATTEMPTS) - (result?.attemptsUsed ?? 0);

    return (
      <div className="mx-auto max-w-xl space-y-5 text-center animate-in fade-in zoom-in-95 duration-300">
        <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/12 to-transparent p-8">
          <CheckCircle2 size={40} className="mx-auto mb-3 text-emerald-400" />
          <h2 className="text-xl font-bold text-[--color-foreground]">Attempt submitted</h2>
          <div className="mt-5 flex items-baseline justify-center gap-1">
            <span className="text-5xl font-extrabold tabular-nums text-[--color-foreground]">{score}</span>
            <span className="text-xl font-semibold text-[--color-muted-foreground]">/ {total}</span>
          </div>
          <p className="mt-1 text-sm font-medium text-emerald-300">{pct}%</p>
          <p className="mt-3 text-sm text-[--color-foreground]">
            Best score: <span className="font-bold">{best}/{total}</span> — this is what counts toward your grade.
          </p>
          {canRetake && (
            <p className="mt-1 text-xs text-[--color-muted-foreground]">
              You have {left} attempt{left === 1 ? "" : "s"} left. A retake uses a different question set.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          {canRetake && (
            <Button variant="outline" onClick={retake} className="flex-1 gap-2">
              <RotateCcw size={16} /> Retake to improve
            </Button>
          )}
          <Button onClick={onDone} className="flex-1">Back to see-off</Button>
        </div>
      </div>
    );
  }

  // ── Render: running (full-screen immersive overlay) ────────────────────────
  const q = questions[index];
  const isLast = index === questions.length - 1;
  const answeredCurrent = q ? Boolean(answers[q.id]) : false;
  const low = remaining <= 60_000;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[hsl(222_47%_8%)] text-[--color-foreground] select-none">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <span className="text-sm font-semibold">OOP Final Quiz · Attempt {attemptNumber}/{MAX_ATTEMPTS}</span>
        <span className="text-xs text-[--color-muted-foreground]">Question {index + 1} of {questions.length}</span>
        <span className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold tabular-nums",
          low ? "bg-rose-500/20 text-rose-300" : "bg-white/10 text-[--color-foreground]")}>
          <Clock size={14} /> {fmt(remaining)}
        </span>
      </div>

      <div className="h-1 w-full bg-white/10">
        <div className="h-full bg-[hsl(var(--primary))] transition-all"
          style={{ width: `${questions.length ? ((index + 1) / questions.length) * 100 : 0}%` }} />
      </div>

      {warning && (
        <div className="flex items-center gap-2 bg-amber-500/15 px-5 py-2 text-xs text-amber-200">
          <AlertTriangle size={14} /> Warning: leaving the quiz again will auto-submit it.
        </div>
      )}

      <div className="flex flex-1 items-center justify-center overflow-y-auto px-5 py-6">
        {q && (
          <div className="w-full max-w-2xl">
            <p className="mb-6 text-lg font-semibold leading-relaxed">{q.question}</p>
            <div className="space-y-3">
              {q.options.map((opt) => {
                const selected = answers[q.id] === opt.id;
                return (
                  <button key={opt.id} type="button"
                    onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt.id }))}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition-colors",
                      selected ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)]"
                        : "border-white/15 bg-white/[0.03] hover:bg-white/[0.07]",
                    )}>
                    <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-bold",
                      selected ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-white" : "border-white/30")}>
                      {selected ? "✓" : ""}
                    </span>
                    {opt.text}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-white/10 px-5 py-4">
        <span className="text-xs text-[--color-muted-foreground]">
          {answeredCurrent ? "Answer selected" : "Select an answer to continue"}
        </span>
        {isLast ? (
          <Button onClick={() => doSubmit("manual")} disabled={submitting} className="gap-2">
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            Submit Quiz
          </Button>
        ) : (
          <Button onClick={() => setIndex((i) => Math.min(i + 1, questions.length - 1))}
            disabled={!answeredCurrent} className="gap-2">
            Next <ArrowRight size={16} />
          </Button>
        )}
      </div>
    </div>
  );
}
