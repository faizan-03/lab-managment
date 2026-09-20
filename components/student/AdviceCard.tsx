import { useState, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Lightbulb, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { rise } from "@/lib/ui/motion";

export function AdviceCard() {
    const reduce = useReducedMotion();
    const [advice, setAdvice] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [rotDeg, setRotDeg] = useState(0);

    async function fetchAdvice() {
        setLoading(true);
        setRotDeg((d) => d + 360);
        try {
            const r = await fetch("https://api.adviceslip.com/advice", {
                cache: "no-store",
            });
            if (!r.ok) {
                console.error(`Advice API returned status ${r.status}`);
                setAdvice(null);
            } else {
                const d = (await r.json()) as { slip: { advice: string } };
                setAdvice(d.slip?.advice ?? null);
            }
        } catch (err) {
            console.error("Failed to fetch advice:", err);
            setAdvice(null);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void fetchAdvice();
    }, []);

    return (
        <motion.div
            variants={reduce ? undefined : rise}
            initial={reduce ? undefined : "hidden"}
            animate={reduce ? undefined : "show"}
            className="h-full"
        >
            <Card className="h-full">
                <CardHeader className="pb-2 pt-4">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                            <Lightbulb size={14} className="text-[hsl(var(--info))]" />
                            Advice
                        </CardTitle>
                        <button
                            onClick={fetchAdvice}
                            disabled={loading}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[--color-muted-foreground] transition-colors hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground] disabled:opacity-40"
                            aria-label="Refresh advice"
                        >
                            <motion.span
                                animate={{ rotate: rotDeg }}
                                transition={{ duration: reduce ? 0 : 0.55, ease: "easeInOut" }}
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
                                <div className="h-3 w-full animate-pulse rounded bg-[hsl(var(--surface-3))]" />
                                <div className="h-3 w-4/5 animate-pulse rounded bg-[hsl(var(--surface-3))]" />
                            </motion.div>
                        ) : advice ? (
                            <motion.p
                                key={advice}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: reduce ? 0 : 0.28 }}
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
