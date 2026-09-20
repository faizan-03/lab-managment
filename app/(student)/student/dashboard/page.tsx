"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatSkeleton, CardSkeleton, Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/ui/page-header";
import { Hero } from "@/components/ui/hero";
import { StatCard } from "@/components/ui/stat-card";
import {
    AlertTriangle,
    CalendarClock,
    CheckCircle2,
    CircleDashed,
    EyeOff,
    ListChecks,
    Percent,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
import Confetti from "react-confetti";
import { useTasks, useAttendance, useGrade } from "@/hooks/useStudentData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { GradeCalculator } from "@/components/student/GradeCalculator";
import { ProgressVisualization } from "@/components/student/ProgressVisualization";
import { DailyQuiz } from "@/components/student/DailyQuiz";
import { RingGrade } from "@/components/student/RingGrade";
import { QuoteCard } from "@/components/student/QuoteCard";
import { AdviceCard } from "@/components/student/AdviceCard";

/** How far away a deadline is, said the way a person would say it. */
function timeUntil(ms: number) {
    const hours = Math.floor(ms / (60 * 60 * 1000));
    if (hours < 1) return "under an hour";
    if (hours < 24) return `${hours}h`;
    const days = Math.round(hours / 24);
    return `${days} day${days === 1 ? "" : "s"}`;
}

export default function StudentDashboardPage() {
    // Use custom hooks with caching
    const { data: tasksData, loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useTasks();
    const { data: attendanceData, loading: attendanceLoading, error: attendanceError, refetch: refetchAttendance } = useAttendance();
    const { data: gradeData, loading: gradeLoading, error: gradeError, refetch: refetchGrade } = useGrade();

    const tasks = tasksData?.tasks ?? [];
    const attendance = attendanceData?.records ?? [];
    const gradeInfo = gradeData;

    const reduce = useReducedMotion();

    // Confetti state
    const [showConfetti, setShowConfetti] = useState(false);
    const [winW, setWinW] = useState(0);
    const [winH, setWinH] = useState(0);
    const confettiFired = useRef(false);

    // Fire confetti once when grade A is confirmed
    useEffect(() => {
        if (gradeInfo?.grade?.letter === "A" && !confettiFired.current) {
            confettiFired.current = true;
            setWinW(window.innerWidth);
            setWinH(window.innerHeight);
            setShowConfetti(true);
        }
    }, [gradeInfo]);

    const totalSessions = attendance.length;
    const presentCount = attendance.filter(
        (r) => r.status === "PRESENT" || r.status === "LATE"
    ).length;
    const attendancePct =
        totalSessions > 0 ? Math.round((presentCount / totalSessions) * 100) : null;
    const pendingTasks = tasks.filter((t) => t.status === "PENDING").length;
    const completedTasks = tasks.filter((t) => t.status === "COMPLETE").length;

    // Deadline within 24 h
    const urgentTasks = tasks.filter((t) => {
        if (t.status !== "PENDING" || !t.deadline) return false;
        const diff = new Date(t.deadline).getTime() - Date.now();
        return diff > 0 && diff < 24 * 60 * 60 * 1000;
    });

    // The soonest deadline still ahead of you — display only, derived from the
    // tasks already loaded above. This is the first question a student opens the
    // dashboard to answer, so it leads the page.
    const nowTs = new Date().getTime();
    const nextDue = tasks
        .filter((t) => t.status === "PENDING" && t.deadline)
        .map((t) => ({ task: t, at: new Date(t.deadline as string).getTime() }))
        .filter((d) => d.at > nowTs)
        .sort((a, b) => a.at - b.at)[0];

    const loading = tasksLoading || attendanceLoading || gradeLoading;

    // Two presentational shapes for the same grade payload: blurred placeholder
    // when the instructor has hidden it, rings when they have not.
    const gradeHidden =
        !!gradeInfo?.visible && !gradeInfo.showPercentage && !gradeInfo.showLetterGrade;
    const gradeShown =
        !!gradeInfo?.visible &&
        !!gradeInfo.grade &&
        (gradeInfo.showPercentage || gradeInfo.showLetterGrade);

    if (loading)
        return (
            <div className="max-w-4xl space-y-6 animate-in fade-in duration-300">
                <div className="space-y-2">
                    <Skeleton className="h-7 w-36" />
                    <Skeleton className="h-4 w-64" />
                </div>
                <StatSkeleton count={3} />
                <CardSkeleton rows={5} />
            </div>
        );

    const motionList = reduce
        ? {}
        : { variants: stagger, initial: "hidden" as const, animate: "show" as const };
    const motionItem = reduce ? {} : { variants: rise };

    return (
        <ErrorBoundary>
            <div className="max-w-4xl space-y-8">
                {/* Confetti burst (grade A only) */}
                {showConfetti && (
                    <Confetti
                        width={winW}
                        height={winH}
                        recycle={false}
                        numberOfPieces={380}
                        gravity={0.18}
                        tweenDuration={5000}
                        onConfettiComplete={() => setShowConfetti(false)}
                        style={{
                            position: "fixed",
                            top: 0,
                            left: 0,
                            zIndex: 9999,
                            pointerEvents: "none",
                        }}
                    />
                )}

                <Hero
                    eyebrow="Student"
                    title="Dashboard"
                    description="What's due, where your grade stands, and how your attendance is tracking."
                />

                {/* Deadline today banner */}
                <AnimatePresence>
                    {urgentTasks.length > 0 && (
                        <motion.div
                            variants={reduce ? undefined : rise}
                            initial={reduce ? undefined : "hidden"}
                            animate={reduce ? undefined : "show"}
                            exit={reduce ? undefined : "hidden"}
                            className="flex items-start gap-3 rounded-xl border border-[hsl(var(--danger-border))] bg-[hsl(var(--danger-surface))] px-4 py-3.5"
                        >
                            <AlertTriangle
                                size={16}
                                className="mt-0.5 shrink-0 text-[hsl(var(--destructive))]"
                            />
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-[hsl(var(--destructive))]">
                                    {urgentTasks.length === 1
                                        ? "One task is due within 24 hours"
                                        : `${urgentTasks.length} tasks are due within 24 hours`}
                                </p>
                                <p className="t-caption mt-0.5 leading-snug text-[hsl(var(--destructive)/0.85)]">
                                    {urgentTasks.map((t) => t.title).join(" · ")}
                                </p>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ── The figures, in the order they get asked about ──────────── */}
                <motion.div
                    {...motionList}
                    className="grid grid-cols-2 gap-3 lg:grid-cols-3"
                    data-onboarding="stats"
                >
                    {!tasksError && (
                        <motion.div {...motionItem} className="col-span-2 lg:col-span-1">
                            <StatCard
                                icon={<CalendarClock size={17} />}
                                label="Next deadline"
                                value={nextDue ? timeUntil(nextDue.at - nowTs) : "Nothing due"}
                                hint={nextDue ? nextDue.task.title : "Nothing outstanding"}
                                tone={nextDue ? "accent" : "neutral"}
                                className="h-full"
                            />
                        </motion.div>
                    )}

                    {!attendanceError && attendancePct !== null && (
                        <motion.div {...motionItem}>
                            <StatCard
                                icon={<Percent size={17} />}
                                label="Attendance"
                                value={`${attendancePct}%`}
                                hint={`${presentCount} of ${totalSessions} sessions`}
                                tone={attendancePct >= 75 ? "success" : "warning"}
                                className="h-full"
                            />
                        </motion.div>
                    )}

                    {!tasksError && (
                        <motion.div {...motionItem}>
                            <StatCard
                                icon={<CircleDashed size={17} />}
                                label="Pending"
                                value={pendingTasks}
                                hint={pendingTasks === 0 ? "All handed in" : "still to hand in"}
                                tone={pendingTasks > 0 ? "warning" : "neutral"}
                                className="h-full"
                            />
                        </motion.div>
                    )}

                    {!tasksError && (
                        <motion.div {...motionItem}>
                            <StatCard
                                icon={<CheckCircle2 size={17} />}
                                label="Completed"
                                value={completedTasks}
                                hint={`of ${tasks.length} assigned`}
                                tone={completedTasks > 0 ? "success" : "neutral"}
                                className="h-full"
                            />
                        </motion.div>
                    )}

                    {!attendanceError && (
                        <motion.div {...motionItem}>
                            <StatCard
                                icon={<ListChecks size={17} />}
                                label="Sessions"
                                value={totalSessions}
                                hint="held so far"
                                tone="neutral"
                                className="h-full"
                            />
                        </motion.div>
                    )}
                </motion.div>

                {/* Error states with retry */}
                {(tasksError || attendanceError || gradeError) && (
                    <div className="space-y-4">
                        {tasksError && (
                            <ErrorState
                                error={tasksError}
                                onRetry={refetchTasks}
                                type="network"
                            />
                        )}
                        {attendanceError && (
                            <ErrorState
                                error={attendanceError}
                                onRetry={refetchAttendance}
                                type="network"
                            />
                        )}
                        {gradeError && (
                            <ErrorState error={gradeError} onRetry={refetchGrade} type="server" />
                        )}
                    </div>
                )}

                {/* ── Grade ───────────────────────────────────────────────────── */}
                {gradeInfo?.visible && (gradeHidden || gradeShown) && (
                    <section className="space-y-3">
                        <SectionHeading>Your grade</SectionHeading>

                        {/* Locked grade card */}
                        {gradeHidden && (
                            <Card className="relative overflow-hidden">
                                <CardHeader className="pb-2 pt-4">
                                    <CardTitle className="flex items-center gap-2 text-sm font-medium uppercase tracking-wide text-[--color-muted-foreground]">
                                        <EyeOff size={14} />
                                        Lab Grade
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="pb-5">
                                    <div className="pointer-events-none flex select-none items-center justify-between gap-4">
                                        <div className="flex items-baseline gap-3 opacity-40 blur-sm">
                                            <span className="t-display">—%</span>
                                            <span className="t-h1 text-[--color-muted-foreground]">
                                                —
                                            </span>
                                        </div>
                                        <div className="space-y-0.5 text-right text-xs text-[--color-muted-foreground]/40 blur-sm">
                                            <div>Tasks: —%</div>
                                            <div>Attendance: —%</div>
                                        </div>
                                    </div>
                                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))] opacity-40 blur-sm">
                                        <div className="h-full w-1/2 rounded-full bg-[hsl(var(--surface-4))]" />
                                    </div>
                                    <p className="t-caption mt-4 text-center">
                                        Grade details are hidden by your instructor. They appear
                                        here once released — nothing is wrong.
                                    </p>
                                </CardContent>
                            </Card>
                        )}

                        {/* Triple-Ring Grade Chart */}
                        {gradeInfo.grade &&
                            (gradeInfo.showPercentage || gradeInfo.showLetterGrade) && (
                                <div data-onboarding="grade">
                                    <RingGrade
                                        g={gradeInfo.grade}
                                        showPercentage={gradeInfo.showPercentage}
                                        showLetterGrade={gradeInfo.showLetterGrade}
                                    />
                                </div>
                            )}

                        {/* Grade Target Calculator - All possibilities */}
                        {gradeInfo.grade &&
                            (gradeInfo.showPercentage || gradeInfo.showLetterGrade) && (
                                <GradeCalculator grade={gradeInfo.grade} />
                            )}
                    </section>
                )}

                {/* ── Progress ────────────────────────────────────────────────── */}
                {tasks.length > 0 && (
                    <section className="space-y-3">
                        <SectionHeading count={tasks.length}>Task progress</SectionHeading>
                        <ProgressVisualization tasks={tasks} />
                    </section>
                )}

                {/* ── A breather ──────────────────────────────────────────────── */}
                <section className="space-y-3">
                    <SectionHeading>Take a breather</SectionHeading>
                    <div data-onboarding="quiz">
                        <DailyQuiz />
                    </div>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <QuoteCard />
                        <AdviceCard />
                    </div>
                </section>
            </div>
        </ErrorBoundary>
    );
}
