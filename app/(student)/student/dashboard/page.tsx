"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatSkeleton, CardSkeleton } from "@/components/ui/skeleton";
import {
  TrendingUp, Brain, Quote, Lightbulb,
  RefreshCw, ChevronRight, CheckCircle2, XCircle, AlertTriangle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Confetti from "react-confetti";

// ── Types ─────────────────────────────────────────────────────────────────────

type Task = {
  id:       string;
  title:    string;
  deadline: string | null;
  status:   string;
  score:    number | null;
};

type AttendanceRecord = {
  id:          string;
  status:      string;
  lab_session: { session_date: string; session_number: number };
};

type GradeData = {
  taskPct:       number;
  attendancePct: number;
  overallPct:    number;
  letter:        string;
  scoredTasks:   number;
  totalTasks:    number;
  totalSessions: number;
};

type GradeResponse = {
  visible:         boolean;
  showPercentage:  boolean;
  showLetterGrade: boolean;
  grade:           GradeData | null;
};

type QuizQuestion = {
  question:          string;
  correct_answer:    string;
  incorrect_answers: string[];
};

// ── Utilities ─────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function optionStyle(
  opt: string,
  selected: string | null,
  correct: string,
): React.CSSProperties {
  if (!selected) return {
    backgroundColor: "hsl(220,16%,16%)",
    borderColor:     "hsl(220,16%,23%)",
    color:           "hsl(215,20%,75%)",
    cursor:          "pointer",
  };
  if (opt === correct) return {
    backgroundColor: "hsl(152,40%,14%)",
    borderColor:     "hsl(152,60%,36%)",
    color:           "hsl(152,60%,65%)",
    cursor:          "default",
  };
  if (opt === selected) return {
    backgroundColor: "hsl(0,40%,14%)",
    borderColor:     "hsl(0,60%,36%)",
    color:           "hsl(0,72%,65%)",
    cursor:          "default",
  };
  return {
    backgroundColor: "hsl(220,16%,13%)",
    borderColor:     "hsl(220,16%,18%)",
    color:           "hsl(220,10%,40%)",
    cursor:          "default",
  };
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

/** Animates a number from 0 → target with ease-out cubic over `duration` ms. */
function useCountUp(target: number, duration = 1200, enabled = true) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!enabled) { setValue(target); return; }
    const start = performance.now();
    let raf: number;
    function step(now: number) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(eased * target * 10) / 10);
      if (p < 1) raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, enabled]);
  return value;
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function StudentDashboardPage() {
  const [tasks,      setTasks]      = useState<Task[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [gradeInfo,  setGradeInfo]  = useState<GradeResponse | null>(null);
  const [loading,    setLoading]    = useState(true);

  // Confetti state
  const [showConfetti, setShowConfetti] = useState(false);
  const [winW,         setWinW]         = useState(0);
  const [winH,         setWinH]         = useState(0);
  const confettiFired = useRef(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/student/tasks").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      }),
      fetch("/api/student/attendance").then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ records?: AttendanceRecord[] }>;
      }),
      fetch("/api/student/grade").then(async (r) => {
        if (!r.ok) return null;
        return r.json() as Promise<GradeResponse>;
      }),
    ])
      .then(([t, a, g]) => {
        setTasks(t.tasks ?? []);
        setAttendance(a.records ?? []);
        if (g) setGradeInfo(g);
      })
      .catch(() => toast.error("Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  // Fire confetti once when grade A is confirmed
  useEffect(() => {
    if (gradeInfo?.grade?.letter === "A" && !confettiFired.current) {
      confettiFired.current = true;
      setWinW(window.innerWidth);
      setWinH(window.innerHeight);
      setShowConfetti(true);
    }
  }, [gradeInfo]);

  const totalSessions  = attendance.length;
  const presentCount   = attendance.filter((r) => r.status === "PRESENT" || r.status === "LATE").length;
  const attendancePct  = totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;
  const pendingTasks   = tasks.filter((t) => t.status === "PENDING").length;
  const completedTasks = tasks.filter((t) => t.status === "COMPLETE").length;

  // Deadline within 24 h
  const urgentTasks = tasks.filter((t) => {
    if (t.status !== "PENDING" || !t.deadline) return false;
    const diff = new Date(t.deadline).getTime() - Date.now();
    return diff > 0 && diff < 24 * 60 * 60 * 1000;
  });

  if (loading)
    return (
      <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
        <div className="h-8 w-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <StatSkeleton count={3} />
        <CardSkeleton rows={5} />
      </div>
    );

  return (
    <div className="space-y-6 max-w-4xl">

      {/* ── Confetti burst (grade A only) ── */}
      {showConfetti && (
        <Confetti
          width={winW}
          height={winH}
          recycle={false}
          numberOfPieces={380}
          gravity={0.18}
          tweenDuration={5000}
          onConfettiComplete={() => setShowConfetti(false)}
          style={{ position: "fixed", top: 0, left: 0, zIndex: 9999, pointerEvents: "none" }}
        />
      )}

      {/* Title */}
      <div>
        <h1 className="text-2xl font-bold text-[--color-foreground]">Dashboard</h1>
        <p className="text-sm text-[--color-muted-foreground] mt-1">Your lab overview</p>
      </div>

      {/* ── Deadline today banner ── */}
      <AnimatePresence>
        {urgentTasks.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="flex items-start gap-3 rounded-lg border border-[hsl(0,72%,38%)] bg-[hsl(0,40%,11%)] px-4 py-3"
          >
            <AlertTriangle
              size={15}
              className="mt-0.5 shrink-0 text-[hsl(0,72%,65%)] animate-pulse"
            />
            <div>
              <p className="text-sm font-semibold text-[hsl(0,72%,65%)]">
                {urgentTasks.length === 1
                  ? "Task deadline within 24 hours!"
                  : `${urgentTasks.length} task deadlines within 24 hours!`}
              </p>
              <p className="text-xs text-[hsl(0,72%,50%)] mt-0.5 leading-snug">
                {urgentTasks.map((t) => t.title).join(" · ")}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <StatCard label="Tasks Assigned"  value={tasks.length} />
        <StatCard
          label="Tasks Pending"
          value={pendingTasks}
          color="text-yellow-600"
          glowColor={pendingTasks > 0 ? "hsl(38,92%,55%)" : undefined}
        />
        <StatCard
          label="Tasks Completed"
          value={completedTasks}
          color="text-green-600"
          glowColor={completedTasks > 0 ? "hsl(152,60%,50%)" : undefined}
        />
        <StatCard label="Sessions" value={totalSessions} />
        {attendancePct !== null && (
          <StatCard
            label="Attendance"
            value={`${attendancePct}%`}
            color={attendancePct >= 75 ? "text-green-600" : "text-red-600"}
            glowColor={attendancePct >= 75 ? "hsl(152,60%,50%)" : "hsl(0,72%,55%)"}
          />
        )}
      </div>

      {/* ── Locked grade card ── */}
      {gradeInfo?.visible && !gradeInfo.showPercentage && !gradeInfo.showLetterGrade && (
        <Card className="relative overflow-hidden">
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm text-[--color-muted-foreground] font-medium uppercase tracking-wide">
              Lab Grade
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="flex items-center justify-between gap-4 select-none pointer-events-none">
              <div className="flex items-baseline gap-3 blur-sm opacity-40">
                <span className="text-3xl font-bold">—%</span>
                <span className="text-2xl font-bold text-[--color-muted-foreground]">—</span>
              </div>
              <div className="text-right text-xs text-[--color-muted-foreground]/40 space-y-0.5 blur-sm">
                <div>Tasks: —%</div>
                <div>Attendance: —%</div>
              </div>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-[hsl(220_16%_20%)] overflow-hidden blur-sm opacity-40">
              <div className="h-full w-1/2 rounded-full bg-[hsl(220_16%_40%)]" />
            </div>
            <p className="mt-3 text-center text-xs text-[--color-muted-foreground]">
              Grade details are currently hidden by your instructor.
            </p>
          </CardContent>
        </Card>
      )}

      {/* ── Triple-Ring Grade Chart ── */}
      {gradeInfo?.visible && gradeInfo.grade && (
        <RingGrade
          g={gradeInfo.grade}
          showPercentage={gradeInfo.showPercentage}
          showLetterGrade={gradeInfo.showLetterGrade}
        />
      )}

      {/* ── Grade Target Calculator ── */}
      {gradeInfo?.visible && gradeInfo.grade && gradeInfo.grade.letter !== "A" && (
        <GradeTargetCard g={gradeInfo.grade} />
      )}

      {/* ── Daily CS Quiz ── */}
      <DailyQuizCard />

      {/* ── Quote + Advice ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <QuoteCard />
        <AdviceCard />
      </div>
    </div>
  );
}

// ── Triple-Ring Grade Chart ────────────────────────────────────────────────────

const RINGS = [
  { r: 52, sw: 7,   label: "Overall",    colorFill: "hsl(221,83%,65%)",  colorBg: "hsl(220,16%,18%)" },
  { r: 40, sw: 6.5, label: "Tasks",      colorFill: "hsl(152,60%,50%)",  colorBg: "hsl(220,16%,18%)" },
  { r: 28, sw: 6,   label: "Attendance", colorFill: "hsl(38,92%,55%)",   colorBg: "hsl(220,16%,18%)" },
] as const;

function RingGrade({
  g,
  showPercentage,
  showLetterGrade,
}: {
  g: GradeData;
  showPercentage: boolean;
  showLetterGrade: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 80);
    return () => clearTimeout(t);
  }, []);

  const overallCount = useCountUp(g.overallPct,    1200, mounted);
  const taskCount    = useCountUp(g.taskPct,        1100, mounted);
  const attendCount  = useCountUp(g.attendancePct,  1000, mounted);

  const pcts   = [g.overallPct, g.taskPct, g.attendancePct];
  const counts = [overallCount, taskCount, attendCount];

  const letterColor =
    g.letter === "A" ? "hsl(152,60%,60%)" :
    g.letter === "B" ? "hsl(200,80%,65%)" :
    g.letter === "C" ? "hsl(38,92%,68%)"  :
    g.letter === "D" ? "hsl(25,85%,65%)"  :
                       "hsl(0,72%,70%)";

  return (
    <Card>
      <CardHeader className="pb-1 pt-4">
        <CardTitle className="text-sm text-[--color-muted-foreground] font-medium uppercase tracking-wide">
          Lab Grade
        </CardTitle>
      </CardHeader>
      <CardContent className="pb-5">
        <div className="flex flex-col sm:flex-row items-center gap-6">
          {/* SVG rings */}
          <div className="relative shrink-0">
            <svg width="140" height="140" viewBox="0 0 120 120">
              {RINGS.map(({ r, sw, colorFill, colorBg }, i) => {
                const circ   = 2 * Math.PI * r;
                const offset = mounted ? circ * (1 - Math.min(pcts[i]!, 100) / 100) : circ;
                return (
                  <g key={i}>
                    <circle cx="60" cy="60" r={r} fill="none" stroke={colorBg} strokeWidth={sw} />
                    <circle
                      cx="60" cy="60" r={r}
                      fill="none"
                      stroke={colorFill}
                      strokeWidth={sw}
                      strokeLinecap="round"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                      transform="rotate(-90 60 60)"
                      style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.4,0,0.2,1)" }}
                    />
                  </g>
                );
              })}
              <text x="60" y="60" textAnchor="middle" dominantBaseline="middle">
                {showLetterGrade && (
                  <tspan x="60" dy={showPercentage ? "-8" : "0"} fontSize="20" fontWeight="700" fill={letterColor}>
                    {g.letter}
                  </tspan>
                )}
                {showPercentage && (
                  <tspan
                    x="60" dy={showLetterGrade ? "16" : "0"}
                    fontSize={showLetterGrade ? "10" : "16"}
                    fontWeight="600"
                    fill="hsl(215,20%,75%)"
                  >
                    {overallCount.toFixed(overallCount % 1 === 0 ? 0 : 1)}%
                  </tspan>
                )}
              </text>
            </svg>
          </div>

          {/* Legend */}
          <div className="flex-1 w-full space-y-3">
            {RINGS.map(({ label, colorFill }, i) => (
              <div key={i} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-[--color-muted-foreground]">
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: colorFill }} />
                    {label}
                  </span>
                  <span className="font-semibold tabular-nums" style={{ color: colorFill }}>
                    {counts[i]!.toFixed(counts[i]! % 1 === 0 ? 0 : 1)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      background: colorFill,
                      width:      `${mounted ? Math.min(pcts[i]!, 100) : 0}%`,
                      transition: "width 1.2s cubic-bezier(0.4,0,0.2,1)",
                    }}
                  />
                </div>
              </div>
            ))}
            <p className="text-[10px] text-[--color-muted-foreground] pt-1">
              {g.scoredTasks}/{g.totalTasks} tasks scored · {g.totalSessions} sessions
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Grade Target Calculator ────────────────────────────────────────────────────

