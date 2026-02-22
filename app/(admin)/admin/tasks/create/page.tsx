"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, CheckSquare, Square } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Section = {
  id: string;
  name: string;
  batch: string;
};

export default function CreateTaskPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [guidelines, setGuidelines] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchingSections, setFetchingSections] = useState(true);

  useEffect(() => {
    fetch("/api/admin/sections")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ sections?: Section[] }>;
      })
      .then((d) => setSections(d.sections ?? []))
      .catch(() => toast.error("Failed to load sections"))
      .finally(() => setFetchingSections(false));
  }, []);

  const toggleSection = (id: string) => {
    setSelectedSections((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("description", description);
      formData.append("deadline", new Date(deadline).toISOString());
      if (guidelines) formData.append("guidelines", guidelines);
      if (pdfFile) formData.append("pdf", pdfFile);

      // Add selected sections
      selectedSections.forEach((id) => {
        formData.append("sectionIds", id);
      });

      const res = await fetch("/api/admin/tasks", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        error?: string;
        task?: { id: string };
      };

      if (!res.ok) {
        toast.error(data.error ?? "Failed to create task");
        return;
      }
      toast.success("Task created and assigned");
      router.push("/admin/dashboard");
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl pb-10">
      <h1 className="text-2xl font-semibold mb-4">Create Task</h1>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Task Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={200}
                placeholder="Enter task title"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                className="flex min-h-[100px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                maxLength={5000}
                placeholder="Describe the task..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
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
                <Label htmlFor="pdf">PDF (optional, max 20 MB)</Label>
                <Input
                  id="pdf"
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="guidelines">Guidelines (optional)</Label>
              <textarea
                id="guidelines"
                className="flex min-h-[80px] w-full rounded-md border border-[--color-input] bg-[--color-background] px-3 py-2 text-sm placeholder:text-[--color-muted-foreground] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={guidelines}
                onChange={(e) => setGuidelines(e.target.value)}
                maxLength={5000}
                placeholder="Include any specific instructions"
              />
            </div>

            <div className="space-y-3">
              <Label>Assign to Sections</Label>
              {fetchingSections ? (
                <div className="flex items-center text-sm text-[--color-muted-foreground]">
                  <Loader2 size={14} className="animate-spin mr-2" />
                  Loading sections...
                </div>
              ) : sections.length === 0 ? (
                <p className="text-sm text-[--color-destructive]">
                  No sections found. Create sections first.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1 border border-[--color-border] rounded-md bg-[--color-muted]/10">
                  {sections.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleSection(s.id)}
                      className="flex items-center gap-2 p-2 rounded-md hover:bg-[--color-muted]/20 text-left transition-colors"
                    >
                      {selectedSections.includes(s.id) ? (
                        <CheckSquare
                          size={16}
                          className="text-[--color-primary]"
                        />
                      ) : (
                        <Square
                          size={16}
                          className="text-[--color-muted-foreground]"
                        />
                      )}
                      <span className="text-sm font-medium">
                        {s.name}{" "}
                        <span className="text-[10px] text-[--color-muted-foreground]">
                          ({s.batch})
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-[--color-muted-foreground]">
                {selectedSections.length} section(s) selected. Evaluations will
                be automatically created for all students in these sections.
              </p>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={loading || fetchingSections}
            >
              {loading && <Loader2 className="animate-spin mr-2" size={16} />}
              {loading ? "Creating & Assigning…" : "Create & Deploy Task"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
