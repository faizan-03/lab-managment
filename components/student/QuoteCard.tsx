import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Quote, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { rise } from "@/lib/ui/motion";

const QUOTES = [
    {
        q: "Any fool can write code that a computer can understand. Good programmers write code that humans can understand.",
        a: "Martin Fowler",
    },
    { q: "First, solve the problem. Then, write the code.", a: "John Johnson" },
    {
        q: "Code is like humor. When you have to explain it, it's bad.",
        a: "Cory House",
    },
    { q: "Fix the cause, not the symptom.", a: "Steve Maguire" },
    { q: "Make it work, make it right, make it fast.", a: "Kent Beck" },
    {
        q: "Truth can only be found in one place: the code.",
        a: "Robert C. Martin",
    },
    { q: "Simplicity is the soul of efficiency.", a: "Austin Freeman" },
    { q: "The best code is no code at all.", a: "Jeff Atwood" },
    {
        q: "Before software can be reusable it first has to be usable.",
        a: "Ralph Johnson",
    },
    {
        q: "The function of good software is to make the complex appear to be simple.",
        a: "Grady Booch",
    },
    {
        q: "Programs must be written for people to read, and only incidentally for machines to execute.",
        a: "Harold Abelson",
    },
    {
        q: "The only way to do great work is to love what you do.",
        a: "Steve Jobs",
    },
] as const;

export function QuoteCard() {
    const reduce = useReducedMotion();
    const [quote, setQuote] = useState(
        () => QUOTES[Math.floor(Math.random() * QUOTES.length)]!
    );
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
            variants={reduce ? undefined : rise}
            initial={reduce ? undefined : "hidden"}
            animate={reduce ? undefined : "show"}
            className="h-full"
        >
            <Card className="h-full">
                <CardHeader className="pb-2 pt-4">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[--color-muted-foreground] uppercase tracking-wide">
                            <Quote size={14} className="text-[hsl(var(--accent-role))]" />
                            Quote
                        </CardTitle>
                        <button
                            onClick={nextQuote}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-[--color-muted-foreground] transition-colors hover:bg-[hsl(var(--surface-2))] hover:text-[--color-foreground]"
                            aria-label="Next quote"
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
                        <motion.div
                            key={quote.q}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: reduce ? 0 : 0.28 }}
                        >
                            <p className="text-sm leading-relaxed text-[--color-foreground]">
                                <span className="mr-0.5 font-serif text-base text-[hsl(var(--accent-role))]">
                                    &ldquo;
                                </span>
                                {quote.q}
                                <span className="ml-0.5 font-serif text-base text-[hsl(var(--accent-role))]">
                                    &rdquo;
                                </span>
                            </p>
                            <p className="mt-2 text-xs font-medium text-[hsl(var(--accent-role))]">
                                — {quote.a}
                            </p>
                        </motion.div>
                    </AnimatePresence>
                </CardContent>
            </Card>
        </motion.div>
    );
}
