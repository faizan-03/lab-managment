"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  User,
  BarChart3,
  FileText,
  Users,
  Settings,
  Settings2,
  LogOut,
  BookOpen,
  Cpu,
  GraduationCap,
  Info,
  MessageSquare,
  PartyPopper,
  Menu,
  X as XIcon,
  School,
  UserCog,
  History,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  locked?: boolean;
  /** A small pulsing tag (e.g. "New") shown until the user first visits the page. */
  badge?: string;
};

// Bump the version to re-surface the badge after a future update.
const NAV_BADGE_VERSION = "wrapup-v1";
const seenKey = (href: string) => `labtrack:nav-seen:${href}:${NAV_BADGE_VERSION}`;

interface SidebarProps {
  role: "STUDENT" | "CLASSADMIN" | "LAB_ATTENDANT" | "ADMIN";
  /**
   * Whether this student's current term runs the wrap-up module. Terms created
   * after the original cohort do not, so the Farewell tab disappears once a
   * student is promoted rather than offering a quiz for a course they have
   * finished. Defaults to true so non-student roles are unaffected.
   */
  wrapUpEnabled?: boolean;
  isVerified?: boolean;
}

const studentNav: NavItem[] = [
  {
    href: "/student/dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard size={16} />,
  },
  { href: "/student/tasks", label: "Tasks", icon: <BookOpen size={16} /> },
  {
    href: "/student/attendance",
    label: "Attendance",
    icon: <CalendarDays size={16} />,
  },
  {
    href: "/student/task-report",
    label: "Task Report",
    icon: <FileText size={16} />,
  },
  { href: "/student/chat", label: "Messages", icon: <MessageSquare size={16} /> },
  { href: "/student/history", label: "My Record", icon: <History size={16} /> },
  { href: "/student/farewell", label: "Farewell", icon: <PartyPopper size={16} />, badge: "New" },
  { href: "/student/profile", label: "Profile", icon: <User size={16} /> },
];

type NavGroup = {
  label?: string;
  items: NavItem[];
};

const classadminNavGroups: NavGroup[] = [
  {
    label: "Class Admin",
    items: [
      {
        href: "/classadmin/dashboard",
        label: "Dashboard",
        icon: <LayoutDashboard size={16} />,
      },
      {
        href: "/classadmin/attendance/sessions",
        label: "Sessions",
        icon: <CalendarDays size={16} />,
      },
      {
        href: "/classadmin/attendance/requests",
        label: "Session Record",
        icon: <ClipboardList size={16} />,
      },
      {
        href: "/classadmin/students/requests",
        label: "Update Student Data",
        icon: <Users size={16} />,
      },
    ],
  },
  {
    label: "Student View",
    items: [
      {
        href: "/classadmin/student-view/dashboard",
        label: "Dashboard",
        icon: <LayoutDashboard size={16} />,
      },
      {
        href: "/classadmin/student-view/tasks",
        label: "Tasks",
        icon: <BookOpen size={16} />,
      },
      {
        href: "/classadmin/student-view/attendance",
        label: "Attendance",
        icon: <CalendarDays size={16} />,
      },
      {
        href: "/classadmin/student-view/task-report",
        label: "Task Report",
        icon: <FileText size={16} />,
      },
      {
        href: "/classadmin/student-view/history",
        label: "My Record",
        icon: <History size={16} />,
      },
      {
        href: "/classadmin/student-view/chat",
        label: "Messages",
        icon: <MessageSquare size={16} />,
      },
      {
        href: "/classadmin/student-view/farewell",
        label: "Farewell",
        icon: <PartyPopper size={16} />,
        badge: "New",
      },
      {
        href: "/classadmin/student-view/profile",
        label: "Profile",
        icon: <User size={16} />,
      },
    ],
  },
];

