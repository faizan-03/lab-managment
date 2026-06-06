"use client";

/**
 * components/wrapup/HallOfFameList.tsx
 *
 * Premium Hall of Fame display, shared by the student wrap-up hub
 * (FarewellHub) and the admin wrap-up page — a single source of truth so the
 * two views never drift apart. Renders a top-3 podium with progress-ring
 * avatars and professional rank insignia, then a tiered ranked list
 * (Top 10 / Top 20 / Top 30) for everyone else.
 *
 * Data comes from GET /api/student/hall-of-fame → leaderboardService.getHallOfFame
 * (top 30 students with grade C and above, ranked globally by overall %).
 */

import { Fragment, useEffect, useState } from "react";
import { Crown, Medal, Award, Star, CalendarCheck, Target, BadgeCheck, Clock, RefreshCw, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { LEADERBOARD_FINAL_ISO, LEADERBOARD_FINAL_LABEL, LABTRACK_GRADE_NOTE } from "@/lib/quiz/config";

export type HofStudent = {
  rank: number;
  studentId: string;
  name: string;
  rollNumber: string | null;
  section: string | null;
  overallPct: number;
  letter: string;
  badges: string[];
};

type Accent = {
  ring: string; // colour of the progress arc
  border: string;
  card: string; // gradient tint
  glow: string;
  chip: string; // insignia / grade-pill gradient
  avatar: string; // avatar gradient
  label: string;
  title: string;
};

const PODIUM: Record<1 | 2 | 3, Accent> = {
  1: {
    ring: "#fbbf24",
    border: "border-amber-400/45",
    card: "from-amber-500/[0.18] via-amber-400/[0.05]",
    glow: "shadow-[0_12px_46px_-14px_rgba(251,191,36,0.6)]",
    chip: "from-amber-300 to-amber-500 text-amber-950",
    avatar: "from-amber-300 to-amber-600",
    label: "text-amber-300",
    title: "Champion",
  },
  2: {
    ring: "#cbd5e1",
    border: "border-slate-300/35",
    card: "from-slate-300/[0.1] via-slate-300/[0.03]",
    glow: "shadow-[0_10px_34px_-16px_rgba(203,213,225,0.45)]",
    chip: "from-slate-200 to-slate-400 text-slate-900",
    avatar: "from-slate-300 to-slate-500",
    label: "text-slate-300",
    title: "Runner-up",
  },
  3: {
    ring: "#fb923c",
    border: "border-orange-500/35",
    card: "from-orange-600/[0.13] via-orange-500/[0.03]",
    glow: "shadow-[0_10px_34px_-16px_rgba(251,146,60,0.45)]",
    chip: "from-orange-300 to-orange-500 text-orange-950",
    avatar: "from-orange-300 to-orange-600",
    label: "text-orange-300",
    title: "Third place",
  },
};

const RANK_ICON: Record<1 | 2 | 3, LucideIcon> = { 1: Crown, 2: Medal, 3: Award };

/** Per-letter accent for the ranked-list pills + progress bars. */
function gradeColor(letter: string): { pill: string; bar: string; ring: string } {
  switch (letter) {
    case "A": return { pill: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30", bar: "from-emerald-500 to-emerald-300", ring: "#34d399" };
    case "B": return { pill: "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30", bar: "from-sky-500 to-sky-300", ring: "#38bdf8" };
    case "C": return { pill: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30", bar: "from-amber-500 to-amber-300", ring: "#fbbf24" };
    case "D": return { pill: "bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/30", bar: "from-orange-500 to-orange-300", ring: "#fb923c" };
    default:  return { pill: "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30", bar: "from-rose-500 to-rose-300", ring: "#fb7185" };
  }
}

/** Maps a backend badge label (may carry a legacy emoji) to a professional icon. */
function badgeMeta(label: string): { Icon: LucideIcon; text: string } {
  const text = label.replace(/[^\x00-\x7F]+/g, "").trim(); // strip emoji
  const l = text.toLowerCase();
  if (l.includes("top of class"))      return { Icon: Crown, text };
  if (l.includes("a grade"))           return { Icon: Star, text };
  if (l.includes("perfect attendance")) return { Icon: CalendarCheck, text };
  if (l.includes("task champion"))     return { Icon: Target, text };
  return { Icon: BadgeCheck, text: text || label };
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Live ticking countdown to when the final leaderboard locks. */
function FinalLockCountdown() {
  const [left, setLeft] = useState(() => new Date(LEADERBOARD_FINAL_ISO).getTime() - Date.now());
  useEffect(() => {
    const id = setInterval(() => setLeft(new Date(LEADERBOARD_FINAL_ISO).getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (left <= 0) {
    return <span className="font-semibold text-emerald-300">Final standings are locked</span>;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const clock = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;
  return (
    <>Final leaderboard locks in <span className="font-semibold tabular-nums text-[--color-foreground]">{clock}</span></>
  );
}

/** Prestige tiers for ranks beyond the podium — each gets its own card treatment. */
type TierKey = "top5" | "top10" | "top20" | "top30";

function tierKey(rank: number): TierKey {
  if (rank <= 5) return "top5";
  if (rank <= 10) return "top10";
  if (rank <= 20) return "top20";
  return "top30";
}

const TIER: Record<TierKey, {
  label: string;
  border: string;
  cardBg: string; // full background gradient ending in the card colour
  bar: string;    // left accent bar gradient
  dot: string;    // rank-number circle
  labelColor: string;
  glow: string;
  avatar: number;
}> = {
  top5: {
    label: "Top 5",
    border: "border-violet-400/35",
    cardBg: "bg-gradient-to-r from-violet-500/[0.12] via-[--color-card] to-[--color-card]",
    bar: "from-violet-400 to-fuchsia-500",
    dot: "bg-violet-500/20 text-violet-200 ring-1 ring-violet-400/30",
    labelColor: "text-violet-300",
    glow: "shadow-[0_6px_26px_-14px_rgba(167,139,250,0.55)]",
    avatar: 44,
  },
  top10: {
    label: "Top 10",
    border: "border-sky-400/30",
    cardBg: "bg-gradient-to-r from-sky-500/[0.09] via-[--color-card] to-[--color-card]",
    bar: "from-sky-400 to-cyan-500",
    dot: "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/30",
    labelColor: "text-sky-300",
    glow: "",
    avatar: 40,
  },
  top20: {
    label: "Top 20",
    border: "border-slate-400/20",
    cardBg: "bg-gradient-to-r from-slate-400/[0.06] via-[--color-card] to-[--color-card]",
    bar: "from-slate-400/80 to-slate-500/80",
    dot: "bg-slate-500/20 text-slate-300",
    labelColor: "text-slate-300",
    glow: "",
    avatar: 40,
  },
  top30: {
    label: "Top 30",
    border: "border-[--color-border]",
    cardBg: "bg-[--color-card]",
    bar: "",
    dot: "bg-black/25 text-[--color-muted-foreground]",
    labelColor: "text-[--color-muted-foreground]",
    glow: "",
    avatar: 40,
  },
};

/** Avatar with a conic-gradient progress ring (no SVG needed). */
function RingAvatar({
  name, pct, ringColor, gradient, size,
}: {
  name: string; pct: number; ringColor: string; gradient: string; size: number;
}) {
  const inner = size - 7;
  const face = inner - 6;
  return (
    <div
      className="grid shrink-0 place-items-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(${ringColor} ${pct}%, rgba(255,255,255,0.10) ${pct}%)` }}
      aria-hidden
    >
      <div className="grid place-items-center rounded-full bg-[--color-card]" style={{ width: inner, height: inner }}>
        <div
          className={cn("grid place-items-center rounded-full bg-gradient-to-br font-extrabold text-black/80", gradient)}
          style={{ width: face, height: face, fontSize: size * 0.3 }}
        >
          {initials(name)}
        </div>
      </div>
    </div>
  );
}

function PodiumCard({ s }: { s: HofStudent }) {
  const a = PODIUM[(s.rank as 1 | 2 | 3)] ?? PODIUM[3];
  const first = s.rank === 1;
  const Insignia = RANK_ICON[(s.rank as 1 | 2 | 3)] ?? Award;
  return (
    <div
      className={cn(
        "relative flex flex-col items-center rounded-2xl border bg-gradient-to-b to-[--color-card] px-4 text-center transition-transform duration-300 hover:-translate-y-1",
        a.border, a.card, a.glow,
        // Champion is taller and sits first/centre on desktop; siblings drop to align bottoms.
        first ? "order-1 pb-6 pt-8 sm:order-2" : "pb-5 pt-6",
        s.rank === 2 ? "order-2 sm:order-1 sm:mb-2" : "",
        s.rank === 3 ? "order-3 sm:order-3 sm:mb-2" : "",
      )}
    >
      {first && (
        <Crown
          className="absolute left-1/2 -top-3.5 h-7 w-7 -translate-x-1/2 fill-amber-300/30 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.6)]"
          strokeWidth={1.75}
        />
      )}

      <div className={cn("absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br shadow-sm", a.chip)}>
        <Insignia className="h-4 w-4" strokeWidth={2} />
      </div>
      <span className={cn("absolute right-3 top-3 text-[10px] font-bold uppercase tracking-wider", a.label)}>{a.title}</span>

      <RingAvatar name={s.name} pct={s.overallPct} ringColor={a.ring} gradient={a.avatar} size={first ? 80 : 68} />

      <p className="mt-3 w-full truncate text-sm font-bold text-[--color-foreground]" title={s.name}>{s.name}</p>
      <p className="w-full truncate text-[11px] text-[--color-muted-foreground]">
        {[s.rollNumber, s.section].filter(Boolean).join(" · ") || "—"}
      </p>

      <div className="mt-2 flex items-baseline gap-1">
        <span className="text-3xl font-extrabold tabular-nums text-[--color-foreground]">{s.overallPct}</span>
        <span className="text-sm font-semibold text-[--color-muted-foreground]">%</span>
      </div>
      <span className={cn("mt-1 rounded-full bg-gradient-to-r px-3 py-0.5 text-xs font-bold shadow-sm", a.chip)}>
        Grade {s.letter}
      </span>

      {/* Premium leaderboard underline — accent line per rank, animated sheen for #1 */}
      <div
        className="pointer-events-none absolute inset-x-3 bottom-0 h-[3px] overflow-hidden rounded-full"
        style={{ background: `linear-gradient(90deg, transparent, ${a.ring}, transparent)` }}
      >
        {first && (
          <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/80 to-transparent" />
        )}
      </div>
    </div>
  );
}

function RankRow({ s, tier }: { s: HofStudent; tier: TierKey }) {
  const g = gradeColor(s.letter);
  const t = TIER[tier];
  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 overflow-hidden rounded-xl border p-3 transition-all duration-200 hover:-translate-y-px",
        t.border, t.cardBg, t.glow,
      )}
    >
      {t.bar && <span className={cn("absolute inset-y-0 left-0 w-[3px] bg-gradient-to-b", t.bar)} />}

      <div className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums", t.dot)}>
        {s.rank}
      </div>
      <RingAvatar name={s.name} pct={s.overallPct} ringColor={g.ring} gradient="from-slate-500 to-slate-700" size={t.avatar} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[--color-foreground]">{s.name}</p>
        <p className="truncate text-[11px] text-[--color-muted-foreground]">
          {[s.rollNumber, s.section].filter(Boolean).join(" · ") || "—"}
        </p>
        <div className="mt-1.5 h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-white/10">
          <div className={cn("h-full rounded-full bg-gradient-to-r", g.bar)} style={{ width: `${s.overallPct}%` }} />
        </div>
      </div>

      <div className="hidden items-center gap-1.5 md:flex">
        {s.badges.slice(0, 3).map((b) => {
          const { Icon, text } = badgeMeta(b);
          return (
            <span key={b} title={text} className="grid place-items-center">
              <Icon className="h-4 w-4 text-[--color-muted-foreground]" />
            </span>
          );
        })}
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-sm font-bold tabular-nums text-[--color-foreground]">{s.overallPct}%</span>
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", g.pill)}>{s.letter}</span>
      </div>
    </div>
  );
}

function TierDivider({ label, color }: { label: string; color: string }) {
  return (
    <div className="flex items-center gap-3 pt-3">
      <span className={cn("text-[11px] font-semibold uppercase tracking-wider", color)}>{label}</span>
      <div className="h-px flex-1 bg-gradient-to-r from-[--color-border] to-transparent" />
    </div>
  );
}

export function HallOfFameList({ students, onRefresh, refreshing }: { students: HofStudent[]; onRefresh?: () => void; refreshing?: boolean }) {
  // Status bar: live countdown + refresh, shown above whatever content follows.
  const statusBar = (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[--color-border] bg-[--color-card] px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] text-[--color-muted-foreground]">
          <Clock size={12} /> <FinalLockCountdown /> <span className="opacity-70">· {LEADERBOARD_FINAL_LABEL}</span>
        </span>
        {onRefresh && (
          <button onClick={onRefresh} disabled={refreshing}
            className="flex items-center gap-1.5 rounded-md border border-[--color-border] px-2.5 py-1 text-[11px] font-medium text-[--color-foreground] transition-colors hover:bg-[hsl(220_16%_16%)] disabled:opacity-50">
            <RefreshCw size={12} className={cn(refreshing && "animate-spin")} /> Refresh
          </button>
        )}
      </div>
      <p className="flex items-start gap-1.5 px-1 text-[11px] text-[--color-muted-foreground]">
        <Info size={12} className="mt-0.5 shrink-0" /> {LABTRACK_GRADE_NOTE}
      </p>
    </div>
  );

  if (students.length === 0) {
    return (
      <div className="space-y-3">
        {statusBar}
        <div className="grid place-items-center rounded-xl border border-dashed border-[--color-border] bg-[--color-card] p-10 text-center">
          <Award className="mb-2 h-8 w-8 text-[--color-muted-foreground]" />
          <p className="text-sm text-[--color-muted-foreground]">No entries to celebrate yet.</p>
        </div>
      </div>
    );
  }

  const top = students.slice(0, 3);
  const rest = students.slice(3);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {statusBar}
      <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3 sm:items-end">
        {top.map((s) => <PodiumCard key={s.studentId} s={s} />)}
      </div>

      {rest.length > 0 && (
        <div className="space-y-2">
          {rest.map((s, i) => {
            const tk = tierKey(s.rank);
            const showTier = i === 0 || tierKey(rest[i - 1].rank) !== tk;
            return (
              <Fragment key={s.studentId}>
                {showTier && <TierDivider label={TIER[tk].label} color={TIER[tk].labelColor} />}
                <RankRow s={s} tier={tk} />
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
