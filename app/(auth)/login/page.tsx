"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import Image from "next/image";
import {
  Eye,
  EyeOff,
  Loader2,
  Mail,
  KeyRound,
  ShieldCheck,
  ArrowLeft,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";

type FpStep = "email" | "otp" | "reset";

export default function LoginPage() {
  const router = useRouter();
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [loading,  setLoading]  = useState(false);

  // ── Forgot-password state ─────────────────────────────────────────────────
  const [fpOpen,    setFpOpen]    = useState(false);
  const [fpStep,    setFpStep]    = useState<FpStep>("email");
  const [fpEmail,   setFpEmail]   = useState("");
  const [fpCode,    setFpCode]    = useState("");
  const [fpPw,      setFpPw]      = useState("");
  const [fpConfirm, setFpConfirm] = useState("");
  const [fpShowPw,  setFpShowPw]  = useState(false);
  const [fpLoading, setFpLoading] = useState(false);

  function openForgot() {
    setFpEmail(""); setFpCode(""); setFpPw(""); setFpConfirm("");
    setFpStep("email"); setFpOpen(true);
  }
  function closeForgot() { setFpOpen(false); }

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault(); setFpLoading(true);
    try {
      const res  = await fetch("/api/auth/forgot-password/send-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fpEmail }) });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) { toast.error(data.error ?? "Failed to send code"); return; }
      toast.success("Reset code sent — check your inbox");
      setFpStep("otp");
    } catch { toast.error("Network error. Please try again."); } finally { setFpLoading(false); }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault(); setFpLoading(true);
    try {
      const res  = await fetch("/api/auth/forgot-password/verify-otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fpEmail, code: fpCode }) });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) { toast.error(data.error ?? "Invalid code"); return; }
      setFpStep("reset");
    } catch { toast.error("Network error. Please try again."); } finally { setFpLoading(false); }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (fpPw !== fpConfirm) { toast.error("Passwords do not match"); return; }
    if (fpPw.length < 8)    { toast.error("Password must be at least 8 characters"); return; }
    setFpLoading(true);
    try {
      const res  = await fetch("/api/auth/forgot-password/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fpEmail, code: fpCode, newPassword: fpPw, confirmPassword: fpConfirm }) });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) { toast.error(data.error ?? "Reset failed"); return; }
      toast.success("Password reset — you can now sign in");
      closeForgot();
    } catch { toast.error("Network error. Please try again."); } finally { setFpLoading(false); }
  }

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
        user?: { mustChangePassword: boolean; isVerified: boolean; role: string };
      };

      if (!res.ok) { toast.error(data.error ?? "Login failed"); return; }

      if (data.user?.mustChangePassword) { router.push("/change-password"); return; }

      if (data.user?.isVerified === false) { router.push("/verify-otp"); return; }

      const role = data.user?.role ?? "STUDENT";
      const dashMap: Record<string, string> = {
        ADMIN:      "/admin/dashboard",
        LAB_ATTENDANT: "/admin/classes",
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

  const inputCls = "w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm outline-none transition-all duration-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25";

  return (
    <>
    <div className="w-full grid lg:grid-cols-2 min-h-135 rounded-2xl overflow-hidden shadow-2xl shadow-black/50">

      {/* ── Left — Brand panel ──────────────────────────────────────────────── */}
      <div className="relative hidden lg:flex flex-col items-center justify-center p-10 bg-linear-to-br from-[#1a0a3e] via-[#0d0d2b] to-[#0a1628] border-r border-white/5">
        {/* Decorative blobs */}
        <div className="pointer-events-none absolute top-0 left-0 w-72 h-72 rounded-full bg-violet-600/20 blur-[90px]" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-56 h-56 rounded-full bg-cyan-600/15 blur-[80px]" />

        <div className="relative z-10 flex flex-col items-center">
          {/* Glowing ring behind logo */}
          <div className="relative mb-8">
              <div className="absolute -inset-3 rounded-full bg-linear-to-br from-violet-500/40 via-indigo-500/30 to-cyan-500/40 blur-xl animate-pulse" />
              <div className="relative rounded-full p-1 bg-linear-to-br from-violet-500 via-indigo-500 to-cyan-500">
              <Image
                src="/logo.jpeg"
                alt="LabTrack Logo"
                width={170}
                height={170}
                className="rounded-full object-cover bg-[#0d0d2b]"
                style={{ mixBlendMode: "lighten" }}
                priority
              />
            </div>
          </div>

          <h1 className="text-3xl font-extrabold text-white tracking-tight leading-tight text-center">
            Lab{" "}
            <span className="text-transparent bg-clip-text bg-linear-to-r from-violet-400 to-cyan-400">
              Track
            </span>
          </h1>
          <p className="text-slate-400 text-sm mt-2 text-center">
            University of Gujrat — CS Lab Portal
          </p>
        </div>

        <p className="absolute bottom-6 text-xs text-slate-600">
          © {new Date().getFullYear()} University of Gujrat
        </p>
      </div>

      {/* ── Right — Login form ──────────────────────────────────────────────── */}
      <div className="flex flex-col justify-center bg-slate-900/90 backdrop-blur-xl border border-white/10 p-8 sm:p-12">

        {/* Mobile-only logo (shown when left panel is hidden) */}
        <div className="flex items-center gap-3 mb-8 lg:hidden">
          <Image
            src="/logo.jpeg"
            alt="LabTrack Logo"
            width={40}
            height={40}
            className="rounded-xl"
          />
          <div>
            <p className="text-sm font-bold text-white leading-none">
              Lab <span className="text-violet-400">Track</span>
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
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-slate-300">
                Password
              </label>
              <button
                type="button"
                onClick={openForgot}
                className="text-xs text-violet-400 hover:text-violet-300 transition-colors cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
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
          © {new Date().getFullYear()} University of Gujrat — LabTrack
        </p>
      </div>
    </div>

    {/* ── Forgot-password modal ─────────────────────────────────────────── */}
    <Modal
      isOpen={fpOpen}
      onClose={closeForgot}
      title={fpStep === "email" ? "Forgot Password" : fpStep === "otp" ? "Enter Reset Code" : "Set New Password"}
      description={fpStep === "email" ? "Enter your account email and we'll send a 6-digit reset code." : fpStep === "otp" ? `We sent a 6-digit code to ${fpEmail}. Enter it below.` : "Choose a strong new password for your account."}
      maxWidth="max-w-sm"
    >
      {/* Step 1 — Email */}
      {fpStep === "email" && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="fp-email" className="block text-xs font-medium text-slate-400 uppercase tracking-wide">Email address</label>
            <div className="relative">
              <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input id="fp-email" type="email" placeholder="you@uog.edu.pk" value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} required autoComplete="email"
                className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition-all" />
            </div>
          </div>
          <button type="submit" disabled={fpLoading}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm text-white bg-linear-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 transition-all disabled:opacity-60 disabled:cursor-not-allowed">
            {fpLoading && <Loader2 size={14} className="animate-spin" />}
            {fpLoading ? "Sending…" : "Send Reset Code"}
          </button>
        </form>
      )}

      {/* Step 2 — OTP */}
      {fpStep === "otp" && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="fp-otp" className="block text-xs font-medium text-slate-400 uppercase tracking-wide">6-digit code</label>
            <div className="relative">
              <ShieldCheck size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input id="fp-otp" type="text" inputMode="numeric" maxLength={6} placeholder="000000" value={fpCode}
                onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))} required
                className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl pl-9 pr-4 py-2.5 text-sm tracking-[0.3em] outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition-all" />
            </div>
          </div>
          <button type="submit" disabled={fpLoading || fpCode.length !== 6}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm text-white bg-linear-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 transition-all disabled:opacity-60 disabled:cursor-not-allowed">
            {fpLoading && <Loader2 size={14} className="animate-spin" />}
            {fpLoading ? "Verifying…" : "Verify Code"}
          </button>
          <button type="button" onClick={() => setFpStep("email")}
            className="w-full flex items-center justify-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors cursor-pointer">
            <ArrowLeft size={12} /> Back
          </button>
        </form>
      )}

      {/* Step 3 — New password */}
      {fpStep === "reset" && (
        <form onSubmit={handleReset} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="fp-new-pw" className="block text-xs font-medium text-slate-400 uppercase tracking-wide">New password</label>
            <div className="relative">
              <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input id="fp-new-pw" type={fpShowPw ? "text" : "password"} placeholder="Min. 8 characters" value={fpPw} onChange={(e) => setFpPw(e.target.value)} required
                className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl pl-9 pr-10 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition-all" />
              <button type="button" tabIndex={-1} onClick={() => setFpShowPw((v) => !v)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-300">
                {fpShowPw ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="fp-confirm-pw" className="block text-xs font-medium text-slate-400 uppercase tracking-wide">Confirm password</label>
            <div className="relative">
              <KeyRound size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input id="fp-confirm-pw" type={fpShowPw ? "text" : "password"} placeholder="Repeat password" value={fpConfirm} onChange={(e) => setFpConfirm(e.target.value)} required
                className="w-full bg-slate-800/60 border border-slate-700 text-white placeholder-slate-500 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25 transition-all" />
            </div>
          </div>
          {fpPw && fpConfirm && fpPw !== fpConfirm && (
            <p className="text-xs text-red-400">Passwords do not match</p>
          )}
          <button type="submit" disabled={fpLoading || !fpPw || fpPw !== fpConfirm}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm text-white bg-linear-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 transition-all disabled:opacity-60 disabled:cursor-not-allowed">
            {fpLoading && <Loader2 size={14} className="animate-spin" />}
            {fpLoading ? "Resetting…" : "Reset Password"}
          </button>
        </form>
      )}
    </Modal>
    </>
  );
}