const NEXT_THRESHOLD: Record<string, number> = { F: 60, D: 70, C: 80, B: 90 };
const NEXT_GRADE:     Record<string, string>  = { F: "D", D: "C", C: "B", B: "A" };

function GradeTargetCard({ g }: { g: GradeData }) {
  const unscoredTasks = g.totalTasks - g.scoredTasks;
  if (unscoredTasks === 0 || g.totalTasks === 0) return null;

  const threshold = NEXT_THRESHOLD[g.letter];
  const nextGrade = NEXT_GRADE[g.letter];
  if (!threshold || !nextGrade) return null;

  const targetTaskPct    = (threshold - g.attendancePct * 0.4) / 0.6;
  const currentTaskTotal = (g.taskPct / 100) * g.totalTasks * 5;
  const neededTotal      = (targetTaskPct / 100) * g.totalTasks * 5;
  const neededPerTask    = (neededTotal - currentTaskTotal) / unscoredTasks;

  const alreadyAchieved = neededPerTask <= 0;
  const impossible      = neededPerTask > 5;

  const nextGradeColor =
    nextGrade === "A" ? "text-[hsl(152,60%,60%)]" :
    nextGrade === "B" ? "text-[hsl(200,80%,65%)]" :
    nextGrade === "C" ? "text-[hsl(38,92%,68%)]"  :
                        "text-[hsl(25,85%,65%)]";

  return (
    <Card className="border-[hsl(221,83%,40%/0.3)] bg-[hsl(221,30%,13%)]">
      <CardContent className="pt-4 pb-4">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0 rounded-lg bg-[hsl(221,83%,25%/0.5)] p-2">
            <TrendingUp size={16} className="text-[hsl(221,83%,70%)]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-[--color-muted-foreground] uppercase tracking-wide font-medium mb-0.5">
              Grade Target
            </p>
            {alreadyAchieved ? (
              <p className="text-sm font-medium">
                You already qualify for{" "}
                <span className={`font-bold ${nextGradeColor}`}>{nextGrade}</span> — keep it up!
              </p>
            ) : impossible ? (
              <p className="text-sm text-[--color-muted-foreground]">
                Grade <span className={`font-bold ${nextGradeColor}`}>{nextGrade}</span> is not
                reachable with the remaining {unscoredTasks} task{unscoredTasks !== 1 ? "s" : ""}.
              </p>
            ) : (
              <p className="text-sm font-medium">
                Score avg{" "}
                <span className="font-bold text-[hsl(221,83%,72%)]">{neededPerTask.toFixed(1)}/5</span>
                {" "}on {unscoredTasks} remaining task{unscoredTasks !== 1 ? "s" : ""} to reach{" "}
                <span className={`font-bold ${nextGradeColor}`}>{nextGrade}</span>
              </p>
            )}
            <p className="text-[11px] text-[--color-muted-foreground] mt-0.5">
              Currently <span className="font-semibold text-[--color-foreground]">{g.letter}</span>
              {" · "}{g.overallPct}% overall
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Daily CS Quiz ─────────────────────────────────────────────────────────────

const OPTION_LABELS = ["A", "B", "C", "D"] as const;

function DailyQuizCard() {
  const [q,        setQ]        = useState<QuizQuestion | null>(null);
  const [options,  setOptions]  = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [failed,   setFailed]   = useState(false);
  const [score,    setScore]    = useState({ correct: 0, total: 0 });

  async function fetchQ() {
    setLoading(true);
    setSelected(null);
    setFailed(false);
    try {
      const r = await fetch(
        "https://opentdb.com/api.php?amount=1&category=18&type=multiple&encode=url3986",
        { cache: "no-store" },
      );
      if (!r.ok) throw new Error();
      const data = await r.json() as {
        response_code: number;
        results: { question: string; correct_answer: string; incorrect_answers: string[] }[];
      };
      if (data.response_code === 0 && data.results[0]) {
        const item = data.results[0];
        const decoded: QuizQuestion = {
          question:          decodeURIComponent(item.question),
          correct_answer:    decodeURIComponent(item.correct_answer),
          incorrect_answers: item.incorrect_answers.map(decodeURIComponent),
        };
        setQ(decoded);
        setOptions(shuffle([decoded.correct_answer, ...decoded.incorrect_answers]));
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void fetchQ(); }, []);

  function handleSelect(opt: string) {
    if (selected || !q) return;
    setSelected(opt);
    setScore((s) => ({
      correct: opt === q.correct_answer ? s.correct + 1 : s.correct,
      total:   s.total + 1,
    }));
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
    >
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 pt-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
              <Brain size={15} className="text-[hsl(258,70%,72%)]" />
              Daily CS Quiz
            </CardTitle>
            <AnimatePresence>
              {score.total > 0 && (
                <motion.span
                  key={score.total}
                  initial={{ opacity: 0, scale: 0.75 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 400, damping: 20 }}
                  className="text-xs font-mono font-semibold tabular-nums text-[hsl(152,60%,55%)]"
                >
                  {score.correct}/{score.total} correct
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </CardHeader>

        <CardContent className="pb-5">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="quiz-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="space-y-3"
              >
                <div className="h-3.5 w-5/6 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
                <div className="h-3.5 w-3/5 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-10 rounded-lg bg-[hsl(220_16%_15%)] animate-pulse" />
                  ))}
                </div>
              </motion.div>
            ) : failed ? (
              <motion.div
                key="quiz-failed"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center gap-3 py-6 text-center"
              >
                <p className="text-sm text-[--color-muted-foreground]">
                  Couldn&apos;t load a question right now.
                </p>
                <button
                  onClick={fetchQ}
                  className="flex items-center gap-1.5 text-xs text-[hsl(258,70%,72%)] hover:underline"
                >
                  <RefreshCw size={12} /> Try again
                </button>
              </motion.div>
            ) : q ? (
              <motion.div
                key={q.question}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                <p className="text-sm font-medium leading-relaxed text-[--color-foreground]">
                  {q.question}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {options.map((opt, i) => (
                    <motion.button
                      key={opt}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.07, duration: 0.22, ease: "easeOut" }}
                      whileHover={!selected ? { scale: 1.025 } : {}}
                      whileTap={!selected ? { scale: 0.975 } : {}}
                      onClick={() => handleSelect(opt)}
                      className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors duration-300"
                      style={optionStyle(opt, selected, q.correct_answer)}
                    >
                      <span className="shrink-0 flex h-5 w-5 items-center justify-center rounded-full border border-current text-[10px] font-bold opacity-60">
                        {OPTION_LABELS[i]}
                      </span>
                      <span className="flex-1 leading-snug">{opt}</span>
                      {selected && opt === q.correct_answer && (
                        <CheckCircle2 size={13} className="shrink-0 text-[hsl(152,60%,55%)]" />
                      )}
                      {selected && opt === selected && opt !== q.correct_answer && (
                        <XCircle size={13} className="shrink-0 text-[hsl(0,72%,60%)]" />
                      )}
                    </motion.button>
                  ))}
                </div>

                {selected && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex justify-end pt-1"
                  >
                    <button
                      onClick={fetchQ}
                      className="flex items-center gap-1.5 text-xs font-medium text-[hsl(258,70%,72%)] hover:text-[hsl(258,70%,84%)] transition-colors"
                    >
                      Next question <ChevronRight size={13} />
                    </button>
                  </motion.div>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Quote Card (static curated list — no API needed) ─────────────────────────

const QUOTES = [
  // Programming wisdom
  { q: "Any fool can write code that a computer can understand. Good programmers write code that humans can understand.", a: "Martin Fowler" },
  { q: "First, solve the problem. Then, write the code.", a: "John Johnson" },
  { q: "Code is like humor. When you have to explain it, it's bad.", a: "Cory House" },
  { q: "Fix the cause, not the symptom.", a: "Steve Maguire" },
  { q: "Make it work, make it right, make it fast.", a: "Kent Beck" },
  { q: "Truth can only be found in one place: the code.", a: "Robert C. Martin" },
  { q: "Simplicity is the soul of efficiency.", a: "Austin Freeman" },
  { q: "The best code is no code at all.", a: "Jeff Atwood" },
  { q: "Before software can be reusable it first has to be usable.", a: "Ralph Johnson" },
  { q: "The function of good software is to make the complex appear to be simple.", a: "Grady Booch" },
  { q: "Measuring programming progress by lines of code is like measuring aircraft building progress by weight.", a: "Bill Gates" },
  { q: "Programs must be written for people to read, and only incidentally for machines to execute.", a: "Harold Abelson" },
  { q: "Debugging is twice as hard as writing the code in the first place. Therefore, if you write the code as cleverly as possible, you are, by definition, not smart enough to debug it.", a: "Brian Kernighan" },
  { q: "Optimism is an occupational hazard of programming; feedback is the treatment.", a: "Kent Beck" },
  { q: "The most disastrous thing that you can ever learn is your first programming language.", a: "Alan Kay" },
  // Learning & education
  { q: "Education is not the learning of facts, but the training of the mind to think.", a: "Albert Einstein" },
  { q: "The capacity to learn is a gift; the ability to learn is a skill; the willingness to learn is a choice.", a: "Brian Herbert" },
  { q: "Tell me and I forget. Teach me and I remember. Involve me and I learn.", a: "Benjamin Franklin" },
  { q: "Live as if you were to die tomorrow. Learn as if you were to live forever.", a: "Mahatma Gandhi" },
  { q: "The beautiful thing about learning is that no one can take it away from you.", a: "B.B. King" },
  { q: "Learning never exhausts the mind.", a: "Leonardo da Vinci" },
  { q: "An investment in knowledge pays the best interest.", a: "Benjamin Franklin" },
  { q: "The more that you read, the more things you will know. The more that you learn, the more places you'll go.", a: "Dr. Seuss" },
  // Technology & innovation
  { q: "Technology is best when it brings people together.", a: "Matt Mullenweg" },
  { q: "Innovation distinguishes between a leader and a follower.", a: "Steve Jobs" },
  { q: "The people who are crazy enough to think they can change the world are the ones who do.", a: "Steve Jobs" },
  { q: "The Internet is becoming the town square for the global village of tomorrow.", a: "Bill Gates" },
  { q: "We can only see a short distance ahead, but we can see plenty there that needs to be done.", a: "Alan Turing" },
  { q: "Computers are good at following instructions, but not at reading your mind.", a: "Donald Knuth" },
  // Motivation & perseverance
  { q: "It does not matter how slowly you go as long as you do not stop.", a: "Confucius" },
  { q: "Success is not final, failure is not fatal: it is the courage to continue that counts.", a: "Winston Churchill" },
  { q: "The secret of getting ahead is getting started.", a: "Mark Twain" },
  { q: "Don't watch the clock; do what it does. Keep going.", a: "Sam Levenson" },
  { q: "Believe you can and you're halfway there.", a: "Theodore Roosevelt" },
  { q: "Start where you are. Use what you have. Do what you can.", a: "Arthur Ashe" },
  { q: "Strive not to be a success, but rather to be of value.", a: "Albert Einstein" },
  { q: "The only way to do great work is to love what you do.", a: "Steve Jobs" },
  { q: "Whether you think you can or you think you can't, you're right.", a: "Henry Ford" },
  { q: "Opportunities don't happen. You create them.", a: "Chris Grosser" },
  { q: "Hard work beats talent when talent doesn't work hard.", a: "Tim Notke" },
] as const;

function QuoteCard() {
  const [quote,  setQuote]  = useState(() => QUOTES[Math.floor(Math.random() * QUOTES.length)]!);
  const [rotDeg, setRotDeg] = useState(0);

  function nextQuote() {
    setRotDeg((d) => d + 360);
    setQuote((current) => {
      const others = QUOTES.filter((q) => q !== current);
      return others[Math.floor(Math.random() * others.length)]!;
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.08, ease: [0.4, 0, 0.2, 1] }}
      className="h-full"
    >
      <Card className="h-full">
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
              <Quote size={14} className="text-[hsl(38,92%,60%)]" />
              Quote
            </CardTitle>
            <button
              onClick={nextQuote}
              className="rounded p-1 text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors"
              aria-label="Next quote"
            >
              <motion.span
                animate={{ rotate: rotDeg }}
                transition={{ duration: 0.55, ease: "easeInOut" }}
                style={{ display: "inline-flex" }}
              >
                <RefreshCw size={13} />
              </motion.span>
            </button>
          </div>
        </CardHeader>

        <CardContent className="pb-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={quote.q}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.28 }}
            >
              <p className="text-sm leading-relaxed text-[--color-foreground]">
                <span className="text-[hsl(38,92%,55%)] font-serif text-base mr-0.5">&ldquo;</span>
                {quote.q}
                <span className="text-[hsl(38,92%,55%)] font-serif text-base ml-0.5">&rdquo;</span>
              </p>
              <p className="mt-2 text-xs font-medium text-[hsl(38,92%,55%)]">
                — {quote.a}
              </p>
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Advice Card ────────────────────────────────────────────────────────────────

function AdviceCard() {
  const [advice,  setAdvice]  = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [rotDeg,  setRotDeg]  = useState(0);

  async function fetchAdvice() {
    setLoading(true);
    setRotDeg((d) => d + 360);
    try {
      const r = await fetch("https://api.adviceslip.com/advice", { cache: "no-store" });
      const d = await r.json() as { slip: { advice: string } };
      setAdvice(d.slip?.advice ?? null);
    } catch {
      // silently
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void fetchAdvice(); }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.16, ease: [0.4, 0, 0.2, 1] }}
      className="h-full"
    >
      <Card className="h-full">
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
              <Lightbulb size={14} className="text-[hsl(185,70%,55%)]" />
              Advice
            </CardTitle>
            <button
              onClick={fetchAdvice}
              disabled={loading}
              className="rounded p-1 text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors disabled:opacity-40"
              aria-label="Refresh advice"
            >
              <motion.span
                animate={{ rotate: rotDeg }}
                transition={{ duration: 0.55, ease: "easeInOut" }}
                style={{ display: "inline-flex" }}
              >
                <RefreshCw size={13} />
              </motion.span>
            </button>
          </div>
        </CardHeader>

        <CardContent className="pb-5">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="advice-loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="space-y-2"
              >
                <div className="h-3 w-full rounded bg-[hsl(220_16%_18%)] animate-pulse" />
                <div className="h-3 w-4/5 rounded bg-[hsl(220_16%_18%)] animate-pulse" />
              </motion.div>
            ) : advice ? (
              <motion.p
                key={advice}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28 }}
                className="text-sm leading-relaxed text-[--color-foreground]"
              >
                {advice}
              </motion.p>
            ) : (
              <motion.p
                key="advice-error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-xs text-[--color-muted-foreground]"
              >
                Couldn&apos;t load advice.
              </motion.p>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </motion.div>
  );
}

// ── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  color = "",
  glowColor,
}: {
  label:      string;
  value:      number | string;
  color?:     string;
  glowColor?: string;
}) {
  const isNum  = typeof value === "number";
  const counted = useCountUp(isNum ? (value as number) : 0, 900, isNum);
  const display = isNum ? Math.round(counted) : value;

  return (
    <motion.div whileHover={{ scale: 1.03 }} transition={{ duration: 0.15 }}>
      <Card
        style={
          glowColor
            ? {
                boxShadow:   `0 0 0 1px ${glowColor}38, 0 0 20px ${glowColor}12`,
                borderColor: `${glowColor}50`,
              }
            : undefined
        }
      >
        <CardContent className="pt-6">
          <p className={`text-2xl font-bold tabular-nums ${color}`}>{display}</p>
          <p className="text-xs text-[--color-muted-foreground] mt-1">{label}</p>
        </CardContent>
      </Card>
    </motion.div>
  );
}
