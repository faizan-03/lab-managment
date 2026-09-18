"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Settings = {
  isVisible: boolean;
  showPercentage: boolean;
  showLetterGrade: boolean;
  attendanceMaxPts: number;
};

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => {
        if (!r.ok) throw new Error("HTTP error");
        return r.json() as Promise<Settings>;
      })
      .then((d) => setSettings(d))
      .catch(() => toast.error("Failed to load settings"))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
        toast.error(data.error ?? "Failed to save settings");
        return;
      }

      const data = (await res.json()) as { error?: string };
      toast.success("Settings saved");
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  function Toggle({
    label,
    description,
    checked,
    onChange,
    disabled,
  }: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (v: boolean) => void;
    disabled?: boolean;
  }) {
    return (
      <label className={[
        "flex items-start justify-between gap-4 py-4 cursor-pointer select-none",
        disabled ? "opacity-50 cursor-not-allowed" : "",
      ].join(" ")}>
        <div>
          <p className="text-sm font-medium leading-snug">{label}</p>
          <p className="text-xs text-[--color-muted-foreground] mt-0.5">{description}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          onClick={() => !disabled && onChange(!checked)}
          className={[
            "relative mt-0.5 h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-ring]",
            checked ? "bg-[hsl(var(--primary))]" : "bg-[hsl(220_16%_25%)]",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          ].join(" ")}
        >
          <span
            className={[
              "pointer-events-none block h-5 w-5 rounded-full bg-white shadow-lg transition-transform",
              checked ? "translate-x-5" : "translate-x-0",
            ].join(" ")}
          />
        </button>
      </label>
    );
  }

  return (
    <div className="max-w-2xl pb-10">
      <h1 className="text-2xl font-semibold mb-1">Settings</h1>
      <p className="mb-5 text-sm text-[--color-muted-foreground]">
        Defaults for newly created classes. Each class then carries its own copy, which its
        instructor edits under <span className="text-[--color-foreground]">Classes → Grading</span>.
        Changing anything here does not affect classes that already exist.
      </p>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Grade Visibility</CardTitle>
          <p className="text-xs text-[--color-muted-foreground] mt-0.5">
            What students can see on their dashboard and task pages — applied to classes created
            from now on.
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-[--color-muted-foreground]">
              <Loader2 size={14} className="animate-spin" />
              Loading settings…
            </div>
          ) : !settings ? (
            <p className="text-sm text-[--color-destructive]">Failed to load settings.</p>
          ) : (
            <>
              <div className="divide-y divide-[--color-border]">
                <Toggle
                  label="Show grades to students"
                  description="Master toggle. When off, no grade information is shown to students at all."
                  checked={settings.isVisible}
                  onChange={(v) => setSettings({ ...settings, isVisible: v })}
                />
                <Toggle
                  label="Show percentage score"
                  description="Show the numeric percentage (e.g. 82%) on the student grade card."
                  checked={settings.showPercentage}
                  onChange={(v) => setSettings({ ...settings, showPercentage: v })}
                  disabled={!settings.isVisible}
                />
                <Toggle
                  label="Show letter grade"
                  description="Show the letter grade (e.g. B) alongside the percentage on the student grade card."
                  checked={settings.showLetterGrade}
                  onChange={(v) => setSettings({ ...settings, showLetterGrade: v })}
                  disabled={!settings.isVisible}
                />

                {/* Attendance max points */}
                <div className="flex items-start justify-between gap-4 py-4">
                  <div>
                    <p className="text-sm font-medium leading-snug">Attendance max points per session</p>
                    <p className="text-xs text-[--color-muted-foreground] mt-0.5">
                      Full-mark points awarded per session for a PRESENT student. Late = 60% of max. Default is 5.
                    </p>
                  </div>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    aria-label="Attendance max points per session"
                    className="h-9 w-20 rounded-md border border-[--color-input] bg-[hsl(220_16%_11%)] px-2 text-sm text-center focus:outline-none focus:ring-1 focus:ring-[--color-ring]"
                    value={settings.attendanceMaxPts}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      if (!Number.isNaN(parsed) && parsed > 0) {
                        setSettings({ ...settings, attendanceMaxPts: parsed });
                      }
                    }}
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {saving ? "Saving…" : "Save Settings"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Grade formula info */}
      <Card className="mt-4">
        <CardHeader>
          <CardTitle className="text-base">Grade Formula</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-[--color-muted-foreground] space-y-2">
          <p>The overall lab grade is a weighted average of whichever components have data:</p>
          <div className="rounded-lg border border-[--color-border] bg-[hsl(220_16%_10%)] p-4 font-mono text-xs space-y-1">
            <p>Task %          = sum(scores)  / sum(each task&apos;s total marks) × 100</p>
            <p>Attendance %    = sum(pts)     / (totalSessions × maxPts) × 100</p>
            <p>Quiz %          = correct      / total × 100</p>
            <p className="mt-2">Attendance pts:  PRESENT=maxPts · LATE=maxPts×0.6 · ABSENT=0</p>
            <p className="mt-2 text-[--color-foreground] font-semibold">
              Overall % = Σ(weight × component) / Σ(weight) × 100
            </p>
          </div>
          <p className="text-xs">
            Weights default to 20 attendance / 40 tasks / 40 quiz and are set per class. A
            component with no data — no sessions, no tasks, or a quiz not yet taken — is dropped
            and the remaining weights rescale, so a class without a quiz grades on attendance and
            tasks alone.
          </p>
          <div className="grid grid-cols-5 gap-2 mt-3">
            {[
              { range: "≥ 90%", grade: "A", color: "text-[hsl(152_60%_65%)]" },
              { range: "≥ 80%", grade: "B", color: "text-[hsl(200_80%_65%)]" },
              { range: "≥ 70%", grade: "C", color: "text-[hsl(38_92%_68%)]" },
              { range: "≥ 60%", grade: "D", color: "text-[hsl(25_85%_65%)]" },
              { range: "< 60%", grade: "F", color: "text-[hsl(0_72%_70%)]" },
            ].map(({ range, grade, color }) => (
              <div key={grade} className="rounded-lg border border-[--color-border] p-3 text-center">
                <p className={`text-lg font-bold ${color}`}>{grade}</p>
                <p className="text-[10px] mt-0.5">{range}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
