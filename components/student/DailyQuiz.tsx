"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Brain, RefreshCw, ChevronRight, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { rise } from "@/lib/ui/motion";

type QuizQuestion = {
    question: string;
    correct_answer: string;
    incorrect_answers: string[];
};

const OPTION_LABELS = ["A", "B", "C", "D"] as const;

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
    correct: string
): React.CSSProperties {
    if (!selected)
        return {
            backgroundColor: "hsl(var(--surface-2))",
            borderColor: "hsl(var(--border))",
            color: "hsl(var(--foreground))",
            cursor: "pointer",
        };
    if (opt === correct)
        return {
            backgroundColor: "hsl(var(--success-surface))",
            borderColor: "hsl(var(--success-border))",
            color: "hsl(var(--success))",
            cursor: "default",
        };
    if (opt === selected)
        return {
            backgroundColor: "hsl(var(--danger-surface))",
            borderColor: "hsl(var(--danger-border))",
            color: "hsl(var(--destructive))",
            cursor: "default",
        };
    return {
        backgroundColor: "hsl(var(--surface-1))",
        borderColor: "hsl(var(--border))",
        color: "hsl(var(--muted-foreground))",
        cursor: "default",
    };
}

export function DailyQuiz() {
    const reduce = useReducedMotion();
    const [q, setQ] = useState<QuizQuestion | null>(null);
    const [options, setOptions] = useState<string[]>([]);
    const [selected, setSelected] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [score, setScore] = useState({ correct: 0, total: 0 });
    const [retryCount, setRetryCount] = useState(0);
    const [isRetrying, setIsRetrying] = useState(false);

    async function fetchQ(signal?: AbortSignal, attempt = 0) {
        setLoading(true);
        setSelected(null);
        setError(null);

        const maxRetries = 3;
        const retryDelay = Math.min(1000 * Math.pow(2, attempt), 5000); // Exponential backoff, max 5s

        /** Delay that rejects immediately when `signal` is aborted */
        const cancellableDelay = (ms: number) =>
            new Promise<void>((resolve, reject) => {
                if (signal?.aborted) { reject(new DOMException("Aborted", "AbortError")); return; }
                const timer = setTimeout(resolve, ms);
                signal?.addEventListener("abort", () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); }, { once: true });
            });

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

            // Combine the external lifecycle signal with the internal 10-second timeout signal
            // so BOTH can cancel the request independently.
            const combinedSignal = signal
                ? AbortSignal.any([signal, controller.signal])
                : controller.signal;

            const r = await fetch(
                "https://opentdb.com/api.php?amount=1&category=18&type=multiple&encode=url3986",
                {
                    cache: "no-store",
                    signal: combinedSignal,
                }
            );

            clearTimeout(timeoutId);

            if (!r.ok) {
                throw new Error(`API returned ${r.status}: ${r.statusText}`);
            }

            const data = (await r.json()) as {
                response_code: number;
                results: {
                    question: string;
                    correct_answer: string;
                    incorrect_answers: string[];
                }[];
            };

            if (data.response_code === 0 && data.results[0]) {
                const item = data.results[0];
                const decoded: QuizQuestion = {
                    question: decodeURIComponent(item.question),
                    correct_answer: decodeURIComponent(item.correct_answer),
                    incorrect_answers: item.incorrect_answers.map(decodeURIComponent),
                };
                setQ(decoded);
                setOptions(shuffle([decoded.correct_answer, ...decoded.incorrect_answers]));
                setRetryCount(0);
                setError(null);
            } else if (data.response_code === 1) {
                throw new Error("No questions available for this category");
            } else if (data.response_code === 2) {
                throw new Error("Invalid API parameters");
            } else {
                throw new Error("Unexpected API response");
            }
        } catch (err) {
            // Don't set error state if request was aborted
            if (err instanceof DOMException && err.name === "AbortError") {
                if (signal?.aborted) {
                    // User-initiated abort, don't retry
                    return;
                }
                // Timeout abort, treat as error and retry
                if (attempt < maxRetries) {
                    await cancellableDelay(retryDelay);
                    return fetchQ(signal, attempt + 1);
                }
                setError("Request timed out. Please try again.");
                return;
            }

            // Auto-retry on network errors
            if (attempt < maxRetries && !signal?.aborted) {
                await cancellableDelay(retryDelay);
                return fetchQ(signal, attempt + 1);
            }

            const errorMsg = err instanceof Error ? err.message : "Failed to load quiz";
            setError(errorMsg);
        } finally {
            setLoading(false);
            setIsRetrying(false);
        }
    }

    useEffect(() => {
        const controller = new AbortController();
        void fetchQ(controller.signal);

        return () => {
            controller.abort();
        };
    }, []);

    function handleSelect(opt: string) {
        if (selected || !q) return;
        setSelected(opt);
        setScore((s) => ({
            correct: opt === q.correct_answer ? s.correct + 1 : s.correct,
            total: s.total + 1,
        }));
    }

    function handleRetry() {
        setRetryCount((c) => c + 1);
        setIsRetrying(true);
        void fetchQ();
    }

    return (
        <motion.div
            variants={reduce ? undefined : rise}
            initial={reduce ? undefined : "hidden"}
            animate={reduce ? undefined : "show"}
        >
            <Card className="overflow-hidden">
                <CardHeader className="pb-3 pt-4">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                            <Brain size={15} className="text-[hsl(var(--accent-role))]" />
                            Daily CS Quiz
                        </CardTitle>
                        <AnimatePresence>
                            {score.total > 0 && (
                                <motion.span
                                    key={score.total}
                                    initial={{ opacity: 0, scale: 0.75 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={{ type: "spring", stiffness: 400, damping: 20 }}
                                    className="font-mono text-xs font-semibold tabular-nums text-[hsl(var(--success))]"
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
                                <div className="h-3.5 w-5/6 animate-pulse rounded bg-[hsl(var(--surface-3))]" />
                                <div className="h-3.5 w-3/5 animate-pulse rounded bg-[hsl(var(--surface-3))]" />
                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {[0, 1, 2, 3].map((i) => (
                                        <div
                                            key={i}
                                            className="h-11 animate-pulse rounded-lg bg-[hsl(var(--surface-2))]"
                                        />
                                    ))}
                                </div>
                            </motion.div>
                        ) : error ? (
                            <motion.div
                                key="quiz-error"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                            >
                                <EmptyState
                                    icon={<AlertTriangle size={20} />}
                                    title="Quiz unavailable"
                                    tone="blocked"
                                    hint={
                                        <>
                                            The question service is not answering right now — nothing
                                            to do with your work here. {error}
                                            {retryCount > 0 && (
                                                <span className="mt-1 block opacity-70">
                                                    Attempted {retryCount} {retryCount === 1 ? "time" : "times"}
                                                </span>
                                            )}
                                        </>
                                    }
                                    action={
                                        <Button
                                            onClick={handleRetry}
                                            variant="outline"
                                            className="h-10 gap-1.5"
                                            disabled={isRetrying}
                                        >
                                            <RefreshCw size={12} className={isRetrying ? "animate-spin" : ""} />
                                            {isRetrying ? "Retrying…" : "Try again"}
                                        </Button>
                                    }
                                />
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
                                            initial={reduce ? undefined : { opacity: 0, y: 6 }}
                                            animate={reduce ? undefined : { opacity: 1, y: 0 }}
                                            transition={{
                                                delay: reduce ? 0 : i * 0.03,
                                                duration: reduce ? 0 : 0.2,
                                                ease: "easeOut",
                                            }}
                                            whileTap={!selected && !reduce ? { scale: 0.985 } : {}}
                                            onClick={() => handleSelect(opt)}
                                            className="flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors duration-300"
                                            style={optionStyle(opt, selected, q.correct_answer)}
                                        >
                                            <span className="shrink-0 flex h-5 w-5 items-center justify-center rounded-full border border-current text-[10px] font-bold opacity-60">
                                                {OPTION_LABELS[i]}
                                            </span>
                                            <span className="flex-1 leading-snug">{opt}</span>
                                            {selected && opt === q.correct_answer && (
                                                <CheckCircle2
                                                    size={13}
                                                    className="shrink-0 text-[hsl(var(--success))]"
                                                />
                                            )}
                                            {selected &&
                                                opt === selected &&
                                                opt !== q.correct_answer && (
                                                    <XCircle
                                                        size={13}
                                                        className="shrink-0 text-[hsl(var(--destructive))]"
                                                    />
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
                                            onClick={() => fetchQ()}
                                            className="flex h-10 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-[hsl(var(--accent-role))] transition-colors hover:bg-[hsl(var(--surface-2))]"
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
