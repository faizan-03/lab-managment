"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Eye,
  EyeOff,
  Loader2,
  FlaskConical,
  CalendarCheck,
  ClipboardList,
  BarChart3,
  Users,
} from "lucide-react";

const FEATURES = [
  { icon: CalendarCheck, text: "Track student attendance in real time" },
  { icon: ClipboardList, text: "Assign, grade & manage lab tasks" },
  { icon: Users,         text: "Manage sections, students & roles" },
  { icon: BarChart3,     text: "Analytics & audit logs" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [loading,  setLoading]  = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as {
        error?: string;
        user?: { mustChangePassword: boolean; role: string };
      };

      if (!res.ok) { toast.error(data.error ?? "Login failed"); return; }

      if (data.user?.mustChangePassword) { router.push("/change-password"); return; }

      const role = data.user?.role ?? "STUDENT";
      const dashMap: Record<string, string> = {
        ADMIN:      "/admin/dashboard",
        CLASSADMIN: "/classadmin/dashboard",
        STUDENT:    "/student/dashboard",
      };
      router.push(dashMap[role] ?? "/student/dashboard");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full grid lg:grid-cols-2 min-h-[540px] rounded-2xl overflow-hidden shadow-2xl shadow-black/50">

      {/* ── Left — Brand panel ──────────────────────────────────────────────── */}
      <div className="relative hidden lg:flex flex-col justify-between p-10 bg-linear-to-br from-[#1a0a3e] via-[#0d0d2b] to-[#0a1628] border-r border-white/5">
        {/* Decorative blobs inside panel */}
        <div className="pointer-events-none absolute top-0 left-0 w-72 h-72 rounded-full bg-violet-600/20 blur-[90px]" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-56 h-56 rounded-full bg-cyan-600/15 blur-[80px]" />

        {/* Logo + title */}
        <div className="relative z-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-linear-to-br from-violet-500 to-indigo-600 shadow-lg shadow-indigo-500/40 mb-6">
            <FlaskConical size={26} className="text-white" />
          </div>

          <h1 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
            Lab{" "}
            <span className="text-transparent bg-clip-text bg-linear-to-r from-violet-400 to-cyan-400">
              Management
            </span>
          </h1>
          <p className="text-slate-400 text-sm mt-2">
            University of Gujrat — CS Lab Portal
          </p>

          {/* Divider */}
          <div className="mt-8 mb-7 h-px bg-linear-to-r from-violet-500/40 via-white/10 to-transparent" />

          {/* Feature list */}
          <ul className="space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 border border-violet-500/20">
                  <Icon size={15} className="text-violet-400" />
                </span>
                <span className="text-sm text-slate-300">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <p className="relative z-10 text-xs text-slate-600">
          © {new Date().getFullYear()} University of Gujrat
        </p>
      </div>

      {/* ── Right — Login form ──────────────────────────────────────────────── */}
      <div className="flex flex-col justify-center bg-slate-900/90 backdrop-blur-xl border border-white/10 p-8 sm:p-12">

        {/* Mobile-only logo (shown when left panel is hidden) */}
        <div className="flex items-center gap-3 mb-8 lg:hidden">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-linear-to-br from-violet-500 to-indigo-600">
            <FlaskConical size={20} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-bold text-white leading-none">
              Lab <span className="text-violet-400">Management</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">University of Gujrat</p>
          </div>
        </div>

        <h2 className="text-2xl font-semibold text-white mb-1">Welcome back</h2>
        <p className="text-slate-400 text-sm mb-8">
          Sign in to continue to your dashboard
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Email */}
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-sm font-medium text-slate-300">
              Email address
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@uog.edu.pk"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
            />
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-sm font-medium text-slate-300">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPw ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl px-4 py-3 pr-11 text-sm outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                tabIndex={-1}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-500 hover:text-slate-300 transition-colors"
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="relative w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl font-semibold text-sm text-white bg-linear-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-lg shadow-indigo-500/30 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.98] mt-1"
          >
            {loading && <Loader2 className="animate-spin" size={16} />}
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>

        <p className="text-slate-600 text-xs mt-8 text-center lg:text-left">
          © {new Date().getFullYear()} University of Gujrat — Lab Management System
        </p>
      </div>
    </div>
  );
}
