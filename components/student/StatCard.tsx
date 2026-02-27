import { motion } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { useCountUp } from "@/hooks/useCountUp";

type StatCardProps = {
    label: string;
    value: number | string;
    color?: string;
    glowColor?: string;
};

export function StatCard({ label, value, color = "", glowColor }: StatCardProps) {
    const isNum = typeof value === "number";
    const counted = useCountUp(isNum ? (value as number) : 0, 900, isNum);
    const display = isNum ? Math.round(counted) : value;

    return (
        <motion.div whileHover={{ scale: 1.03 }} transition={{ duration: 0.15 }}>
            <Card
                style={
                    glowColor
                        ? {
                            boxShadow: `0 0 0 1px ${glowColor}38, 0 0 20px ${glowColor}12`,
                            borderColor: `${glowColor}50`,
                        }
                        : undefined
                }
            >
                <CardContent className="pt-5 sm:pt-6">
                    <p className={`text-xl sm:text-2xl font-bold tabular-nums ${color}`}>
                        {display}
                    </p>
                    <p className="text-xs text-[--color-muted-foreground] mt-1">{label}</p>
                </CardContent>
            </Card>
        </motion.div>
    );
}
