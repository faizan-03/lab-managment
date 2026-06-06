"use client";

/**
 * Admin Wrap-Up hub — settings toggle + admin-only views of everything students
 * submit (feedback named/anonymous, exit-survey aggregates) and the Hall of Fame.
 */

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Settings2, Star, ClipboardList, Trophy, ShieldAlert, AlertTriangle, FileCheck2,
  Loader2, Lock, Unlock, User as UserIcon, EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { HallOfFameList, type HofStudent } from "@/components/wrapup/HallOfFameList";

type Tab = "settings" | "feedback" | "survey" | "quiz" | "requests" | "hof";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "settings", label: "Settings", icon: <Settings2 size={15} /> },
  { id: "feedback", label: "Feedback", icon: <Star size={15} /> },
  { id: "survey", label: "Exit Survey", icon: <ClipboardList size={15} /> },
  { id: "quiz", label: "Quiz", icon: <ShieldAlert size={15} /> },
  { id: "requests", label: "Requests", icon: <FileCheck2 size={15} /> },
  { id: "hof", label: "Hall of Fame", icon: <Trophy size={15} /> },
];

function Loading() {
  return <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>;
}

function StarsRow({ value }: { value: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={14} className={n <= value ? "fill-amber-400 text-amber-400" : "text-[--color-muted-foreground]"} />
      ))}
    </div>
  );
}

function Bar({ label, count, max }: { label: string; count: number; max: number }) {
  const pct = max > 0 ? Math.round((count / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 truncate text-[--color-muted-foreground]">{label}</span>
      <div className="h-3 flex-1 overflow-hidden rounded bg-[hsl(220_16%_18%)]">
        <div className="h-full rounded bg-[hsl(var(--primary))]" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-8 shrink-0 text-right tabular-nums text-[--color-foreground]">{count}</span>
    </div>
  );
}

// ── Settings ───────────────────────────────────────────────────────────────────

function SettingsTab() {
  const [open, setOpen] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/wrap-up-settings")
      .then((r) => r.json())
      .then((d: { settings: { is_open: boolean } }) => setOpen(d.settings.is_open))
      .catch(() => toast.error("Failed to load settings"));
  }, []);

  async function toggle() {
    if (open === null) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/wrap-up-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_open: !open }),
      });
      const d = (await res.json()) as { settings?: { is_open: boolean }; error?: string };
      if (!res.ok || !d.settings) return toast.error(d.error ?? "Failed");
      setOpen(d.settings.is_open);
      toast.success(d.settings.is_open ? "Wrap-up opened for students" : "Wrap-up closed");
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  if (open === null) return <Loading />;

  return (
    <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-5">
      <div className="flex items-center gap-3">
        {open ? <Unlock size={20} className="text-emerald-400" /> : <Lock size={20} className="text-[--color-muted-foreground]" />}
        <div className="flex-1">
          <p className="text-sm font-semibold text-[--color-foreground]">
            Wrap-up window is {open ? "OPEN" : "CLOSED"}
          </p>
          <p className="text-xs text-[--color-muted-foreground]">
            {open
              ? "Students can submit feedback & survey, and see Lab Wrapped + Hall of Fame."
              : "The see-off is hidden from students until you open it."}
          </p>
        </div>
        <Button onClick={toggle} disabled={saving} variant={open ? "destructive" : "default"} className="gap-2">
          {saving ? <Loader2 size={16} className="animate-spin" /> : open ? <Lock size={16} /> : <Unlock size={16} />}
          {open ? "Close" : "Open"} wrap-up
        </Button>
      </div>
    </div>
  );
}

// ── Feedback ───────────────────────────────────────────────────────────────────

type FbItem = { id: string; rating: number; comment: string; created_at: string; isAnonymous: boolean; author: { name: string; roll_number: string | null; section: string | null } | null };
type FbResult = { named: FbItem[]; anonymous: FbItem[]; stats: { total: number; averageRating: number; distribution: Record<string, number> } };

function FeedbackCard({ item }: { item: FbItem }) {
  const meta = item.author ? [item.author.roll_number, item.author.section].filter(Boolean).join(" · ") : "";
  return (
    <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {item.isAnonymous && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
              <EyeOff size={11} /> Anonymous
            </span>
          )}
          {item.author && (
            <>
              <UserIcon size={14} className="text-[--color-muted-foreground]" />
              <span className="text-sm font-semibold text-[--color-foreground]">{item.author.name}</span>
              {meta && <span className="text-[11px] text-[--color-muted-foreground]">{meta}</span>}
            </>
          )}
        </div>
        <StarsRow value={item.rating} />
      </div>
      <p className="whitespace-pre-wrap text-sm text-[--color-foreground]">{item.comment}</p>
    </div>
  );
}

