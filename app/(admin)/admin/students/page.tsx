"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import {
    Loader2,
    UserPlus,
    Users,
    ChevronLeft,
    Eye,
    ArrowUpCircle,
    ArrowDownCircle,
    Trash2,
    Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select-dark";
import { TableSkeleton, Skeleton } from "@/components/ui/skeleton";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Modal } from "@/components/ui/modal";
import { PageHeader, SectionHeading } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Toolbar, RowActions } from "@/components/ui/toolbar";
import { Avatar } from "@/components/ui/avatar";
import { Tooltip } from "@/components/ui/tooltip";
import { compareRollNumbers } from "@/lib/utils";
import { rise, stagger } from "@/lib/ui/motion";
import { useSections, useStudents, type User } from "@/hooks/useAdminData";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Pagination } from "@/components/admin/Pagination";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

// ── Types ──────────────────────────────────────────────────────────────────────

type UserRole = "STUDENT" | "CLASSADMIN" | "ADMIN";
type DialogConfig = { type: "promote" | "demote" | "delete"; user: User } | null;

// ── Constants ─────────────────────────────────────────────────────────────────

const PAGE_SIZE = 50; // Increased from 10 for better UX

const ROLE_CFG: Record<UserRole, { label: string; variant: "secondary" | "default" | "info" }> = {
    STUDENT: { label: "Student", variant: "secondary" },
    CLASSADMIN: { label: "Class Admin", variant: "default" },
    ADMIN: { label: "Admin", variant: "info" },
};

const BULK_TEXTAREA_CLASS = [
    "flex min-h-22.5 w-full rounded-lg px-3 py-2 font-mono text-sm",
    "border border-[--color-input] bg-[hsl(var(--background))] text-[--color-foreground]",
    "shadow-[inset_0_1px_2px_hsl(220_20%_4%/0.45)]",
    "placeholder:text-[--color-muted-foreground]/70",
    "focus-visible:outline-none focus-visible:border-[hsl(var(--accent-role)/0.7)]",
    "focus-visible:ring-2 focus-visible:ring-[hsl(var(--accent-role)/0.25)]",
].join(" ");

// ── Page ──────────────────────────────────────────────────────────────────────

