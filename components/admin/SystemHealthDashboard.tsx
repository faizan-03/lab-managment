"use client";

import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Database, HardDrive, Zap, Users, RefreshCw } from "lucide-react";

type SystemHealth = {
    database: {
        status: "healthy" | "degraded" | "critical";
        latency: number;
    };
    storage: {
        status: "healthy" | "warning" | "critical";
        usagePercent: number;
    };
    api: {
        status: "healthy" | "degraded" | "critical";
        latency: number;
    };
    activeUsers: {
        count: number;
        status: string;
    };
};

export function SystemHealthDashboard() {
    const [health, setHealth] = useState<SystemHealth | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchHealth = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        try {
            const res = await fetch("/api/admin/system-health");
            if (res.ok) {
                const data = await res.json();
                setHealth(data);
            } else {
                setHealth(null);
            }
        } catch (error) {
            console.error("Failed to fetch system health:", error);
            setHealth(null);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchHealth();
    }, [fetchHealth]);

    if (loading) {
        return (
            <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
                <CardHeader className="border-b border-[--color-border]/50">
                    <CardTitle className="text-base flex items-center gap-2 font-semibold">
                        <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                            <Activity size={16} className="text-[hsl(var(--primary))]" />
                        </div>
                        System Health Monitor
                    </CardTitle>
                </CardHeader>
                <CardContent className="pt-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {[1, 2, 3, 4].map((i) => (
                            <div
                                key={i}
                                className="h-32 rounded-xl bg-[hsl(220_16%_18%)] animate-pulse"
                            />
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (!health) {
        return (
            <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
                <CardContent className="py-8">
                    <p className="text-sm text-[--color-muted-foreground] text-center">
                        Unable to load system health data
                    </p>
                </CardContent>
            </Card>
        );
    }

    const allHealthy =
        health.database.status === "healthy" &&
        health.storage.status === "healthy" &&
        health.api.status === "healthy";

    return (
        <Card className="border-[--color-border] bg-gradient-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] shadow-lg">
            <CardHeader className="border-b border-[--color-border]/50 bg-gradient-to-r from-transparent to-[hsl(var(--primary)/0.05)]">
                <CardTitle className="text-base flex items-center gap-2 font-semibold">
                    <div className="p-2 rounded-lg bg-[hsl(var(--primary)/0.15)]">
                        <Activity size={16} className="text-[hsl(var(--primary))]" />
                    </div>
                    System Health Monitor
                    <Badge
                        variant={allHealthy ? "success" : "destructive"}
                        className="ml-auto"
                    >
                        {allHealthy ? "All Systems Operational" : "Issues Detected"}
                    </Badge>
                    <button
                        onClick={() => fetchHealth(true)}
                        disabled={refreshing}
                        className="p-1.5 rounded-md hover:bg-[hsl(220_16%_18%)] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                        aria-label="Refresh system health"
                    >
                        <RefreshCw
                            size={14}
                            className={`text-[--color-muted-foreground] ${refreshing ? "animate-spin" : ""}`}
                        />
                    </button>
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <HealthMetric
                        icon={<Database size={20} />}
                        label="Database"
                        status={health.database.status}
                        value={`${health.database.latency}ms`}
                        detail="Response Time"
                        percentage={
                            health.database.latency < 100
                                ? 100
                                : health.database.latency < 500
                                    ? 70
                                    : 40
                        }
                    />

                    <HealthMetric
                        icon={<HardDrive size={20} />}
                        label="Storage"
                        status={health.storage.status}
                        value={`${health.storage.usagePercent}%`}
                        detail="Used"
                        percentage={100 - health.storage.usagePercent}
                    />

                    <HealthMetric
                        icon={<Zap size={20} />}
                        label="API"
                        status={health.api.status}
                        value={`${health.api.latency}ms`}
                        detail="Avg Response"
                        percentage={
                            health.api.latency < 200
                                ? 100
                                : health.api.latency < 1000
                                    ? 70
                                    : 40
                        }
                    />

                    <HealthMetric
                        icon={<Users size={20} />}
                        label="Active Users"
                        status={health.activeUsers.status}
                        value={`${health.activeUsers.count}`}
                        detail="Online Now"
                        percentage={health.activeUsers.count > 0 ? 100 : 0}
                    />
                </div>
            </CardContent>
        </Card>
    );
}

function HealthMetric({
    icon,
    label,
    status,
    value,
    detail,
    percentage,
}: {
    icon: React.ReactNode;
    label: string;
    status: string;
    value: string;
    detail: string;
    percentage: number;
}) {
    const statusColor =
        status === "healthy"
            ? "text-[hsl(152_60%_50%)]"
            : status === "degraded" || status === "warning"
                ? "text-[hsl(38_92%_55%)]"
                : "text-[hsl(0_72%_58%)]";

    const barColor =
        status === "healthy"
            ? "bg-[hsl(152_60%_50%)]"
            : status === "degraded" || status === "warning"
                ? "bg-[hsl(38_92%_55%)]"
                : "bg-[hsl(0_72%_58%)]";

    const bgGradient =
        status === "healthy"
            ? "from-green-500/10 to-green-600/5"
            : status === "degraded" || status === "warning"
                ? "from-amber-500/10 to-amber-600/5"
                : "from-red-500/10 to-red-600/5";

    return (
        <div
            className={`
        relative overflow-hidden rounded-xl border border-[--color-border]
        bg-gradient-to-br ${bgGradient} p-5 transition-all duration-300
        hover:shadow-lg hover:shadow-black/20 hover:border-[hsl(var(--primary)/0.5)]
        group
      `}
        >
            <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-white/5 to-transparent rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 group-hover:scale-150 transition-transform duration-500" />

            <div className="relative space-y-3">
                <div className="flex items-center justify-between">
                    <div className={`${statusColor} transition-colors`}>{icon}</div>
                    <div
                        className={`
              h-2 w-2 rounded-full ${barColor}
              animate-pulse
            `}
                    />
                </div>

                <div>
                    <p className={`text-2xl font-bold tracking-tight ${statusColor}`}>
                        {value}
                    </p>
                    <p className="text-xs text-[--color-muted-foreground] font-medium mt-0.5">
                        {detail}
                    </p>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-[--color-muted-foreground]">{label}</span>
                        <span className={`font-semibold ${statusColor}`}>
                            {status.charAt(0).toUpperCase() + status.slice(1)}
                        </span>
                    </div>
                    <div className="h-1 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                        <div
                            className={`h-full ${barColor} transition-all duration-500`}
                            style={{ width: `${Math.min(percentage, 100)}%` }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
