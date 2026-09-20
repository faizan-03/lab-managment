"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { dashboardPathForUnknown } from "@/lib/auth/dashboard";
import { toast } from "sonner";
import { Loader2, ArrowLeft } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { AuthPanel, AuthPanelItem } from "@/components/auth/AuthPanel";
import { BrandMark } from "@/components/auth/BrandMark";
import { PasswordField } from "@/components/auth/PasswordField";
import { StepProgress } from "@/components/auth/StepProgress";

type FpStep = "email" | "otp" | "reset";

const FP_STEPS = ["Email", "Code", "New password"] as const;
const FP_POSITION: Record<FpStep, number> = { email: 1, otp: 2, reset: 3 };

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

      router.push(dashboardPathForUnknown(data.user?.role));
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <AuthPanel>
        <Card className="overflow-hidden">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr]">

            {/* ── Brand panel ─────────────────────────────────────────────── */}
            <AuthPanelItem className="relative hidden overflow-hidden border-r border-[--color-border] bg-linear-to-br from-[hsl(var(--accent-role)/0.22)] via-[hsl(var(--surface-1))] to-[hsl(var(--info)/0.12)] p-10 lg:flex lg:flex-col lg:items-center lg:justify-center">
              <div
                aria-hidden
                className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-[hsl(var(--accent-role)/0.22)] blur-[90px]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-[hsl(var(--info)/0.15)] blur-[80px]"
              />
              <BrandMark size="lg" className="relative z-10" />
            </AuthPanelItem>

            {/* ── Sign-in form ────────────────────────────────────────────── */}
            <AuthPanelItem className="flex flex-col justify-center p-6 sm:p-10">
              {/* Stands in for the brand panel once it is hidden. */}
              <BrandMark className="mb-8 lg:hidden" />

              <PageHeader
                title="Welcome back"
                description="Sign in to continue to your dashboard."
              />

              <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email">Email address</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@uog.edu.pk"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="h-11"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <Label htmlFor="password">Password</Label>
                    <Button
                      variant="link"
                      size="xs"
                      className="h-auto p-0 font-normal normal-case"
                      onClick={openForgot}
                    >
                      Forgot password?
                    </Button>
                  </div>
                  <PasswordField
                    id="password"
                    value={password}
                    show={showPw}
                    onToggle={() => setShowPw((v) => !v)}
                    onChange={setPassword}
                    placeholder="••••••••"
                    autoComplete="current-password"
                  />
                </div>

                {/* The one primary action on the screen. */}
                <Button type="submit" size="lg" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="animate-spin" size={16} />}
                  {loading ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            </AuthPanelItem>
          </div>
        </Card>
      </AuthPanel>

      {/* ── Forgot-password modal ─────────────────────────────────────────── */}
      <Modal
        isOpen={fpOpen}
        onClose={closeForgot}
        title={fpStep === "email" ? "Forgot Password" : fpStep === "otp" ? "Enter Reset Code" : "Set New Password"}
        description={fpStep === "email" ? "Enter your account email and we'll send a 6-digit reset code." : fpStep === "otp" ? `We sent a 6-digit code to ${fpEmail}. Enter it below.` : "Choose a strong new password for your account."}
        maxWidth="max-w-sm"
      >
        <StepProgress
          steps={FP_STEPS}
          current={FP_POSITION[fpStep]}
          label="Password reset progress"
          className="mb-5"
        />

        {/* Step 1 — Email */}
        {fpStep === "email" && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fp-email">Email address</Label>
              <Input
                id="fp-email"
                type="email"
                placeholder="you@uog.edu.pk"
                value={fpEmail}
                onChange={(e) => setFpEmail(e.target.value)}
                required
                autoComplete="email"
                className="h-11"
              />
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={fpLoading}>
              {fpLoading && <Loader2 size={14} className="animate-spin" />}
              {fpLoading ? "Sending…" : "Send Reset Code"}
            </Button>
          </form>
        )}

        {/* Step 2 — OTP */}
        {fpStep === "otp" && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fp-otp">6-digit code</Label>
              <Input
                id="fp-otp"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={fpCode}
                onChange={(e) => setFpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                className="h-12 text-center text-lg tracking-[0.45em]"
              />
            </div>
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={fpLoading || fpCode.length !== 6}
            >
              {fpLoading && <Loader2 size={14} className="animate-spin" />}
              {fpLoading ? "Verifying…" : "Verify Code"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => setFpStep("email")}
            >
              <ArrowLeft size={12} /> Back
            </Button>
          </form>
        )}

        {/* Step 3 — New password */}
        {fpStep === "reset" && (
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fp-new-pw">New password</Label>
              <PasswordField
                id="fp-new-pw"
                value={fpPw}
                show={fpShowPw}
                onToggle={() => setFpShowPw((v) => !v)}
                onChange={setFpPw}
                placeholder="Min. 8 characters"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fp-confirm-pw">Confirm password</Label>
              <PasswordField
                id="fp-confirm-pw"
                value={fpConfirm}
                show={fpShowPw}
                onToggle={() => setFpShowPw((v) => !v)}
                onChange={setFpConfirm}
                placeholder="Repeat password"
              />
            </div>
            {fpPw && fpConfirm && fpPw !== fpConfirm && (
              <p className="t-caption text-[hsl(var(--destructive))]">
                Passwords do not match
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={fpLoading || !fpPw || fpPw !== fpConfirm}
            >
              {fpLoading && <Loader2 size={14} className="animate-spin" />}
              {fpLoading ? "Resetting…" : "Reset Password"}
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}
