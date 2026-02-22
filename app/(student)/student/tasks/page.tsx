"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileText, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Task = {
  id: string;
  title: string;
  description: string | null;
  deadline: string | null;
  guidelines: string | null;
  created_at: string;
  status: "PENDING" | "COMPLETE" | "INCOMPLETE";
};

export default function StudentTasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/student/tasks")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ tasks?: Task[] }>;
      })
      .then((d) => setTasks(d.tasks ?? []))
      .catch(() => toast.error("Failed to load tasks"))
      .finally(() => setLoading(false));
  }, []);

  async function openPdf(taskId: string) {
    setDownloading(taskId);
    try {
      const res = await fetch(`/api/student/tasks?taskId=${taskId}`);
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Could not get PDF");
        return;
      }
      if (!data.url) {
        toast.error("Could not get PDF");
        return;
      }
      window.open(data.url, "_blank");
    } catch {
      toast.error("Network error");
    } finally {
      setDownloading(null);
    }
  }

  const statusVariant = (s: string) =>
    s === "COMPLETE"
      ? "success"
      : s === "INCOMPLETE"
        ? "destructive"
        : "secondary";

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">My Tasks</h1>

      {tasks.length === 0 ? (
        <p className="text-sm text-[--color-muted-foreground]">
          No tasks assigned to your section yet.
        </p>
      ) : (
        tasks.map((t) => (
          <Card key={t.id}>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <CardTitle className="text-base">{t.title}</CardTitle>
                  {t.deadline && (
                    <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                      Due {new Date(t.deadline).toLocaleDateString()}
                    </p>
                  )}
                </div>
                <Badge variant={statusVariant(t.status)}>{t.status}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {t.description && (
                <p className="text-sm text-[--color-muted-foreground]">
                  {t.description}
                </p>
              )}
              {t.guidelines && (
                <p className="text-sm italic text-[--color-muted-foreground]">
                  {t.guidelines}
                </p>
              )}
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openPdf(t.id)}
                  disabled={downloading === t.id}
                >
                  {downloading === t.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <FileText size={14} />
                  )}
                  View PDF
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => router.push(`/student/tasks/${t.id}`)}
                >
                  Details
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
