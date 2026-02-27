import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Lightbulb, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdviceCard() {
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
                            className="rounded p-1 text-[--color-muted-foreground] hover:text-[--color-foreground] transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-primary] focus-visible:ring-offset-2 focus-visible:ring-offset-[--color-card]"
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
