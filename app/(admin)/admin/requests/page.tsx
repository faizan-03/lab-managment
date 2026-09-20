"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
    User,
    Calendar,
    CheckCircle2,
    XCircle,
    Clock,
    Inbox,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { CardSkeleton } from "@/components/ui/skeleton";
import { useRequests } from "@/hooks/useAdminData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { clearApiCache } from "@/hooks/useApi";
import { rise, stagger } from "@/lib/ui/motion";

export default function AdminRequestsPage() {
    const { data, loading, error, refetch } = useRequests();
    const studentReqs = data?.studentRequests ?? [];
    const correctionReqs = data?.correctionRequests ?? [];

    const [reviewing, setReviewing] = useState<string | null>(null);
    const reduce = useReducedMotion();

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
            <div className="max-w-4xl space-y-8">
                <PageHeader
                    title="Pending Requests"
                    description="Review and action student registration and attendance correction requests"
                />

                {/* Error state — short-circuit so empty-state sections are hidden */}
                {error && <ErrorState error={error} onRetry={refetch} type="server" />}

                {!error && <>
                    {/* Student Requests */}
                    <section className="space-y-3">
                        <SectionHeading count={loading ? undefined : studentReqs.length}>
                            <User size={13} /> Student requests
                        </SectionHeading>

                        {loading ? (
                            <div className="space-y-4">
                                <CardSkeleton />
                                <CardSkeleton />
                            </div>
                        ) : studentReqs.length === 0 ? (
                            <EmptyState
                                icon={<Inbox size={20} />}
                                title="No pending student requests."
                                hint="New sign-ups land here for approval. Nothing is waiting on you."
                            />
                        ) : (
                            <motion.div
                                className="grid gap-4"
                                variants={reduce ? undefined : stagger}
                                initial={reduce ? undefined : "hidden"}
                                animate={reduce ? undefined : "show"}
                            >
                                {studentReqs.map((r) => (
                                    <motion.div key={r.id} variants={reduce ? undefined : rise}>
                                        <Card className="overflow-hidden">
                                            <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start">
                                                <div className="min-w-0 flex-1 space-y-3">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Avatar name={r.submitter.name} size="sm" />
                                                        <span className="text-sm font-semibold text-[--color-foreground]">
                                                            {r.submitter.name}
                                                        </span>
                                                        <Badge variant="info">{r.type}</Badge>
                                                    </div>

                                                    <p className="t-caption">
                                                        Section{" "}
                                                        <span className="text-[--color-foreground]">
                                                            {r.section.name} ({r.section.batch})
                                                        </span>
                                                    </p>

                                                    <details className="group/payload">
                                                        <summary className="t-caption cursor-pointer select-none uppercase tracking-wider hover:text-[--color-foreground]">
                                                            Request payload
                                                        </summary>
                                                        <pre className="mt-1.5 overflow-x-auto rounded-lg border border-[--color-border] bg-[hsl(var(--background))] p-3 font-mono text-[11px]">
                                                            {JSON.stringify(r.payload, null, 2)}
                                                        </pre>
                                                    </details>
                                                </div>

                                                <div className="flex shrink-0 gap-2 sm:min-w-[120px] sm:flex-col">
                                                    <LoadingButton
                                                        size="sm"
                                                        variant="success"
                                                        className="flex-1"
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
                                                        className="flex-1"
                                                        loading={reviewing === r.id}
                                                        icon={<XCircle size={14} />}
                                                        onClick={() => review(r.id, "REJECTED", "student")}
                                                        aria-label={`Reject request from ${r.submitter.name}`}
                                                    >
                                                        Reject
                                                    </LoadingButton>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </motion.div>
                                ))}
                            </motion.div>
                        )}
                    </section>

                    {/* Attendance Correction Requests */}
                    <section className="space-y-3">
                        <SectionHeading count={loading ? undefined : correctionReqs.length}>
                            <Calendar size={13} /> Attendance corrections
                        </SectionHeading>

                        {loading ? (
                            <div className="space-y-4">
                                <CardSkeleton />
                            </div>
                        ) : correctionReqs.length === 0 ? (
                            <EmptyState
                                icon={<Inbox size={20} />}
                                title="No pending correction requests."
                                hint="A class admin can ask for an attendance mark to be changed; those requests appear here until they expire."
                            />
                        ) : (
                            <motion.div
                                className="grid gap-4"
                                variants={reduce ? undefined : stagger}
                                initial={reduce ? undefined : "hidden"}
                                animate={reduce ? undefined : "show"}
                            >
                                {correctionReqs.map((r) => (
                                    <motion.div key={r.id} variants={reduce ? undefined : rise}>
                                        <Card className="overflow-hidden">
                                            <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start">
                                                <div className="min-w-0 flex-1 space-y-3">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Avatar name={r.subject.name} size="sm" />
                                                        <span className="text-sm font-semibold text-[--color-foreground]">
                                                            {r.subject.name}
                                                        </span>
                                                        <span className="rounded bg-[hsl(var(--surface-3))] px-2 py-0.5 font-mono text-xs text-[--color-muted-foreground]">
                                                            {r.subject.roll_number}
                                                        </span>
                                                        <Badge variant="warning">{r.requested_status}</Badge>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                        <span className="t-caption flex items-center gap-1.5">
                                                            <Calendar size={12} />
                                                            {new Date(
                                                                r.lab_session.session_date
                                                            ).toLocaleDateString()}{" "}
                                                            S{r.lab_session.session_number}
                                                        </span>
                                                        <span className="flex items-center gap-1.5 rounded-full bg-[hsl(var(--danger-surface))] px-2 py-0.5 text-xs text-[hsl(var(--destructive))]">
                                                            <Clock size={12} /> Expires{" "}
                                                            {new Date(r.expires_at).toLocaleString()}
                                                        </span>
                                                    </div>

                                                    <blockquote className="rounded-lg border-l-2 border-[hsl(var(--accent-role)/0.5)] bg-[hsl(var(--surface-2))] px-3 py-2">
                                                        <p className="text-[10px] font-bold uppercase tracking-wider text-[--color-muted-foreground]">
                                                            Reason
                                                        </p>
                                                        <p className="mt-0.5 text-xs italic leading-relaxed text-[--color-foreground]">
                                                            &ldquo;{r.reason}&rdquo;
                                                        </p>
                                                    </blockquote>

                                                    <p className="t-caption">
                                                        Requested by{" "}
                                                        <span className="font-semibold text-[--color-foreground]">
                                                            {r.requestor.name}
                                                        </span>
                                                    </p>
                                                </div>

                                                <div className="flex shrink-0 gap-2 sm:min-w-[120px] sm:flex-col">
                                                    <LoadingButton
                                                        size="sm"
                                                        variant="success"
                                                        className="flex-1"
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
                                                        className="flex-1"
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
                                            </CardContent>
                                        </Card>
                                    </motion.div>
                                ))}
                            </motion.div>
                        )}
                    </section>
                </>}
            </div>
        </ErrorBoundary>
    );
}
