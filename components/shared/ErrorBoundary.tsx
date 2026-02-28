"use client";

import { Component, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Props = {
    children: ReactNode;
    fallback?: ReactNode;
};

type State = {
    hasError: boolean;
    error: Error | null;
};

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        // Log full error details for developers
        console.error("ErrorBoundary caught an error:", error, errorInfo);
        // TODO: Send to error monitoring service (e.g., Sentry)
    }

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="flex items-center justify-center min-h-[400px] p-6">
                    <Card className="max-w-md w-full">
                        <CardContent className="pt-6 text-center space-y-4">
                            <div className="flex justify-center">
                                <div className="rounded-full bg-[hsl(0_72%_58%/0.15)] p-3">
                                    <AlertTriangle
                                        size={24}
                                        className="text-[hsl(0_72%_65%)]"
                                    />
                                </div>
                            </div>
                            <div>
                                <h3 className="text-lg font-semibold mb-2">
                                    Something went wrong
                                </h3>
                                <p className="text-sm text-[--color-muted-foreground]">
                                    An unexpected error occurred. Please try reloading the page.
                                </p>
                            </div>
                            <Button
                                onClick={() => {
                                    this.setState({ hasError: false, error: null });
                                    window.location.reload();
                                }}
                                className="gap-2"
                            >
                                <RefreshCw size={14} />
                                Reload Page
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            );
        }

        return this.props.children;
    }
}
