"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";
import { useAuditLogs, useDeveloperPageVisits } from "@/hooks/useAdminData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { Pagination } from "@/components/admin/Pagination";

const PAGE_SIZE = 30;

const ACTION_LABELS: Record<string, string> = {
    USER_LOGIN: "logged in",
    USER_LOGOUT: "logged out",
    PASSWORD_CHANGED: "changed their password",
    PROFILE_COMPLETED: "completed their profile",
    OTP_VERIFIED: "verified OTP",
    OTP_FAILED: "failed OTP verification",
    TOKEN_REFRESHED: "refreshed their session token",
    STUDENT_CREATED: "created a new student",
    STUDENT_SOFT_DELETED: "deleted a student",
    STUDENT_RESTORED: "restored a student",
    CLASSADMIN_PROMOTED: "was promoted to Class Admin",
    SECTION_CREATED: "created a new section",
    TASK_CREATED: "created a task",
    TASK_ASSIGNED: "assigned a task",
    ATTENDANCE_MARKED: "finalised & locked a session",
    ATTENDANCE_CORRECTION_REQUESTED: "submitted an attendance correction request",
    ATTENDANCE_CORRECTION_APPROVED: "approved an attendance correction",
    ATTENDANCE_CORRECTION_REJECTED: "rejected an attendance correction",
    TASK_EVALUATED: "evaluated a task submission",
    STUDENT_REQUEST_SUBMITTED: "submitted a student data request",
    STUDENT_REQUEST_APPROVED: "approved a student data request",
    STUDENT_REQUEST_REJECTED: "rejected a student data request",
    FILE_UPLOADED: "uploaded a file",
    SESSION_DELETED: "deleted a session and its attendance",
};

function actionLabel(action: string): string {
    return ACTION_LABELS[action] ?? action.replace(/_/g, " ").toLowerCase();
}

function actionVariant(
    action: string
): "default" | "destructive" | "secondary" | "success" {
    if (
        action.includes("DELETE") ||
        action.includes("REJECT") ||
        action.includes("FAILED")
    )
        return "destructive";
    if (
        action.includes("APPROVED") ||
        action.includes("COMPLETED") ||
        action.includes("VERIFIED")
    )
        return "success";
    if (
        action.includes("LOGIN") ||
        action.includes("LOGOUT") ||
        action.includes("TOKEN")
    )
        return "secondary";
    return "default";
}

