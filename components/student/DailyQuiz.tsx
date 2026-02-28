"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, RefreshCw, ChevronRight, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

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
            backgroundColor: "hsl(220,16%,16%)",
            borderColor: "hsl(220,16%,23%)",
            color: "hsl(215,20%,75%)",
            cursor: "pointer",
        };
    if (opt === correct)
        return {
            backgroundColor: "hsl(152,40%,14%)",
            borderColor: "hsl(152,60%,36%)",
            color: "hsl(152,60%,65%)",
            cursor: "default",
        };
    if (opt === selected)
        return {
            backgroundColor: "hsl(0,40%,14%)",
            borderColor: "hsl(0,60%,36%)",
            color: "hsl(0,72%,65%)",
            cursor: "default",
        };
    return {
        backgroundColor: "hsl(220,16%,13%)",
        borderColor: "hsl(220,16%,18%)",
        color: "hsl(220,10%,40%)",
        cursor: "default",
    };
}

export function DailyQuiz() {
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
                                        <div
                                            key={i}
                                            className="h-10 rounded-lg bg-[hsl(220_16%_15%)] animate-pulse"
                                        />
                                    ))}
                                </div>
                            </motion.div>
                        ) : error ? (
                            <motion.div
                                key="quiz-error"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="flex flex-col items-center gap-3 py-6 text-center"
                            >
                                <div className="rounded-full bg-[hsl(0_72%_58%/0.15)] p-3">
                                    <AlertTriangle size={20} className="text-[hsl(0_72%_65%)]" />
                                </div>
                                <div>
                                    <p className="text-sm font-medium text-[--color-foreground] mb-1">
                                        Quiz Unavailable
                                    </p>
                                    <p className="text-xs text-[--color-muted-foreground] mb-1">
                                        {error}
                                    </p>
                                    {retryCount > 0 && (
                                        <p className="text-[10px] text-[--color-muted-foreground]">
                                            Attempted {retryCount} {retryCount === 1 ? "time" : "times"}
                                        </p>
                                    )}
                                </div>
                                <Button
                                    onClick={handleRetry}
                                    size="sm"
                                    variant="outline"
                                    className="gap-1.5"
                                    disabled={isRetrying}
                                >
                                    <RefreshCw size={12} className={isRetrying ? "animate-spin" : ""} />
                                    {isRetrying ? "Retrying..." : "Try Again"}
                                </Button>
                                <p className="text-[10px] text-[--color-muted-foreground] max-w-xs">
                                    The quiz service may be temporarily unavailable. Please try again in a moment.
                                </p>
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
                                            transition={{
                                                delay: i * 0.07,
                                                duration: 0.22,
                                                ease: "easeOut",
                                            }}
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
                                                <CheckCircle2
                                                    size={13}
                                                    className="shrink-0 text-[hsl(152,60%,55%)]"
                                                />
                                            )}
                                            {selected &&
                                                opt === selected &&
                                                opt !== q.correct_answer && (
                                                    <XCircle
                                                        size={13}
                                                        className="shrink-0 text-[hsl(0,72%,60%)]"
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
