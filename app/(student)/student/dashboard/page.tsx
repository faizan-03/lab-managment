"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatSkeleton, CardSkeleton } from "@/components/ui/skeleton";
import { TrendingUp, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Confetti from "react-confetti";
import { useTasks, useAttendance, useGrade } from "@/hooks/useStudentData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { GradeCalculator } from "@/components/student/GradeCalculator";
import { ProgressVisualization } from "@/components/student/ProgressVisualization";
import { DailyQuiz } from "@/components/student/DailyQuiz";
import { OnboardingTour } from "@/components/student/OnboardingTour";
import { useCountUp } from "@/hooks/useCountUp";
import { RingGrade } from "@/components/student/RingGrade";
import { QuoteCard } from "@/components/student/QuoteCard";
import { AdviceCard } from "@/components/student/AdviceCard";
import { StatCard } from "@/components/student/StatCard";

// Onboarding steps
const ONBOARDING_STEPS = [
    {
        id: "dashboard",
        title: "Welcome to Your Dashboard",
        description: "This is your central hub for tracking tasks, attendance, and grades.",
        target: "[data-onboarding='stats']",
    },
    {
        id: "grade",
        title: "Track Your Grade",
        description: "Monitor your overall performance with real-time grade calculations.",
        target: "[data-onboarding='grade']",
    },
    {
        id: "quiz",
        title: "Daily CS Quiz",
        description: "Test your knowledge with daily computer science questions.",
        target: "[data-onboarding='quiz']",
    },
];

export default function StudentDashboardPage() {
    // Use custom hooks with caching
    const { data: tasksData, loading: tasksLoading, error: tasksError, refetch: refetchTasks } = useTasks();
    const { data: attendanceData, loading: attendanceLoading, error: attendanceError, refetch: refetchAttendance } = useAttendance();
    const { data: gradeData, loading: gradeLoading, error: gradeError, refetch: refetchGrade } = useGrade();

    const tasks = tasksData?.tasks ?? [];
    const attendance = attendanceData?.records ?? [];
    const gradeInfo = gradeData;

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

    const loading = tasksLoading || attendanceLoading || gradeLoading;

    if (loading)
        return (
            <div className="space-y-6 max-w-4xl animate-in fade-in duration-300">
                <div className="h-8 w-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
                <StatSkeleton count={3} />
                <CardSkeleton rows={5} />
            </div>
        );

    return (
        <ErrorBoundary>
            <div className="space-y-6 max-w-4xl">
                {/* Onboarding Tour */}
                <OnboardingTour steps={ONBOARDING_STEPS} />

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

                {/* Title */}
                <div>
                    <h1 className="text-2xl font-bold text-[--color-foreground]">
                        Dashboard
                    </h1>
                    <p className="text-sm text-[--color-muted-foreground] mt-1">
                        Your lab overview
                    </p>
                </div>

                {/* Deadline today banner */}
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
                <div
                    className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3"
                    data-onboarding="stats"
                >
                    {!tasksError && <StatCard label="Tasks Assigned" value={tasks.length} />}
                    {!tasksError && <StatCard
                        label="Tasks Pending"
                        value={pendingTasks}
                        color="text-yellow-600"
                        glowColor={pendingTasks > 0 ? "hsl(38,92%,55%)" : undefined}
                    />}
                    {!tasksError && <StatCard
                        label="Tasks Completed"
                        value={completedTasks}
                        color="text-green-600"
                        glowColor={completedTasks > 0 ? "hsl(152,60%,50%)" : undefined}
                    />}
                    {!attendanceError && <StatCard label="Sessions" value={totalSessions} />}
                    {!attendanceError && attendancePct !== null && (
                        <StatCard
                            label="Attendance"
                            value={`${attendancePct}%`}
                            color={attendancePct >= 75 ? "text-green-600" : "text-red-600"}
                            glowColor={
                                attendancePct >= 75 ? "hsl(152,60%,50%)" : "hsl(0,72%,55%)"
                            }
                        />
                    )}
                </div>

                {/* Error states with retry */}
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

                {/* Locked grade card */}
                {gradeInfo?.visible &&
                    !gradeInfo.showPercentage &&
                    !gradeInfo.showLetterGrade && (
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
                                        <span className="text-2xl font-bold text-[--color-muted-foreground]">
                                            —
                                        </span>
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

                {/* Triple-Ring Grade Chart */}
                {gradeInfo?.visible && gradeInfo.grade && (gradeInfo.showPercentage || gradeInfo.showLetterGrade) && (
                    <div data-onboarding="grade">
                        <RingGrade
                            g={gradeInfo.grade}
                            showPercentage={gradeInfo.showPercentage}
                            showLetterGrade={gradeInfo.showLetterGrade}
                        />
                    </div>
                )}

                {/* Grade Target Calculator - All possibilities */}
                {gradeInfo?.visible && gradeInfo.grade && (gradeInfo.showPercentage || gradeInfo.showLetterGrade) && (
                    <GradeCalculator grade={gradeInfo.grade} />
                )}

                {/* Progress Visualization */}
                {tasks.length > 0 && <ProgressVisualization tasks={tasks} />}

                {/* Daily CS Quiz */}
                <div data-onboarding="quiz">
                    <DailyQuiz />
                </div>

                {/* Quote + Advice */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <QuoteCard />
                    <AdviceCard />
                </div>
            </div>
        </ErrorBoundary>
    );
}