function AdminStudentsPageContent() {
    // Navigation
    const [view, setView] = useState<"sections" | "students">("sections");
    const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");

    // Debounced search for better performance
    const debouncedSearch = useDebouncedValue(search, 300);

    // Bulk-create form
    const [bulkSectionId, setBulkSectionId] = useState("");
    const [bulkInput, setBulkInput] = useState("");
    const [creating, setCreating] = useState(false);

    // Dialogs + view modal
    const [dialog, setDialog] = useState<DialogConfig>(null);
    const [dialogLoading, setDialogLoading] = useState(false);
    const [viewUser, setViewUser] = useState<User | null>(null);

    const reduce = useReducedMotion();

    // ── Data loading with caching ──────────────────────────────────────────────
    const { data: sectionsData, loading: sectionsLoading, error: sectionsError, refetch: refetchSections } = useSections();
    const { data: usersData, loading: usersLoading, error: usersError, refetch: refetchUsers } = useStudents();

    const sections = sectionsData?.sections ?? [];
    const users = usersData?.users ?? [];
    const loading = sectionsLoading || usersLoading;

    // Set default bulk section
    useEffect(() => {
        if (sections.length > 0 && !bulkSectionId) {
            setBulkSectionId(sections[0].id);
        }
    }, [sections, bulkSectionId]);

    // ── Derived data ────────────────────────────────────────────────────────────
    const sectionCounts = useMemo(() => {
        type Counts = { students: number; admins: number; inactive: number };
        const map: Record<string, Counts> = {};
        for (const u of users) {
            if (!u.section_id) continue;
            if (!map[u.section_id]) map[u.section_id] = { students: 0, admins: 0, inactive: 0 };
            if (!u.is_active) { map[u.section_id].inactive++; continue; }
            if (u.role === "STUDENT") map[u.section_id].students++;
            if (u.role === "CLASSADMIN") map[u.section_id].admins++;
        }
        return map;
    }, [users]);

    const sectionUsers = useMemo(() => {
        if (!activeSectionId) return [];
        const filtered = users.filter((u) => u.section_id === activeSectionId);
        return [...filtered].sort((a, b) =>
            compareRollNumbers(a.roll_number, b.roll_number),
        );
    }, [users, activeSectionId]);

    const filteredUsers = useMemo(() => {
        if (!debouncedSearch) return sectionUsers;
        const q = debouncedSearch.toLowerCase();
        return sectionUsers.filter(
            (u) =>
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.roll_number ?? "").toLowerCase().includes(q),
        );
    }, [sectionUsers, debouncedSearch]);

    const totalPages = Math.ceil(filteredUsers.length / PAGE_SIZE);
    const pageUsers = filteredUsers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const activeSection = sections.find((s) => s.id === activeSectionId);

    // ── Navigation ──────────────────────────────────────────────────────────────
    function openSection(sectionId: string) {
        setActiveSectionId(sectionId);
        setPage(1);
        setSearch("");
        setView("students");
    }

    function backToSections() {
        setView("sections");
        setActiveSectionId(null);
        setPage(1);
        setSearch("");
        setDialog(null);
    }

    // ── Actions ─────────────────────────────────────────────────────────────────
    async function handleDialogConfirm() {
        if (!dialog) return;
        setDialogLoading(true);
        try {
            const actionMap = { promote: "promote", demote: "demote", delete: "delete" } as const;
            const res = await fetch(`/api/admin/students?action=${actionMap[dialog.type]}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ studentId: dialog.user.id }),
            });

            if (res.ok) {
                const msg =
                    dialog.type === "promote" ? `${dialog.user.name} promoted to Class Admin` :
                        dialog.type === "demote" ? `${dialog.user.name} demoted to Student` :
                            `${dialog.user.name} deactivated`;
                toast.success(msg);
                setDialog(null);
                refetchUsers();
            } else {
                const d = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
                toast.error(d.error ?? "Action failed");
            }
        } catch {
            toast.error("Network error");
        } finally {
            setDialogLoading(false);
        }
    }

    async function handleBulkCreate(e: React.FormEvent) {
        e.preventDefault();
        const trimmedSectionId = bulkSectionId.trim();
        const trimmedInput = bulkInput.trim();

        if (!trimmedSectionId) {
            toast.error("Select a section");
            return;
        }

        if (!trimmedInput) {
            toast.error("Enter at least one student");
            return;
        }

        const rows = trimmedInput
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => {
                const parts = l.split(",").map((p) => p.trim());
                return { name: parts[0] ?? "", roll_number: parts[1] ?? "" };
            });

        if (rows.length === 0) {
            toast.error("Enter at least one student");
            return;
        }

        if (rows.some((r) => !r.name || !r.roll_number)) {
            toast.error("Each line must be: Name, RollNumber");
            return;
        }

        if (rows.some((r) => r.name.length < 2)) {
            toast.error("Student names must be at least 2 characters");
            return;
        }

        setCreating(true);
        try {
            const res = await fetch("/api/admin/students", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sectionId: trimmedSectionId, rows }),
            });

            if (!res.ok) {
                const data = (await res.json().catch(() => ({ error: undefined }))) as { error?: string; created?: number; skipped?: string[] };
                toast.error(data.error ?? "Failed to create");
                return;
            }

            const data = (await res.json()) as { error?: string; created?: number; skipped?: string[] };
            toast.success(
                `Created ${data.created} student(s)` +
                (data.skipped?.length ? `, skipped ${data.skipped.length}` : ""),
            );
            setBulkInput("");
            refetchUsers();
        } catch {
            toast.error("Network error");
        } finally {
            setCreating(false);
        }
    }

    // ── Render ──────────────────────────────────────────────────────────────────
    if (loading)
        return (
            <div className="max-w-5xl space-y-6">
                <div className="space-y-2">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-72" />
                </div>
                <Skeleton className="h-44 w-full" />
                <TableSkeleton cols={4} rows={6} />
            </div>
        );

    if (sectionsError || usersError) {
        return (
            <div className="max-w-5xl">
                <EmptyState
                    tone="blocked"
                    title="Couldn’t load students"
                    hint={sectionsError || usersError || undefined}
                    action={
                        <Button onClick={() => { refetchSections(); refetchUsers(); }}>
                            Retry
                        </Button>
                    }
                />
            </div>
        );
    }

    return (
        <div className="max-w-5xl space-y-6">

            {/* ── Confirmation dialog ───────────────────────────────────────────────── */}
            <AlertDialog
                isOpen={!!dialog}
                onClose={() => !dialogLoading && setDialog(null)}
                onConfirm={handleDialogConfirm}
                isLoading={dialogLoading}
                title={
                    dialog?.type === "promote" ? "Promote to Class Admin" :
                        dialog?.type === "demote" ? "Demote to Student" :
                            "Deactivate User"
                }
                description={
                    dialog?.type === "promote"
                        ? `Promote ${dialog?.user.name} to Class Admin? They will gain access to the Class Admin panel and can manage attendance.`
                        : dialog?.type === "demote"
                            ? `Demote ${dialog?.user.name} back to Student? They will lose Class Admin privileges immediately.`
                            : `Deactivate ${dialog?.user.name}? Their account will be disabled and all active sessions revoked. This can be reversed later.`
                }
                confirmText={
                    dialog?.type === "promote" ? "Promote" :
                        dialog?.type === "demote" ? "Demote" :
                            "Deactivate"
                }
                isDestructive={dialog?.type === "delete"}
            />

            {/* ── View user modal ───────────────────────────────────────────────────── */}
            {viewUser && (
                <Modal
                    isOpen
                    onClose={() => setViewUser(null)}
                    title={viewUser.name}
                    description={viewUser.email}
                >
                    <div className="space-y-5">
                        <div className="flex items-center gap-3">
                            <Avatar name={viewUser.name} size="lg" />
                            <div className="flex flex-wrap gap-2">
                                <Badge variant={ROLE_CFG[viewUser.role].variant}>
                                    {ROLE_CFG[viewUser.role].label}
                                </Badge>
                                <Badge variant={viewUser.is_active ? "success" : "destructive"}>
                                    {viewUser.is_active ? "Active" : "Inactive"}
                                </Badge>
                                <Badge variant={viewUser.is_verified ? "success" : "warning"}>
                                    {viewUser.is_verified ? "Verified" : "Unverified"}
                                </Badge>
                            </div>
                        </div>

                        <dl className="space-y-3 text-sm">
                            {[
                                ["Roll No.", viewUser.roll_number ?? "—"],
                                ["WhatsApp", viewUser.whatsapp_number ?? "—"],
                                ["Section",
                                    (() => {
                                        const sec = sections.find((s) => s.id === viewUser.section_id);
                                        return sec ? `${sec.name} (${sec.batch})` : "—";
                                    })()],
                                ["Last Login",
                                    viewUser.last_login_at
                                        ? new Date(viewUser.last_login_at).toLocaleString("en-GB", {
                                            day: "numeric", month: "short", year: "numeric",
                                            hour: "2-digit", minute: "2-digit",
                                        })
                                        : "Never"],
                                ["Joined",
                                    new Date(viewUser.created_at).toLocaleDateString("en-GB", {
                                        day: "numeric", month: "short", year: "numeric",
                                    })],
                            ].map(([label, value]) => (
                                <div key={label} className="flex gap-3">
                                    <dt className="w-24 shrink-0 pt-0.5 text-xs text-[--color-muted-foreground]">
                                        {label}
                                    </dt>
                                    <dd className="break-all font-medium">{value}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                </Modal>
            )}

            {/* ════════════════════════════════════════════════════════════════════════
          VIEW: SECTIONS LIST
      ════════════════════════════════════════════════════════════════════════ */}
            {view === "sections" && (
                <>
                    <PageHeader
                        title="Students"
                        description="Select a section to view and manage its students"
                    />

                    {/* Bulk create */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <UserPlus size={16} className="text-[hsl(var(--accent-role))]" />
                                Add students in bulk
                            </CardTitle>
                            <CardDescription>
                                One student per line. Existing roll numbers are skipped, not overwritten.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleBulkCreate} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="bulkSection">Section</Label>
                                    {sections.length === 0 ? (
                                        <p className="t-caption py-2">
                                            No sections available.{" "}
                                            <a href="/admin/sections" className="text-[hsl(var(--accent-role))] underline">
                                                Create one first →
                                            </a>
                                        </p>
                                    ) : (
                                        <Select
                                            id="bulkSection"
                                            value={bulkSectionId}
                                            onChange={(e) => setBulkSectionId(e.target.value)}
                                            required
                                        >
                                            {sections.map((s) => (
                                                <option key={s.id} value={s.id}>
                                                    {s.name} — {s.batch}
                                                </option>
                                            ))}
                                        </Select>
                                    )}
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="bulkList">Students (one per line: Name, RollNumber)</Label>
                                    <textarea
                                        id="bulkList"
                                        className={BULK_TEXTAREA_CLASS}
                                        value={bulkInput}
                                        onChange={(e) => setBulkInput(e.target.value)}
                                        placeholder={"Ali Khan, 2021-CS-001\nSara Malik, 2021-CS-002"}
                                        required
                                        aria-required="true"
                                        aria-label="Student list (Name, Roll Number per line)"
                                    />
                                </div>
                                <LoadingButton
                                    type="submit"
                                    loading={creating}
                                    loadingText="Creating..."
                                    icon={<UserPlus size={14} />}
                                    disabled={sections.length === 0}
                                >
                                    Create students
                                </LoadingButton>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Section grid */}
                    {sections.length === 0 ? (
                        <EmptyState
                            icon={<Users size={20} />}
                            title="No sections found"
                            hint="Students belong to a section, so make one before adding anybody."
                            action={
                                <Button asChild>
                                    <Link href="/admin/sections">Create a section →</Link>
                                </Button>
                            }
                        />
                    ) : (
                        <section className="space-y-3">
                            <SectionHeading count={sections.length}>Sections</SectionHeading>

                            <motion.div
                                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
                                variants={reduce ? undefined : stagger}
                                initial={reduce ? undefined : "hidden"}
                                animate={reduce ? undefined : "show"}
                            >
                                {sections.map((sec) => {
                                    const c = sectionCounts[sec.id] ?? { students: 0, admins: 0, inactive: 0 };
                                    const total = c.students + c.admins + c.inactive;
                                    return (
                                        <motion.button
                                            key={sec.id}
                                            variants={reduce ? undefined : rise}
                                            onClick={() => openSection(sec.id)}
                                            className="elev-1 elev-hover group rounded-xl border border-[--color-border] p-5 text-left"
                                        >
                                            <div className="mb-4 flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-[--color-foreground] transition-colors group-hover:text-[hsl(var(--accent-role))]">
                                                        {sec.name}
                                                    </p>
                                                    <p className="t-caption mt-0.5">{sec.batch}</p>
                                                </div>
                                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[hsl(var(--accent-role)/0.12)]">
                                                    <Users size={15} className="text-[hsl(var(--accent-role))]" />
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap gap-1.5">
                                                {total === 0 ? (
                                                    <span className="t-caption">No students yet</span>
                                                ) : (
                                                    <>
                                                        <Badge variant="secondary">
                                                            {c.students} student{c.students !== 1 ? "s" : ""}
                                                        </Badge>
                                                        {c.admins > 0 && (
                                                            <Badge>
                                                                {c.admins} class admin{c.admins !== 1 ? "s" : ""}
                                                            </Badge>
                                                        )}
                                                        {c.inactive > 0 && (
                                                            <Badge variant="destructive">{c.inactive} inactive</Badge>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </motion.button>
                                    );
                                })}
                            </motion.div>
                        </section>
                    )}
                </>
            )}

            {/* ════════════════════════════════════════════════════════════════════════
          VIEW: SECTION STUDENTS
      ════════════════════════════════════════════════════════════════════════ */}
            {view === "students" && activeSection && (
                <>
                    <PageHeader
                        title={activeSection.name}
                        description={`Batch ${activeSection.batch} · ${sectionUsers.length} on the roll`}
                        actions={
                            <Button variant="outline" size="sm" onClick={backToSections}>
                                <ChevronLeft size={15} /> All sections
                            </Button>
                        }
                    />

                    <Toolbar
                        end={
                            <span className="t-caption tabular-nums">
                                {filteredUsers.length} user{filteredUsers.length !== 1 ? "s" : ""}
                                {debouncedSearch && debouncedSearch !== search && (
                                    <Loader2 size={12} className="ml-2 inline animate-spin" />
                                )}
                            </span>
                        }
                    >
                        <div className="relative w-full max-w-xs">
                            <Search
                                size={13}
                                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[--color-muted-foreground]"
                            />
                            <Input
                                placeholder="Search by name, email or roll no…"
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                                className="h-8 pl-7 text-sm"
                                aria-label="Search students by name, email or roll number"
                            />
                        </div>
                    </Toolbar>

                    {/* Student list — a table at desktop width, stacked cards on a phone */}
                    {filteredUsers.length === 0 ? (
                        <EmptyState
                            icon={<Users size={20} />}
                            title={search ? "No users match your search." : "No students in this section yet."}
                            hint={
                                search
                                    ? "Try a roll number, or clear the search to see everyone."
                                    : "Add them from the bulk form on the sections view — one line each."
                            }
                            action={
                                search ? (
                                    <Button variant="outline" onClick={() => { setSearch(""); setPage(1); }}>
                                        Clear search
                                    </Button>
                                ) : undefined
                            }
                        />
                    ) : (
                        <Card>
                            <CardContent className="p-0">
                                {/* Column labels, desktop only */}
                                <div className="hidden border-b border-[--color-border] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[--color-muted-foreground] sm:grid sm:grid-cols-[7rem_1fr_9rem_6rem_auto] sm:gap-3">
                                    <span>Roll No.</span>
                                    <span>Name</span>
                                    <span>Role</span>
                                    <span>Status</span>
                                    <span className="text-right">Actions</span>
                                </div>

                                <motion.div
                                    className="divide-y divide-[--color-border]"
                                    variants={reduce ? undefined : stagger}
                                    initial={reduce ? undefined : "hidden"}
                                    animate={reduce ? undefined : "show"}
                                >
                                    {pageUsers.map((u) => {
                                        const roleCfg = ROLE_CFG[u.role];
                                        return (
                                            <motion.div
                                                key={u.id}
                                                variants={reduce ? undefined : rise}
                                                className="group flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-[hsl(var(--surface-2))] sm:grid sm:grid-cols-[7rem_1fr_9rem_6rem_auto] sm:items-center sm:gap-3"
                                            >
                                                <span className="order-2 font-mono text-xs text-[--color-muted-foreground] sm:order-none">
                                                    {u.roll_number ?? "—"}
                                                </span>

                                                <div className="order-1 flex min-w-0 items-center gap-2.5 sm:order-none">
                                                    <Avatar name={u.name} size="sm" />
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium">{u.name}</p>
                                                        <p className="t-caption truncate">{u.email}</p>
                                                    </div>
                                                </div>

                                                <div className="order-3 flex items-center gap-2 sm:order-none sm:contents">
                                                    <Badge variant={roleCfg.variant}>{roleCfg.label}</Badge>
                                                    <Badge variant={u.is_active ? "success" : "destructive"}>
                                                        {u.is_active ? "Active" : "Inactive"}
                                                    </Badge>
                                                </div>

                                                <div className="order-4 sm:order-none sm:justify-self-end">
                                                    <RowActions>
                                                        <Tooltip label="View student details">
                                                            <Button
                                                                size="xs"
                                                                variant="ghost"
                                                                onClick={() => setViewUser(u)}
                                                                aria-label={`View details for ${u.name}`}
                                                            >
                                                                <Eye size={13} />
                                                                View
                                                            </Button>
                                                        </Tooltip>

                                                        {/* Promote (STUDENT → CLASSADMIN) */}
                                                        {u.role === "STUDENT" && u.is_active && (
                                                            <Button
                                                                size="xs"
                                                                variant="outline"
                                                                onClick={() => setDialog({ type: "promote", user: u })}
                                                                aria-label={`Promote ${u.name} to Class Admin`}
                                                            >
                                                                <ArrowUpCircle size={13} />
                                                                Promote
                                                            </Button>
                                                        )}

                                                        {/* Demote (CLASSADMIN → STUDENT) */}
                                                        {u.role === "CLASSADMIN" && (
                                                            <Button
                                                                size="xs"
                                                                variant="outline"
                                                                onClick={() => setDialog({ type: "demote", user: u })}
                                                                aria-label={`Demote ${u.name} to Student`}
                                                            >
                                                                <ArrowDownCircle size={13} />
                                                                Demote
                                                            </Button>
                                                        )}

                                                        {/* Deactivate (not for ADMIN) */}
                                                        {u.role !== "ADMIN" && u.is_active && (
                                                            <Tooltip label="Deactivate this user">
                                                                <Button
                                                                    size="xs"
                                                                    variant="destructive"
                                                                    onClick={() => setDialog({ type: "delete", user: u })}
                                                                    aria-label={`Deactivate ${u.name}`}
                                                                >
                                                                    <Trash2 size={13} />
                                                                </Button>
                                                            </Tooltip>
                                                        )}
                                                    </RowActions>
                                                </div>
                                            </motion.div>
                                        );
                                    })}
                                </motion.div>

                                {/* Pagination */}
                                <Pagination
                                    currentPage={page}
                                    totalPages={totalPages}
                                    onPageChange={setPage}
                                    totalItems={filteredUsers.length}
                                    itemsPerPage={PAGE_SIZE}
                                />
                            </CardContent>
                        </Card>
                    )}
                </>
            )}
        </div>
    );
}

export default function AdminStudentsPage() {
    return (
        <ErrorBoundary>
            <AdminStudentsPageContent />
        </ErrorBoundary>
    );
}
