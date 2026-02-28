import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ErrorStateProps = {
    error: string;
    onRetry?: () => void;
    type?: "network" | "server" | "generic";
};

export function ErrorState({
    error,
    onRetry,
    type = "generic",
}: ErrorStateProps) {
    const Icon =
        type === "network" ? WifiOff : AlertTriangle;

    const title =
        type === "network"
            ? "Connection Error"
            : type === "server"
                ? "Server Error"
                : "Error";

    return (
        <Card className="border-[hsl(0_72%_58%/0.3)]" role="alert" aria-live="assertive" aria-atomic="true">
            <CardContent className="pt-6 text-center space-y-4">
                <div className="flex justify-center">
                    <div className="rounded-full bg-[hsl(0_72%_58%/0.15)] p-3">
                        <Icon size={20} className="text-[hsl(0_72%_65%)]" />
                    </div>
                </div>
                <div>
                    <h3 className="text-sm font-semibold mb-1">{title}</h3>
                    <p className="text-xs text-[--color-muted-foreground]">{error}</p>
                </div>
                {onRetry && (
                    <Button onClick={onRetry} size="sm" variant="outline" className="gap-2">
                        <RefreshCw size={12} />
                        Try Again
                    </Button>
                )}
            </CardContent>
        </Card>
    );
}
