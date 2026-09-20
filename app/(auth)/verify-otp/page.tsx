"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { dashboardPathForUnknown } from "@/lib/auth/dashboard";
import { toast } from "sonner";
import { Loader2, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SetupScreen } from "@/components/auth/SetupScreen";

export default function VerifyOtpPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  async function sendOtp() {
    setSending(true);
    try {
      const res = await fetch("/api/auth/otp/send", { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to send OTP");
      } else {
        toast.success("OTP sent to your email");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSending(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      toast.error("Enter the 6-digit code");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { role: string };
      };

      if (!res.ok) {
        toast.error(data.error ?? "Verification failed");
      } else {
        toast.success("Email verified!");

        router.push(dashboardPathForUnknown(data.user?.role));
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SetupScreen
      step={3}
      icon={<Mail size={18} />}
      title="Verify your email"
      description="The last step. Send yourself a 6-digit code and enter it below."
    >
      <div className="space-y-5">
        {/* Nothing can be typed below until a code has been asked for, so this
            comes first — and stays, because codes get lost. */}
        <div className="space-y-2">
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={sendOtp}
            disabled={sending}
          >
            {sending ? <Loader2 className="animate-spin" size={16} /> : <Send size={16} />}
            {sending ? "Sending…" : "Send code to my email"}
          </Button>
          <p className="t-caption text-center">
            Nothing in your inbox? Send it again.
          </p>
        </div>

        <div className="rule-fade" />

        <form onSubmit={handleVerify} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="code">Verification Code</Label>
            <Input
              id="code"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="h-14 text-center text-2xl tracking-[0.4em]"
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" size={16} />}
            {loading ? "Verifying…" : "Verify"}
          </Button>
        </form>
      </div>
    </SetupScreen>
  );
}