const adminNav: NavItem[] = [
  {
    href: "/admin/dashboard",
    label: "Dashboard",
    icon: <LayoutDashboard size={16} />,
  },
  { href: "/admin/students", label: "Students", icon: <Users size={16} /> },
  { href: "/admin/sections", label: "Sections", icon: <Settings size={16} /> },
  { href: "/admin/courses", label: "Courses", icon: <GraduationCap size={16} /> },
  { href: "/admin/classes", label: "Classes", icon: <School size={16} /> },
  { href: "/admin/attendants", label: "Lab Attendants", icon: <UserCog size={16} /> },
  { href: "/admin/tasks", label: "Tasks", icon: <BookOpen size={16} /> },
  {
    href: "/admin/requests",
    label: "Requests",
    icon: <ClipboardList size={16} />,
  },
  {
    href: "/admin/chat",
    label: "Messages",
    icon: <MessageSquare size={16} />,
  },
  {
    href: "/admin/wrap-up",
    label: "Wrap-Up",
    icon: <PartyPopper size={16} />,
    badge: "New",
  },
  {
    href: "/admin/audit-logs",
    label: "Audit Logs",
    icon: <FileText size={16} />,
  },
  {
    href: "/admin/analytics",
    label: "Analytics",
    icon: <BarChart3 size={16} />,
  },
  {
    href: "/admin/class-report",
    label: "Class Report",
    icon: <GraduationCap size={16} />,
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: <Settings2 size={16} />,
  },
];

/**
 * A lab attendant runs the same screens as the admin, minus everything that is
 * global rather than per-class: courses and their rubrics, attendant accounts,
 * the audit log, global grade settings, and the wrap-up module.
 *
 * Every omitted route is also refused server-side — this list decides what is
 * worth showing, never what is permitted.
 */
const ATTENDANT_HIDDEN = new Set([
  // Every action on this page (create, rename, delete) is admin-only; an
  // instructor manages their classes from /admin/classes instead.
  "/admin/sections",
  "/admin/courses",
  "/admin/attendants",
  "/admin/audit-logs",
  "/admin/settings",
  "/admin/wrap-up",
]);

const attendantNav: NavItem[] = adminNav.filter((i) => !ATTENDANT_HIDDEN.has(i.href));

const navByRole: Record<SidebarProps["role"], NavItem[]> = {
  STUDENT: studentNav,
  CLASSADMIN: classadminNavGroups.flatMap((g) => g.items),
  LAB_ATTENDANT: attendantNav,
  ADMIN: adminNav,
};

const roleLabel: Record<SidebarProps["role"], string> = {
  STUDENT: "Student",
  CLASSADMIN: "Class Admin",
  LAB_ATTENDANT: "Lab Attendant",
  ADMIN: "Admin",
};

const roleAccent: Record<SidebarProps["role"], string> = {
  ADMIN: "from-indigo-600 to-violet-600",
  LAB_ATTENDANT: "from-amber-600 to-orange-500",
  CLASSADMIN: "from-sky-600 to-cyan-500",
  STUDENT: "from-emerald-600 to-teal-500",
};

type MeData = { name: string; email: string; avatarUrl: string | null };

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

/** Wrap-up entry points, hidden together when the term does not run the module. */
const WRAPUP_HREFS = new Set(["/student/farewell", "/classadmin/student-view/farewell"]);

