"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function CreateTaskPage() {
  const router = useRouter();
  const [title,       setTitle]       = useState("");
  const [description, setDescription] = useState("");
  const [deadline,    setDeadline]    = useState("");
  const [guidelines,  setGuidelines]  = useState("");
  const [pdfFile,     setPdfFile]     = useState<File | null>(null);
  const [loading,     setLoading]     = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("title",       title);
      formData.append("description", description);
      formData.append("deadline",    new Date(deadline).toISOString());
      if (guidelines) formData.append("guidelines", guidelines);
      if (pdfFile)    formData.append("pdf", pdfFile);

      const res  = await fetch("/api/admin/tasks", { method: "POST", body: formData });
      const data = await res.json() as { error?: string; task?: { id: string } };

      if (!res.ok) { toast.error(data.error ?? "Failed to create task"); return; }
      toast.success("Task created");
      router.push("/dashboard");
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold mb-4">Create Task</h1>
      <Card>
        <CardHeader><CardTitle className="text-base">Task Details</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                maxLength={5000}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="deadline">Deadline</Label>
              <Input
                id="deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="guidelines">Guidelines (optional)</Label>
              <textarea
                id="guidelines"
                className="flex min-h-[80px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm"
                value={guidelines}
                onChange={(e) => setGuidelines(e.target.value)}
                maxLength={5000}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="pdf">PDF (optional, max 20 MB)</Label>
              <Input
                id="pdf"
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="animate-spin" size={16} />}
              {loading ? "Creating…" : "Create Task"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
