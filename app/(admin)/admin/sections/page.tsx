"use client";

import { useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Plus, FolderOpen, ArrowRight, Trash2, Pencil } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { useSections, type Section } from "@/hooks/useAdminData";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { ErrorState } from "@/components/student/ErrorState";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { clearApiCache } from "@/hooks/useApi";

export default function SectionsPage() {
    const { data, loading, error, refetch } = useSections();
    const sections = data?.sections ?? [];

    const [creating, setCreating] = useState(false);
    const [name, setName] = useState("");
    const [batch, setBatch] = useState("");

    const [sectionToDelete, setSectionToDelete] = useState<Section | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    const [sectionToEdit, setSectionToEdit] = useState<Section | null>(null);
    const [editName, setEditName] = useState("");
    const [editBatch, setEditBatch] = useState("");
    const [isRenaming, setIsRenaming] = useState(false);

    async function handleCreate(e: React.FormEvent) {
        e.preventDefault();
        const trimmedName = name.trim();
        const trimmedBatch = batch.trim();

        if (!trimmedName || !trimmedBatch) {
            toast.error("Name and batch are required");
            return;
        }

        if (trimmedName.length < 2) {
            toast.error("Section name must be at least 2 characters");
            return;
        }

        setCreating(true);
        try {
            const res = await fetch("/api/admin/sections", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: trimmedName, batch: trimmedBatch }),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({ error: undefined }));
                toast.error(data.error ?? "Failed to create");
                return;
            }

            const newSection = await res.json();
            toast.success(`Section "${newSection.section?.name}" created`);
            setName("");
            setBatch("");

            // Clear cache and refetch
            clearApiCache("admin-sections");
            refetch();
        } catch {
            toast.error("Network error");
        } finally {
            setCreating(false);
        }
    }

    async function handleDelete() {
        if (!sectionToDelete) return;
        setIsDeleting(true);

        try {
            const res = await fetch(`/api/admin/sections/${sectionToDelete.id}`, {
                method: "DELETE",
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({ error: undefined }));
                throw new Error(data.error ?? "Failed to delete");
            }

            toast.success(`Section "${sectionToDelete.name}" deleted`);
            setSectionToDelete(null);

            // Clear cache and refetch
            clearApiCache("admin-sections");
            refetch();
        } catch (error: any) {
            toast.error(error.message || "Network error");
        } finally {
            setIsDeleting(false);
        }
    }

    function openRenameDialog(s: Section) {
        setSectionToEdit(s);
        setEditName(s.name);
        setEditBatch(s.batch);
    }

    async function handleRename() {
        if (!sectionToEdit) return;

        const trimmedName = editName.trim();
        const trimmedBatch = editBatch.trim();

        if (!trimmedName && !trimmedBatch) {
            toast.error("Provide a name or batch");
            return;
        }

        if (trimmedName && trimmedName.length < 2) {
            toast.error("Section name must be at least 2 characters");
            return;
        }

        if (
            trimmedName === sectionToEdit.name &&
            trimmedBatch === sectionToEdit.batch
        ) {
            setSectionToEdit(null);
            return;
        }

        setIsRenaming(true);
        try {
            const body: Record<string, string> = {};
            if (trimmedName !== sectionToEdit.name) body.name = trimmedName;
            if (trimmedBatch !== sectionToEdit.batch) body.batch = trimmedBatch;

            const res = await fetch(`/api/admin/sections/${sectionToEdit.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });

            if (!res.ok) {
                const data = await res.json().catch(() => ({ error: undefined }));
                throw new Error(data.error ?? "Failed to update");
            }

            toast.success("Section updated successfully");
            setSectionToEdit(null);

            // Clear cache and refetch
            clearApiCache("admin-sections");
            refetch();
        } catch (error: any) {
            toast.error(error.message || "Network error");
        } finally {
            setIsRenaming(false);
        }
    }

    return (
        <ErrorBoundary>
            <div className="max-w-4xl space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-[--color-foreground]">
                            Sections
                        </h1>
                        <p className="text-sm text-[--color-muted-foreground] mt-1">
                            Manage lab sections and batches
                        </p>
                    </div>
                    <Badge variant="secondary">{sections.length} total</Badge>
                </div>

                {/* Error state */}
                {error && <ErrorState error={error} onRetry={refetch} type="server" />}

                {/* Create form */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Plus size={16} className="text-[--color-primary]" /> New Section
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <form
                            onSubmit={handleCreate}
                            className="flex flex-col sm:flex-row gap-3"
                        >
                            <div className="flex-1 space-y-1.5">
                                <Label htmlFor="sec-name">Section Name</Label>
                                <Input
                                    id="sec-name"
                                    placeholder="e.g. Section A"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    disabled={creating}
                                    minLength={2}
                                    maxLength={100}
                                    required
                                    aria-required="true"
                                />
                            </div>
                            <div className="flex-1 space-y-1.5">
                                <Label htmlFor="sec-batch">Batch</Label>
                                <Input
                                    id="sec-batch"
                                    placeholder="e.g. 2024–2025"
                                    value={batch}
                                    onChange={(e) => setBatch(e.target.value)}
                                    disabled={creating}
                                    maxLength={50}
                                    required
                                    aria-required="true"
                                />
                            </div>
                            <div className="sm:self-end">
                                <LoadingButton
                                    type="submit"
                                    loading={creating}
                                    icon={<Plus size={15} />}
                                    className="w-full sm:w-auto"
                                >
                                    Create
                                </LoadingButton>
                            </div>
                        </form>
                        <p className="mt-2 text-xs text-[--color-muted-foreground]">
                            The section ID is auto-generated — no need to provide one.
                        </p>
                    </CardContent>
                </Card>

                {/* List */}
                {loading ? (
                    <TableSkeleton cols={3} rows={4} />
                ) : sections.length === 0 ? (
                    <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-12 text-center">
                        <FolderOpen
                            size={32}
                            className="mx-auto mb-3 text-[--color-muted-foreground]"
                        />
                        <p className="text-[--color-muted-foreground] text-sm">
                            No sections yet. Create one above.
                        </p>
                    </div>
                ) : (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">All Sections</CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs uppercase tracking-wider">
                                            <th className="text-left px-4 sm:px-6 py-3">Name</th>
                                            <th className="text-left px-4 py-3">Batch</th>
                                            <th className="hidden sm:table-cell text-left px-4 py-3">
                                                ID
                                            </th>
                                            <th className="px-4 py-3" />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sections.map((s) => (
                                            <tr
                                                key={s.id}
                                                className="border-b border-[--color-border] last:border-0 hover:bg-[--color-muted]/20 transition-colors"
                                            >
                                                <td className="px-4 sm:px-6 py-3 font-medium text-[--color-foreground]">
                                                    {s.name}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <Badge variant="secondary">{s.batch}</Badge>
                                                </td>
                                                <td className="hidden sm:table-cell px-4 py-3 font-mono text-[10px] text-[--color-muted-foreground]">
                                                    {s.id}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Link href={`/admin/sections/${s.id}`}>
                                                            <LoadingButton
                                                                variant="ghost"
                                                                size="sm"
                                                                icon={<ArrowRight size={13} />}
                                                            >
                                                                View
                                                            </LoadingButton>
                                                        </Link>
                                                        <LoadingButton
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 w-8 p-0 text-[--color-muted-foreground] hover:bg-[--color-primary]/10 hover:text-[--color-primary]"
                                                            onClick={() => openRenameDialog(s)}
                                                            icon={<Pencil size={14} />}
                                                            title="Rename section"
                                                            aria-label={`Rename ${s.name}`}
                                                        />
                                                        <LoadingButton
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 w-8 p-0 text-[--color-destructive] hover:bg-[--color-destructive]/10 hover:text-[--color-destructive]"
                                                            onClick={() => setSectionToDelete(s)}
                                                            icon={<Trash2 size={14} />}
                                                            title="Delete section"
                                                            aria-label={`Delete ${s.name}`}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Delete dialog */}
                <AlertDialog
                    isOpen={!!sectionToDelete}
                    onClose={() => setSectionToDelete(null)}
                    onConfirm={handleDelete}
                    isLoading={isDeleting}
                    title="Delete Section?"
                    description={`This will permanently delete ${sectionToDelete?.name} (${sectionToDelete?.batch}) and all its associated data (sessions, attendance, assignments). This action cannot be undone.`}
                    confirmText="Delete Section"
                    isDestructive
                />

                {/* Rename dialog */}
                <AlertDialog
                    isOpen={!!sectionToEdit}
                    onClose={() => !isRenaming && setSectionToEdit(null)}
                    onConfirm={handleRename}
                    isLoading={isRenaming}
                    title="Rename Section"
                    description=""
                    confirmText="Save Changes"
                >
                    <div className="space-y-3 mt-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-name">Section Name</Label>
                            <Input
                                id="edit-name"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                disabled={isRenaming}
                                placeholder="Section name"
                                minLength={2}
                                maxLength={100}
                                aria-label="Section name"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="edit-batch">Batch</Label>
                            <Input
                                id="edit-batch"
                                value={editBatch}
                                onChange={(e) => setEditBatch(e.target.value)}
                                disabled={isRenaming}
                                placeholder="Batch"
                                maxLength={50}
                                aria-label="Batch"
                            />
                        </div>
                    </div>
                </AlertDialog>
            </div>
        </ErrorBoundary>
    );
}