export default function AuditLogsPage() {
    const { data, loading, error, refetch } = useAuditLogs(200);
    const logs = data?.logs ?? [];

    const { data: visitsData, loading: visitsLoading, error: visitsError, refetch: visitsRefetch } = useDeveloperPageVisits();
    const visits = visitsData?.visits ?? [];

    const [auditPage, setAuditPage]   = useState(1);
    const [visitsPage, setVisitsPage] = useState(1);

    const auditTotalPages  = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
    const visitsTotalPages = Math.max(1, Math.ceil(visits.length / PAGE_SIZE));

    const auditPageData  = logs.slice((auditPage - 1) * PAGE_SIZE, auditPage * PAGE_SIZE);
    const visitsPageData = visits.slice((visitsPage - 1) * PAGE_SIZE, visitsPage * PAGE_SIZE);

    if (loading) {
        return (
            <div className="max-w-4xl space-y-4">
                <div className="h-8 w-40 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
                <TableSkeleton cols={3} rows={8} />
            </div>
        );
    }

    return (
        <ErrorBoundary>
            <div className="max-w-4xl space-y-4">
                <div>
                    <h1 className="text-2xl font-semibold">Action History</h1>
                    <p className="text-sm text-[--color-muted-foreground] mt-0.5">
                        All system actions — most recent first
                    </p>
                </div>

                {/* Error state */}
                {error && <ErrorState error={error} onRetry={refetch} type="server" />}

                {!error && (
                    <Card>
                        <CardContent className="p-0">
                            {logs.length === 0 ? (
                                <p className="px-6 py-8 text-center text-sm text-[--color-muted-foreground]">
                                    No audit logs yet.
                                </p>
                            ) : (
                                <>
                                    <ul className="divide-y divide-[--color-border]">
                                        {auditPageData.map((log) => {
                                            const actor   = log.actor;
                                            const hasRoll = actor?.roll_number;
                                            const section = actor?.section?.name;
                                            const timeStr = new Date(log.created_at).toLocaleString(
                                                "en-GB",
                                                {
                                                    day:    "2-digit",
                                                    month:  "short",
                                                    year:   "numeric",
                                                    hour:   "2-digit",
                                                    minute: "2-digit",
                                                }
                                            );

                                            return (
                                                <li
                                                    key={log.id}
                                                    className="flex items-start gap-4 px-6 py-4"
                                                >
                                                    <Badge
                                                        variant={actionVariant(log.action)}
                                                        className="mt-0.5 shrink-0 text-[10px] uppercase tracking-wide"
                                                    >
                                                        {log.action.replace(/_/g, " ")}
                                                    </Badge>

                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm leading-snug">
                                                            {actor ? (
                                                                <>
                                                                    <span className="font-semibold">{actor.name}</span>
                                                                    {hasRoll && (
                                                                        <span className="text-[--color-muted-foreground]">
                                                                            {" "}
                                                                            ({actor.roll_number})
                                                                        </span>
                                                                    )}
                                                                    {section && (
                                                                        <span className="text-[--color-muted-foreground]">
                                                                            {" "}
                                                                            of Sec {section}
                                                                        </span>
                                                                    )}{" "}
                                                                    <span className="text-[--color-muted-foreground]">
                                                                        {actionLabel(log.action)}
                                                                    </span>
                                                                </>
                                                            ) : (
                                                                <span className="text-[--color-muted-foreground] italic">
                                                                    System — {actionLabel(log.action)}
                                                                </span>
                                                            )}
                                                        </p>
                                                        <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                                                            {timeStr}
                                                        </p>
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    <Pagination
                                        currentPage={auditPage}
                                        totalPages={auditTotalPages}
                                        onPageChange={setAuditPage}
                                        totalItems={logs.length}
                                        itemsPerPage={PAGE_SIZE}
                                    />
                                </>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* ── Developer Page Visitors ───────────────────────────── */}
                <div className="mt-8">
                    <div>
                        <h2 className="text-xl font-semibold">Developer Page Visitors</h2>
                        <p className="text-sm text-[--color-muted-foreground] mt-0.5">
                            Everyone who visited the /about developer page
                        </p>
                    </div>

                    {visitsLoading && (
                        <div className="mt-4">
                            <TableSkeleton cols={3} rows={4} />
                        </div>
                    )}

                    {visitsError && (
                        <div className="mt-4">
                            <ErrorState error={visitsError} onRetry={visitsRefetch} type="server" />
                        </div>
                    )}

                    {!visitsLoading && !visitsError && (
                        <Card className="mt-4">
                            <CardContent className="p-0">
                                {visits.length === 0 ? (
                                    <p className="px-6 py-8 text-center text-sm text-[--color-muted-foreground]">
                                        No visits recorded yet.
                                    </p>
                                ) : (
                                    <>
                                        <ul className="divide-y divide-[--color-border]">
                                            {visitsPageData.map((visit) => {
                                                const timeStr = new Date(visit.created_at).toLocaleString(
                                                    "en-GB",
                                                    {
                                                        day:    "2-digit",
                                                        month:  "short",
                                                        year:   "numeric",
                                                        hour:   "2-digit",
                                                        minute: "2-digit",
                                                    }
                                                );
                                                return (
                                                    <li key={visit.id} className="flex items-start gap-4 px-6 py-4">
                                                        <Badge
                                                            variant={visit.visitor_id ? "default" : "secondary"}
                                                            className="mt-0.5 shrink-0 text-[10px] uppercase tracking-wide"
                                                        >
                                                            {visit.visitor_role ?? "Anonymous"}
                                                        </Badge>

                                                        <div className="flex-1 min-w-0">
                                                            <p className="text-sm leading-snug">
                                                                <span className="font-semibold">
                                                                    {visit.visitor_name ?? "Anonymous visitor"}
                                                                </span>
                                                                <span className="text-[--color-muted-foreground]">
                                                                    {" "}viewed the developer page
                                                                </span>
                                                            </p>
                                                            <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                                                                {timeStr} · IP: {visit.ip_address}
                                                            </p>
                                                        </div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        <Pagination
                                            currentPage={visitsPage}
                                            totalPages={visitsTotalPages}
                                            onPageChange={setVisitsPage}
                                            totalItems={visits.length}
                                            itemsPerPage={PAGE_SIZE}
                                        />
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </ErrorBoundary>
    );
}
