"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
    User,
    Calendar,
    CheckCircle2,
    XCircle,
    Clock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CardSkeleton } from "@/components/ui/skeleton";
import { useRequests } from "@/hooks/useAdminData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { clearApiCache } from "@/hooks/useApi";

export default function AdminRequestsPage() {
    const { data, loading, error, refetch } = useRequests();
    const studentReqs = data?.studentRequests ?? [];
    const correctionReqs = data?.correctionRequests ?? [];

    const [reviewing, setReviewing] = useState<string | null>(null);

    async function review(
        requestId: string,
        decision: "APPROVED" | "REJECTED",
        type: "student" | "attendance"
    ) {
        setReviewing(requestId);

        try {
            const res = await fetch(`/api/admin/requests?type=${type}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ requestId, decision }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({ error: undefined }));
                toast.error(data.error ?? "Failed");
                return;
            }

            toast.success(`Request ${decision.toLowerCase()}`);

            // Clear cache and refetch
            clearApiCache("admin-requests");
            refetch();
        } catch {
            toast.error("Network error");
        } finally {
            setReviewing(null);
        }
    }

    return (
        <ErrorBoundary>
            <div className="max-w-4xl space-y-10">
                <div>
                    <h1 className="text-2xl font-bold text-[--color-foreground]">
                        Pending Requests
                    </h1>
                    <p className="text-sm text-[--color-muted-foreground] mt-1">
                        Review and action student registration and attendance correction
                        requests
                    </p>
                </div>

                {/* Error state — short-circuit so empty-state sections are hidden */}
                {error && <ErrorState error={error} onRetry={refetch} type="server" />}

                {/* Student Requests */}
                {!error && <><section className="space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="bg-blue-500/10 p-2 rounded-lg text-blue-500">
                            <User size={20} />
                        </div>
                        <h2 className="text-lg font-semibold text-[--color-foreground]">
                            Student Requests
                            {!loading && (
                                <Badge variant="secondary" className="ml-2 bg-[--color-muted]">
                                    {studentReqs.length}
                                </Badge>
                            )}
                        </h2>
                    </div>

                    {loading ? (
                        <div className="space-y-4">
                            <CardSkeleton />
                            <CardSkeleton />
                        </div>
                    ) : studentReqs.length === 0 ? (
                        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-8 text-center">
                            <p className="text-sm text-[--color-muted-foreground]">
                                No pending student requests.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4">
                            {studentReqs.map((r) => (
                                <Card
                                    key={r.id}
                                    className="overflow-hidden border-[--color-border]"
                                >
                                    <CardContent className="p-0">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
                                            <div className="space-y-3 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <Badge
                                                        variant="secondary"
                                                        className="bg-blue-500/10 text-blue-500 border-blue-500/20"
                                                    >
                                                        {r.type}
                                                    </Badge>
                                                    <span className="text-sm font-semibold text-[--color-foreground]">
                                                        by {r.submitter.name}
                                                    </span>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-xs font-medium text-[--color-muted-foreground] flex items-center gap-1.5 font-mono uppercase">
                                                        Section:{" "}
                                                        <span className="text-[--color-foreground]">
                                                            {r.section.name} ({r.section.batch})
                                                        </span>
                                                    </p>
                                                    <div className="mt-3">
                                                        <p className="text-[10px] font-bold text-[--color-muted-foreground] uppercase tracking-wider mb-1.5 opacity-50">
                                                            Request Payload
                                                        </p>
                                                        <pre className="text-[11px] bg-[--color-muted]/30 rounded-lg p-3 font-mono border border-[--color-border]/50 overflow-x-auto">
                                                            {JSON.stringify(r.payload, null, 2)}
                                                        </pre>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex sm:flex-col gap-2 shrink-0 sm:min-w-[120px]">
                                                <LoadingButton
                                                    size="sm"
                                                    className="flex-1 bg-green-600 hover:bg-green-700 text-white h-9"
                                                    loading={reviewing === r.id}
                                                    icon={<CheckCircle2 size={14} />}
                                                    onClick={() => review(r.id, "APPROVED", "student")}
                                                    aria-label={`Approve request from ${r.submitter.name}`}
                                                >
                                                    Approve
                                                </LoadingButton>
                                                <LoadingButton
                                                    size="sm"
                                                    variant="destructive"
                                                    className="flex-1 h-9"
                                                    loading={reviewing === r.id}
                                                    icon={<XCircle size={14} />}
                                                    onClick={() => review(r.id, "REJECTED", "student")}
                                                    aria-label={`Reject request from ${r.submitter.name}`}
                                                >
                                                    Reject
                                                </LoadingButton>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </section>

                {/* Attendance Correction Requests */}
                <section className="space-y-6">
                    <div className="flex items-center gap-3">
                        <div className="bg-amber-500/10 p-2 rounded-lg text-amber-500">
                            <Calendar size={20} />
                        </div>
                        <h2 className="text-lg font-semibold text-[--color-foreground]">
                            Attendance Correction Requests
                            {!loading && (
                                <Badge variant="secondary" className="ml-2 bg-[--color-muted]">
                                    {correctionReqs.length}
                                </Badge>
                            )}
                        </h2>
                    </div>

                    {loading ? (
                        <div className="space-y-4">
                            <CardSkeleton />
                        </div>
                    ) : correctionReqs.length === 0 ? (
                        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-8 text-center">
                            <p className="text-sm text-[--color-muted-foreground]">
                                No pending correction requests.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4">
                            {correctionReqs.map((r) => (
                                <Card
                                    key={r.id}
                                    className="overflow-hidden border-[--color-border]"
                                >
                                    <CardContent className="p-0">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5">
                                            <div className="space-y-3 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <Badge
                                                        variant="secondary"
                                                        className="bg-amber-500/10 text-amber-500 border-amber-500/20"
                                                    >
                                                        {r.requested_status}
                                                    </Badge>
                                                    <span className="text-sm font-semibold text-[--color-foreground]">
                                                        {r.subject.name}
                                                    </span>
                                                    <span className="text-xs font-mono bg-[--color-muted] px-2 py-0.5 rounded text-[--color-muted-foreground]">
                                                        {r.subject.roll_number}
                                                    </span>
                                                </div>
                                                <div className="space-y-2">
                                                    <div className="flex items-center gap-4 text-xs text-[--color-muted-foreground]">
                                                        <span className="flex items-center gap-1.5">
                                                            <Calendar size={12} />{" "}
                                                            {new Date(
                                                                r.lab_session.session_date
                                                            ).toLocaleDateString()}{" "}
                                                            S{r.lab_session.session_number}
                                                        </span>
                                                        <span className="flex items-center gap-1.5 font-mono bg-red-500/10 text-red-500 px-2 rounded-full py-0.5">
                                                            <Clock size={12} /> Exp:{" "}
                                                            {new Date(r.expires_at).toLocaleString()}
                                                        </span>
                                                    </div>
                                                    <div className="bg-[--color-muted]/30 border border-[--color-border]/50 rounded-lg p-3">
                                                        <p className="text-[10px] font-bold text-[--color-muted-foreground] uppercase tracking-wider mb-1 opacity-50">
                                                            Reason
                                                        </p>
                                                        <p className="text-xs text-[--color-foreground] leading-relaxed italic">
                                                            "{r.reason}"
                                                        </p>
                                                    </div>
                                                    <p className="text-[10px] text-[--color-muted-foreground] flex items-center gap-1.5">
                                                        Requested by:{" "}
                                                        <span className="font-semibold text-[--color-foreground]">
                                                            {r.requestor.name}
                                                        </span>
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex sm:flex-col gap-2 shrink-0 sm:min-w-[120px]">
                                                <LoadingButton
                                                    size="sm"
                                                    className="flex-1 bg-green-600 hover:bg-green-700 text-white h-9"
                                                    loading={reviewing === r.id}
                                                    icon={<CheckCircle2 size={14} />}
                                                    onClick={() =>
                                                        review(r.id, "APPROVED", "attendance")
                                                    }
                                                    aria-label={`Approve attendance correction for ${r.subject.name}`}
                                                >
                                                    Approve
                                                </LoadingButton>
                                                <LoadingButton
                                                    size="sm"
                                                    variant="destructive"
                                                    className="flex-1 h-9"
                                                    loading={reviewing === r.id}
                                                    icon={<XCircle size={14} />}
                                                    onClick={() =>
                                                        review(r.id, "REJECTED", "attendance")
                                                    }
                                                    aria-label={`Reject attendance correction for ${r.subject.name}`}
                                                >
                                                    Reject
                                                </LoadingButton>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </section></>
            }
            </div>
        </ErrorBoundary>
    );
}
