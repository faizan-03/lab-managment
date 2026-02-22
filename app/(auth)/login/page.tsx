"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Eye, EyeOff, Loader2, FlaskConical } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as {
        error?: string;
        user?: { mustChangePassword: boolean; role: string };
      };

      if (!res.ok) {
        toast.error(data.error ?? "Login failed");
        return;
      }

      if (data.user?.mustChangePassword) {
        router.push("/change-password");
        return;
      }

      const role = data.user?.role ?? "STUDENT";
      const dashMap: Record<string, string> = {
        ADMIN: "/admin/dashboard",
        CLASSADMIN: "/classadmin/dashboard",
        STUDENT: "/student/dashboard",
      };
      router.push(dashMap[role] ?? "/student/dashboard");
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      {/* Brand */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-linear-to-br from-violet-500 to-indigo-600 shadow-lg shadow-indigo-500/40 mb-4">
          <FlaskConical size={30} className="text-white" />
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">
          Lab{" "}
          <span className="text-transparent bg-clip-text bg-linear-to-r from-violet-400 to-cyan-400">
            Management
          </span>
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          University of Gujrat — CS Lab Portal
        </p>
      </div>

      {/* Card */}
      <div className="relative rounded-2xl">
        <div className="absolute -inset-0.5 bg-linear-to-br from-violet-500/50 via-indigo-500/20 to-cyan-500/40 rounded-2xl blur-sm" />
        <div className="relative bg-slate-900/90 backdrop-blur-xl border border-white/10 rounded-2xl p-8 shadow-2xl">
          <h2 className="text-xl font-semibold text-white mb-0.5">
            Welcome back
          </h2>
          <p className="text-slate-400 text-sm mb-6">
            Sign in to continue to your dashboard
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-300"
              >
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
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-300"
              >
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

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-slate-700/70" />
            <span className="text-xs text-slate-500 uppercase tracking-widest">
              roles
            </span>
            <div className="flex-1 h-px bg-slate-700/70" />
          </div>

          {/* Role badges */}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {[
              {
                label: "Admin",
                cls: "bg-violet-500/15 text-violet-300 border-violet-500/35",
              },
              {
                label: "ClassAdmin",
                cls: "bg-cyan-500/15    text-cyan-300    border-cyan-500/35",
              },
              {
                label: "Student",
                cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
              },
            ].map((r) => (
              <span
                key={r.label}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${r.cls}`}
              >
                {r.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <p className="text-center text-slate-600 text-xs mt-6">
        © {new Date().getFullYear()} University of Gujrat — Lab Management
        System
      </p>
    </div>
  );
}