function FeedbackTab() {
  const [data, setData] = useState<FbResult | null>(null);
  const [view, setView] = useState<"named" | "anonymous">("named");

  useEffect(() => {
    fetch("/api/admin/feedback").then((r) => r.json()).then(setData).catch(() => toast.error("Failed to load feedback"));
  }, []);

  if (!data) return <Loading />;
  const list = view === "named" ? data.named : data.anonymous;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-3 text-center">
          <p className="text-2xl font-bold text-[--color-foreground]">{data.stats.total}</p>
          <p className="text-xs text-[--color-muted-foreground]">Total responses</p>
        </div>
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-3 text-center">
          <p className="text-2xl font-bold text-[--color-foreground]">{data.stats.averageRating} / 5</p>
          <p className="text-xs text-[--color-muted-foreground]">Average rating</p>
        </div>
        <div className="col-span-2 rounded-xl border border-[--color-border] bg-[--color-card] p-3 sm:col-span-1">
          <div className="space-y-1">
            {[5, 4, 3, 2, 1].map((n) => (
              <Bar key={n} label={`${n} ★`} count={data.stats.distribution[String(n)] ?? 0} max={data.stats.total} />
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {(["named", "anonymous"] as const).map((v) => (
          <button key={v} onClick={() => setView(v)}
            className={cn("rounded-lg border px-3 py-1.5 text-sm capitalize transition-colors",
              view === v ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)] text-[--color-foreground]"
                : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(220_16%_16%)]")}>
            {v} ({v === "named" ? data.named.length : data.anonymous.length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl border border-[--color-border] bg-[--color-card] p-6 text-center text-sm text-[--color-muted-foreground]">No {view} feedback yet.</p>
      ) : (
        <div className="space-y-2">{list.map((f) => <FeedbackCard key={f.id} item={f} />)}</div>
      )}
    </div>
  );
}

// ── Survey ─────────────────────────────────────────────────────────────────────

type LowRater = { name: string; rollNumber: string | null; section: string | null; rating: number };
type SurveyRespondent = { name: string; rollNumber: string | null; section: string | null; improve: string | null; enjoyed: string | null };
type SurveySummary =
  | { id: string; label: string; type: "rating"; count: number; average: number; distribution: Record<string, number>; lowRaters: LowRater[] }
  | { id: string; label: string; type: "choice"; counts: Record<string, number> }
  | { id: string; label: string; type: "text"; responses: string[] };

function SurveyTab() {
  const [data, setData] = useState<{ total: number; questions: SurveySummary[]; respondents: SurveyRespondent[] } | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/admin/survey").then((r) => r.json()).then(setData).catch(() => toast.error("Failed to load survey"));
  }, []);

  if (!data) return <Loading />;

  const q = query.trim().toLowerCase();
  const respondents = q
    ? data.respondents.filter((r) => [r.name, r.rollNumber, r.section].some((f) => (f ?? "").toLowerCase().includes(q)))
    : data.respondents;

  return (
    <div className="space-y-4">
      <p className="text-sm text-[--color-muted-foreground]">{data.total} response{data.total === 1 ? "" : "s"}</p>
      {data.questions.map((q) => (
        <div key={q.id} className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
          <p className="mb-3 text-sm font-medium text-[--color-foreground]">{q.label}</p>
          {q.type === "rating" && (
            <div className="space-y-1">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs text-[--color-muted-foreground]">Average: {q.average} / 5</p>
                {q.lowRaters.length > 0 && (
                  <span
                    title={q.lowRaters.map((r) => `${r.rating}★ — ${r.name}${r.rollNumber ? ` (${r.rollNumber})` : ""}${r.section ? ` · ${r.section}` : ""}`).join("\n")}
                    className="inline-flex cursor-help items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300"
                  >
                    <AlertTriangle size={11} /> {q.lowRaters.length} low (1–2★) — hover
                  </span>
                )}
              </div>
              {[5, 4, 3, 2, 1].map((n) => <Bar key={n} label={`${n} ★`} count={q.distribution[String(n)] ?? 0} max={q.count} />)}
            </div>
          )}
          {q.type === "choice" && (
            <div className="space-y-1">
              {Object.entries(q.counts).map(([opt, c]) => (
                <Bar key={opt} label={opt} count={c} max={Math.max(1, ...Object.values(q.counts))} />
              ))}
            </div>
          )}
          {q.type === "text" && (
            q.responses.length === 0
              ? <p className="text-xs text-[--color-muted-foreground]">No responses.</p>
              : <ul className="space-y-2">{q.responses.map((r, i) => (
                  <li key={i} className="rounded-lg bg-[hsl(220_16%_16%)] px-3 py-2 text-sm text-[--color-foreground]">{r}</li>
                ))}</ul>
          )}
        </div>
      ))}

      {/* Per-respondent answers (admin-only): identity + the two free-text questions */}
      <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-[--color-foreground]">Responses by student</p>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name / roll / section…"
            className="h-8 w-full max-w-xs text-sm"
          />
        </div>
        {respondents.length === 0 ? (
          <p className="text-xs text-[--color-muted-foreground]">{data.respondents.length === 0 ? "No responses yet." : "No matches."}</p>
        ) : (
          <div className="space-y-2">
            {respondents.map((r, i) => (
              <div key={i} className="rounded-lg border border-[--color-border] bg-[hsl(220_16%_13%)] p-3">
                <p className="text-sm font-semibold text-[--color-foreground]">{r.name}</p>
                <p className="mb-2 text-[11px] text-[--color-muted-foreground]">{[r.rollNumber, r.section].filter(Boolean).join(" · ") || "—"}</p>
                <p className="text-xs text-[--color-foreground]"><span className="text-[--color-muted-foreground]">Improve:</span> {r.improve?.trim() || "—"}</p>
                <p className="mt-1 text-xs text-[--color-foreground]"><span className="text-[--color-muted-foreground]">Enjoyed:</span> {r.enjoyed?.trim() || "—"}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Hall of Fame ──────────────────────────────────────────────────────────────────

function HofTab() {
  const [students, setStudents] = useState<HofStudent[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    return fetch("/api/student/hall-of-fame").then((r) => r.json())
      .then((d: { students: HofStudent[] }) => setStudents(d.students))
      .catch(() => toast.error("Failed to load"));
  }, []);

  useEffect(() => { void load(); }, [load]);

  const refresh = () => { setRefreshing(true); void load().finally(() => setRefreshing(false)); };

  if (!students) return <Loading />;

  return <HallOfFameList students={students} onRefresh={refresh} refreshing={refreshing} />;
}

// ── Quiz results (admin oversight) ──────────────────────────────────────────────────

type QuizRow = {
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  status: "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED";
  bestScore: number | null;
  total: number;
  attemptsUsed: number;
  violations: number;
  lastSubmittedAt: string | null;
};

type ExemptionReq = {
  id: string;
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  presentPct: number | null;
  presentLetter: string | null;
  reason: string | null;
  requestedAt: string;
};

function ExemptionRequests() {
  const [reqs, setReqs] = useState<ExemptionReq[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    () =>
      fetch("/api/admin/quiz/exemptions")
        .then((r) => r.json())
        .then((d: { requests: ExemptionReq[] }) => setReqs(d.requests))
        .catch(() => toast.error("Failed to load skip requests")),
    [],
  );
  useEffect(() => { void load(); }, [load]);

  async function review(id: string, action: "approve" | "reject") {
    setBusy(id);
    try {
      const res = await fetch("/api/admin/quiz/exemptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const d = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) { toast.error(d.error ?? "Action failed"); return; }
      toast.success(action === "approve" ? "Certificate unlocked on present grade." : "Request rejected.");
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (!reqs) return <Loading />;

  if (reqs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-10 text-center">
        <FileCheck2 className="mx-auto mb-2 h-7 w-7 text-[--color-muted-foreground]" />
        <p className="text-sm text-[--color-muted-foreground]">No pending quiz-skip requests.</p>
        <p className="mt-1 text-xs text-[--color-muted-foreground]">When a student requests to skip the quiz, it appears here for approval.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
        <ShieldAlert size={13} /> Quiz-skip requests — {reqs.length} pending
      </p>
      {reqs.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[--color-border] bg-[--color-card] p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[--color-foreground]">{r.name}</p>
            <p className="truncate text-[11px] text-[--color-muted-foreground]">{[r.rollNumber, r.section].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          <span className="text-xs text-[--color-muted-foreground]">
            Present grade: <b className="text-[--color-foreground]">{r.presentPct ?? "—"}%{r.presentLetter ? ` (${r.presentLetter})` : ""}</b>
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => review(r.id, "reject")}>Reject</Button>
            <Button size="sm" disabled={busy === r.id} onClick={() => review(r.id, "approve")}>Approve</Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function QuizResultsTab() {
  const [students, setStudents] = useState<QuizRow[] | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    fetch("/api/admin/quiz").then((r) => r.json())
      .then((d: { students: QuizRow[] }) => setStudents(d.students)).catch(() => toast.error("Failed to load"));
  }, []);

  if (!students) return <Loading />;

  const submitted = students.filter((s) => s.status === "SUBMITTED");
  const avg = submitted.length
    ? Math.round((submitted.reduce((a, s) => a + (s.bestScore ?? 0), 0) / submitted.length) * 10) / 10
    : 0;
  const flagged = students.filter((s) => s.violations > 0).length;

  // Per-section "submitted / total" breakdown.
  const bySection = new Map<string, { submitted: number; total: number }>();
  for (const s of students) {
    const key = s.section ?? "—";
    const cur = bySection.get(key) ?? { submitted: 0, total: 0 };
    cur.total += 1;
    if (s.status === "SUBMITTED") cur.submitted += 1;
    bySection.set(key, cur);
  }

  const q = query.trim().toLowerCase();
  const filtered = q
    ? students.filter((s) =>
        [s.name, s.rollNumber, s.section].some((f) => (f ?? "").toLowerCase().includes(q)),
      )
    : students;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-3 text-center">
          <p className="text-2xl font-bold tabular-nums text-[--color-foreground]">{submitted.length}</p>
          <p className="text-[11px] text-[--color-muted-foreground]">Submitted</p>
        </div>
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-3 text-center">
          <p className="text-2xl font-bold tabular-nums text-[--color-foreground]">{avg}<span className="text-sm text-[--color-muted-foreground]">/{students[0]?.total ?? 20}</span></p>
          <p className="text-[11px] text-[--color-muted-foreground]">Average score</p>
        </div>
        <div className="rounded-xl border border-[--color-border] bg-[--color-card] p-3 text-center">
          <p className={cn("text-2xl font-bold tabular-nums", flagged > 0 ? "text-amber-400" : "text-[--color-foreground]")}>{flagged}</p>
          <p className="text-[11px] text-[--color-muted-foreground]">Flagged (violations)</p>
        </div>
      </div>

      {/* Per-section submitted/total breakdown */}
      <div className="flex flex-wrap gap-2">
        {[...bySection.entries()].map(([section, c]) => (
          <span key={section} className="rounded-full border border-[--color-border] bg-[--color-card] px-2.5 py-1 text-[11px] text-[--color-muted-foreground]">
            {section} — <b className="text-[--color-foreground]">{c.submitted}</b>/{c.total} submitted
          </span>
        ))}
      </div>

      {/* Search */}
      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name, roll number, or section…"
      />

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-[--color-border] bg-[--color-card] p-6 text-center text-sm text-[--color-muted-foreground]">
          {students.length === 0 ? "No students yet." : "No matches."}
        </p>
      ) : filtered.map((s) => (
        <div key={s.studentId} className="flex items-center gap-3 rounded-xl border border-[--color-border] bg-[--color-card] p-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[--color-foreground]">{s.name}</p>
            <p className="truncate text-[11px] text-[--color-muted-foreground]">{[s.rollNumber, s.section].filter(Boolean).join(" · ") || "—"}</p>
          </div>
          {s.attemptsUsed > 0 && (
            <span className="shrink-0 text-[11px] text-[--color-muted-foreground]" title="Attempts used">
              {s.attemptsUsed}/3 tries
            </span>
          )}
          {s.violations > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300" title={`${s.violations} anti-cheat violation(s)`}>
              <AlertTriangle size={12} /> {s.violations}
            </span>
          )}
          {s.status === "SUBMITTED" ? (
            <span className="shrink-0 text-sm font-bold tabular-nums text-[--color-foreground]" title="Best score">{s.bestScore}<span className="text-xs text-[--color-muted-foreground]">/{s.total}</span></span>
          ) : (
            <span className="shrink-0 rounded-full border border-[--color-border] px-2 py-0.5 text-[11px] text-[--color-muted-foreground]">
              {s.status === "IN_PROGRESS" ? "In progress" : "Not started"}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────────

export default function AdminWrapUpPage() {
  const [tab, setTab] = useState<Tab>("settings");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center gap-3">
        <Trophy size={22} className="text-[hsl(var(--primary))]" />
        <div>
          <h1 className="text-xl font-bold text-[--color-foreground]">Wrap-Up</h1>
          <p className="text-xs text-[--color-muted-foreground]">Open the see-off and review everything students share.</p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
              tab === t.id ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)] text-[--color-foreground]"
                : "border-[--color-border] text-[--color-muted-foreground] hover:bg-[hsl(220_16%_16%)]")}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {tab === "settings" && <SettingsTab />}
      {tab === "feedback" && <FeedbackTab />}
      {tab === "survey" && <SurveyTab />}
      {tab === "quiz" && <QuizResultsTab />}
      {tab === "requests" && <ExemptionRequests />}
      {tab === "hof" && <HofTab />}
    </div>
  );
}
