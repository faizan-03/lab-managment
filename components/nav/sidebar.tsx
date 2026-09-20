"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { useTour } from "@/components/tour/TourProvider";
import { roleAccentClass } from "@/lib/ui/roles";
import {
  LayoutDashboard,
  ClipboardList,
  CalendarDays,
  User,
  BarChart3,
  FileText,
  Users,
  Settings2,
  LogOut,
  BookOpen,
  GraduationCap,
  Info,
  MessageSquare,
  PartyPopper,
  Menu,
  X as XIcon,
  Compass,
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
  { href: "/admin/sections", label: "Classes", icon: <School size={16} /> },
  { href: "/admin/courses", label: "Courses", icon: <GraduationCap size={16} /> },
  { href: "/admin/attendants", label: "Instructors", icon: <UserCog size={16} /> },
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


/**
 * Re-exported from lib/ui/roles so layouts can keep importing it from here.
 * Layouts must put it on the page root: the sidebar alone would tint only
 * itself, leaving every button and focus ring in the content indigo.
 */
export { roleAccentClass };

/**
 * A single navigation entry.
 *
 * Extracted because the grouped (class admin) and flat (everyone else) branches
 * each carried their own copy, and they had already drifted. Hover was also
 * being applied by mutating element.style in onMouseEnter — imperative styling
 * that fights React and cannot respond to focus, so the sidebar was unusable by
 * keyboard. It is plain CSS now.
 *
 * The active state uses --accent-role, so each portal's navigation is tinted
 * with its own colour rather than everyone sharing indigo.
 */
function NavLink({
  item,
  isActive,
  isLocked,
  showBadge,
  onNavigate,
}: {
  item: NavItem;
  isActive: boolean;
  isLocked?: boolean;
  showBadge?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={isLocked ? "#" : item.href}
      title={isLocked ? "Email verification required" : undefined}
      onClick={isLocked ? (e) => e.preventDefault() : onNavigate}
      aria-current={isActive ? "page" : undefined}
      aria-disabled={isLocked || undefined}
      className={cn(
        "group relative flex items-center gap-3 rounded-lg px-3 py-2",
        "text-sm font-medium transition-colors duration-150",
        isActive
          ? "bg-[hsl(var(--accent-role)/0.14)] text-[--color-foreground]"
          : "text-[var(--sidebar-text)] hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-text-bright)]",
        isLocked && "cursor-not-allowed opacity-40",
      )}
    >
      {/* The active marker is its own element so it can animate independently
          of the label, and so the rounded corners stay clean. */}
      {isActive && (
        <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-[hsl(var(--accent-role))]" />
      )}
      <span
        className={cn(
          "shrink-0 transition-colors",
          isActive && "text-[hsl(var(--accent-role))]",
        )}
      >
        {item.icon}
      </span>
      <span className="flex-1 truncate">{item.label}</span>
      {showBadge && (
        <span className="rounded-full bg-[hsl(var(--warning))] px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none tracking-wide text-[hsl(38_90%_12%)]">
          {item.badge}
        </span>
      )}
      {isLocked && <span className="text-[10px]">🔒</span>}
    </Link>
  );
}

type MeData = { name: string; email: string; avatarUrl: string | null };


/** Wrap-up entry points, hidden together when the term does not run the module. */
const WRAPUP_HREFS = new Set(["/student/farewell", "/classadmin/student-view/farewell"]);

export function Sidebar({ role, isVerified = true, wrapUpEnabled = true }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const items = navByRole[role].filter((i) => wrapUpEnabled || !WRAPUP_HREFS.has(i.href));

  const [me, setMe] = useState<MeData | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  // The walkthrough is offered once on first login; this is how anyone finds it
  // again afterwards, which is the difference between a tour and a nag.
  const { start: startTour, available: tourAvailable } = useTour();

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
        className="elev-2 fixed left-3 top-3 z-40 flex h-10 w-10 items-center justify-center rounded-lg border border-[--color-border] text-[--color-foreground] md:hidden"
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
        roleAccentClass[role],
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
        data-tour="brand"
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
          <p className="mt-0.5 text-[11px] font-medium text-[hsl(var(--accent-role))]">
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
                    pathname === item.href || pathname.startsWith(item.href + "/");
                  return (
                    <NavLink
                      key={item.href}
                      item={item}
                      isActive={isActive}
                      showBadge={Boolean(item.badge) && !dismissed.has(item.href) && !isActive}
                      onNavigate={() => setMobileOpen(false)}
                    />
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
                <NavLink
                  key={item.href}
                  item={item}
                  isActive={isActive}
                  isLocked={isLocked}
                  showBadge={Boolean(item.badge) && !dismissed.has(item.href) && !isActive}
                  onNavigate={() => setMobileOpen(false)}
                />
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
            {/* Shared Avatar: one initials-and-colour rule everywhere a person
                appears, instead of this strip having its own. */}
            <Avatar name={me.name} src={me.avatarUrl} size="sm" />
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

        {tourAvailable && (
          <button
            onClick={() => {
              setMobileOpen(false);
              startTour();
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 hover:bg-[hsl(var(--accent-role)/0.12)] hover:text-[hsl(var(--accent-role))]"
            style={{ color: "var(--sidebar-text)" }}
          >
            <Compass size={16} />
            <span>Take the tour</span>
          </button>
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
