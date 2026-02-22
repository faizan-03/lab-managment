"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  LogOut,
  BookOpen,
  Cpu,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: React.ReactNode;
  locked?: boolean;
};

interface SidebarProps {
  role: "STUDENT" | "CLASSADMIN" | "ADMIN";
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
  { href: "/admin/tasks", label: "Tasks", icon: <BookOpen size={16} /> },
  {
    href: "/admin/requests",
    label: "Requests",
    icon: <ClipboardList size={16} />,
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
];

const navByRole: Record<SidebarProps["role"], NavItem[]> = {
  STUDENT: studentNav,
  CLASSADMIN: classadminNavGroups.flatMap((g) => g.items),
  ADMIN: adminNav,
};

const roleLabel: Record<SidebarProps["role"], string> = {
  STUDENT: "Student",
  CLASSADMIN: "Class Admin",
  ADMIN: "Admin",
};

const roleAccent: Record<SidebarProps["role"], string> = {
  ADMIN: "from-indigo-600 to-violet-600",
  CLASSADMIN: "from-sky-600 to-cyan-500",
  STUDENT: "from-emerald-600 to-teal-500",
};

export function Sidebar({ role, isVerified = true }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const items = navByRole[role];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Logged out");
    router.push("/login");
  }

  return (
    <aside
      className="flex h-full w-60 flex-col"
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
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-linear-to-br text-white text-sm font-bold shadow-lg",
            roleAccent[role],
          )}
        >
          <Cpu size={18} />
        </div>
        <div>
          <p
            className="text-sm font-semibold"
            style={{ color: "var(--sidebar-text-bright)" }}
          >
            Lab Management
          </p>
          <p
            className="text-[11px] font-medium mt-0.5"
            style={{ color: "var(--sidebar-text)" }}
          >
            {roleLabel[role]} Portal
          </p>
        </div>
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
          classadminNavGroups.map((group, gi) => (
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
                  {isLocked && <span className="text-[10px]">🔒</span>}
                </Link>
              );
            })}
          </div>
        )}
      </nav>

      {/* ── Footer / Logout ───────────────────────────────────────────────── */}
      <div
        className="p-3"
        style={{ borderTop: "1px solid var(--sidebar-border)" }}
      >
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
  );
}
