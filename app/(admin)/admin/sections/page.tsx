"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import Link from "next/link";
import { Plus, Loader2, FolderOpen, ArrowRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { TableSkeleton } from "@/components/ui/skeleton";

type Section = { id: string; name: string; batch: string; created_at: string };

export default function SectionsPage() {
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [batch, setBatch] = useState("");

  function fetchSections() {
    setLoading(true);
    fetch("/api/admin/sections")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sections?: Section[] }>;
      })
      .then((d) => setSections(d.sections ?? []))
      .catch(() => toast.error("Failed to load sections"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    fetchSections();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !batch.trim()) {
      toast.error("Name and batch are required");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/admin/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), batch: batch.trim() }),
      });
      const data = (await res.json()) as { error?: string; section?: Section };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create");
        return;
      }
      toast.success(`Section "${data.section?.name}" created`);
      setName("");
      setBatch("");
      fetchSections();
    } catch {
      toast.error("Network error");
    } finally {
      setCreating(false);
    }
  }

  return (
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
              />
            </div>
            <div className="sm:self-end">
              <Button
                type="submit"
                disabled={creating}
                className="w-full sm:w-auto"
              >
                {creating ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Plus size={15} />
                )}
                Create
              </Button>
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
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[--color-border] text-[--color-muted-foreground] text-xs uppercase tracking-wider">
                  <th className="text-left px-6 py-3">Name</th>
                  <th className="text-left px-4 py-3">Batch</th>
                  <th className="text-left px-4 py-3">ID</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <tr
                    key={s.id}
                    className="border-b border-[--color-border] last:border-0 hover:bg-[--color-muted]/20 transition-colors"
                  >
                    <td className="px-6 py-3 font-medium text-[--color-foreground]">
                      {s.name}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{s.batch}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[10px] text-[--color-muted-foreground]">
                      {s.id}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/admin/sections/${s.id}`}>
                        <Button variant="ghost" size="sm" className="gap-1">
                          View <ArrowRight size={13} />
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