export function Sidebar({ role, isVerified = true, wrapUpEnabled = true }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const items = navByRole[role].filter((i) => wrapUpEnabled || !WRAPUP_HREFS.has(i.href));

  const [me, setMe] = useState<MeData | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  // "New" badges already seen (persisted), initialized once from localStorage.
  const [dismissed, setDismissed] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    const s = new Set<string>();
    for (const it of items) {
      if (it.badge && localStorage.getItem(seenKey(it.href)) === "1") s.add(it.href);
    }
    return s;
  });

  // Close sidebar on route change (mobile) — deferred so it isn't a sync setState-in-effect.
  useEffect(() => {
    const id = requestAnimationFrame(() => setMobileOpen(false));
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  // Once the user opens a badged page, dismiss its "New" tag for good.
  useEffect(() => {
    const onPage = items.find(
      (it) => it.badge && (pathname === it.href || pathname.startsWith(it.href + "/")),
    );
    if (!onPage || dismissed.has(onPage.href)) return;
    if (typeof window !== "undefined") localStorage.setItem(seenKey(onPage.href), "1");
    void Promise.resolve().then(() => setDismissed((prev) => new Set(prev).add(onPage.href)));
  }, [pathname, items, dismissed]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (!r.ok) return;
        const d = (await r.json()) as MeData;
        setMe(d);
      })
      .catch(() => undefined);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Logged out");
    router.push("/login");
  }

  return (
    <>
      {/* ── Mobile hamburger button ───────────────────────────────────────── */}
      <button
        onClick={() => setMobileOpen(true)}
        className="fixed top-3 left-3 z-40 flex h-10 w-10 items-center justify-center rounded-lg border border-[--color-border] bg-[--color-card] text-[--color-foreground] shadow-sm md:hidden"
        aria-label="Open navigation"
      >
        <Menu size={18} />
      </button>

      {/* ── Mobile backdrop ───────────────────────────────────────────────── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

    <aside
      className={cn(
        "flex h-full w-60 shrink-0 flex-col",
        // Mobile: slide-in overlay
        "fixed inset-y-0 left-0 z-50 transition-transform duration-300 ease-in-out md:relative md:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
      )}
      style={{
        background: "var(--sidebar-bg)",
        borderRight: "1px solid var(--sidebar-border)",
      }}
    >
      {/* ── Brand ────────────────────────────────────────────────────────── */}
      <div
        className="flex items-center gap-3 px-4 py-5"
        style={{ borderBottom: "1px solid var(--sidebar-border)" }}
      >
        <div className="relative h-9 w-9 shrink-0 rounded-lg overflow-hidden shadow-lg ring-1 ring-white/10">
          <Image
            src="/logo.jpeg"
            alt="LabTrack"
            width={36}
            height={36}
            className="object-cover"
            style={{ mixBlendMode: "lighten" }}
          />
        </div>
        <div className="flex-1">
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--sidebar-text-bright)" }}
          >
            LabTrack
          </p>
          <p
            className="text-[11px] font-medium mt-0.5"
            style={{ color: "var(--sidebar-text)" }}
          >
            {roleLabel[role]} Portal
          </p>
        </div>
        {/* Mobile close button */}
        <button
          onClick={() => setMobileOpen(false)}
          className="md:hidden ml-auto flex h-8 w-8 items-center justify-center rounded-lg text-[--color-muted-foreground] hover:text-[--color-foreground] hover:bg-[--color-accent] transition-colors"
          aria-label="Close navigation"
        >
          <XIcon size={16} />
        </button>
      </div>

      {/* ── Nav label ────────────────────────────────────────────────────── */}
      <div className="px-4 pt-5 pb-1">
        <span
          className="text-[10px] font-semibold uppercase tracking-widest"
          style={{ color: "var(--sidebar-text)" }}
        >
          Navigation
        </span>
      </div>

      {/* ── Nav links ────────────────────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto px-2 pb-2">
        {role === "CLASSADMIN" ? (
          // ClassAdmin: render grouped nav with section labels
          classadminNavGroups
            .map((g) => ({
              ...g,
              items: g.items.filter((i) => wrapUpEnabled || !WRAPUP_HREFS.has(i.href)),
            }))
            .map((group, gi) => (
            <div key={gi} className={gi > 0 ? "mt-3" : ""}>
              {group.label && (
                <div className="px-3 pt-3 pb-1">
                  <span
                    className="text-[10px] font-semibold uppercase tracking-widest"
                    style={{ color: "var(--sidebar-text)" }}
                  >
                    {group.label}
                  </span>
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(item.href + "/");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150"
                      style={
                        isActive
                          ? {
                              background:
                                "linear-gradient(90deg, hsl(var(--primary)/0.25), hsl(var(--primary)/0.05))",
                              color: "hsl(var(--primary-foreground))",
                              boxShadow: "inset 3px 0 0 hsl(var(--primary))",
                            }
                          : { color: "var(--sidebar-text)" }
                      }
                      onMouseEnter={(e) => {
                        if (!isActive) {
                          (e.currentTarget as HTMLElement).style.background =
                            "var(--sidebar-hover-bg)";
                          (e.currentTarget as HTMLElement).style.color =
                            "var(--sidebar-text-bright)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive) {
                          (e.currentTarget as HTMLElement).style.background =
                            "";
                          (e.currentTarget as HTMLElement).style.color =
                            "var(--sidebar-text)";
                        }
                      }}
                    >
                      <span
                        className="shrink-0"
                        style={{
                          color: isActive ? "hsl(var(--primary))" : undefined,
                        }}
                      >
                        {item.icon}
                      </span>
                      <span className="flex-1">{item.label}</span>
                      {item.badge && !dismissed.has(item.href) && !isActive && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase leading-none tracking-wide text-amber-950 shadow-sm animate-pulse">
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))
        ) : (
          // Student / Admin: flat nav list
          <div className="space-y-0.5 pt-1">
            {items.map((item) => {
              const isLocked =
                role === "STUDENT" &&
                !isVerified &&
                item.href !== "/student/profile";
              const isActive =
                pathname === item.href || pathname.startsWith(item.href + "/");

              return (
                <Link
                  key={item.href}
                  href={isLocked ? "#" : item.href}
                  title={isLocked ? "Email verification required" : undefined}
                  onClick={isLocked ? (e) => e.preventDefault() : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150",
                    isLocked && "opacity-40 cursor-not-allowed",
                  )}
                  style={
                    isActive
                      ? {
                          background:
                            "linear-gradient(90deg, hsl(var(--primary)/0.25), hsl(var(--primary)/0.05))",
                          color: "hsl(var(--primary-foreground))",
                          boxShadow: "inset 3px 0 0 hsl(var(--primary))",
                        }
                      : { color: "var(--sidebar-text)" }
                  }
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--sidebar-hover-bg)";
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--sidebar-text-bright)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      (e.currentTarget as HTMLElement).style.background = "";
                      (e.currentTarget as HTMLElement).style.color =
                        "var(--sidebar-text)";
                    }
                  }}
                >
                  <span
                    className="shrink-0 transition-colors"
                    style={{
                      color: isActive ? "hsl(var(--primary))" : undefined,
                    }}
                  >
                    {item.icon}
                  </span>
                  <span className="flex-1">{item.label}</span>
                  {item.badge && !dismissed.has(item.href) && !isActive && (
                    <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-extrabold uppercase leading-none tracking-wide text-amber-950 shadow-sm animate-pulse">
                      {item.badge}
                    </span>
                  )}
                  {isLocked && <span className="text-[10px]">🔒</span>}
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      {/* ── Footer / Logout ───────────────────────────────────────────────── */}
      <div
        className="p-3 space-y-1"
        style={{ borderTop: "1px solid var(--sidebar-border)" }}
      >
        {/* User profile strip */}
        {me && (
          <div
            className="flex items-center gap-3 rounded-lg px-3 py-2"
            style={{ color: "var(--sidebar-text-bright)" }}
          >
            {/* Avatar or initials */}
            <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-[--color-border]">
              {me.avatarUrl ? (
                <img
                  src={me.avatarUrl}
                  alt={me.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div
                  className={cn(
                    "flex h-full w-full items-center justify-center text-[11px] font-bold text-white bg-linear-to-br",
                    roleAccent[role],
                  )}
                >
                  {getInitials(me.name)}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-xs font-semibold leading-tight"
                style={{ color: "var(--sidebar-text-bright)" }}
              >
                {me.name}
              </p>
              <p
                className="truncate text-[10px] leading-tight"
                style={{ color: "var(--sidebar-text)" }}
              >
                {roleLabel[role]}
              </p>
            </div>
          </div>
        )}

        <Link
          href="/about"
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150"
          style={{ color: "var(--sidebar-text)" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background =
              "hsl(245 73% 66% / 0.12)";
            (e.currentTarget as HTMLElement).style.color = "hsl(245 73% 76%)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = "";
            (e.currentTarget as HTMLElement).style.color =
              "var(--sidebar-text)";
          }}
        >
          <Info size={16} />
          <span>About Developer</span>
        </Link>

        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 cursor-pointer"
          style={{ color: "var(--sidebar-text)" }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.background =
              "hsl(0 72% 58% / 0.12)";
            (e.currentTarget as HTMLElement).style.color = "hsl(0 72% 68%)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.background = "";
            (e.currentTarget as HTMLElement).style.color =
              "var(--sidebar-text)";
          }}
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
    </>
  );
}
