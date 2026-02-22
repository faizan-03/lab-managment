"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

        const role = data.user?.role ?? "STUDENT";
        const dashMap: Record<string, string> = {
          ADMIN: "/admin/dashboard",
          CLASSADMIN: "/classadmin/dashboard",
          STUDENT: "/student/dashboard",
        };
        router.push(dashMap[role] ?? "/student/dashboard");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex justify-center">
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[--color-primary]/10">
          <Mail className="text-[--color-primary]" size={24} />
        </div>
        <CardTitle>Verify your email</CardTitle>
        <CardDescription>
          Enter the 6-digit code sent to your university email
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          variant="outline"
          className="w-full"
          onClick={sendOtp}
          disabled={sending}
        >
          {sending && <Loader2 className="animate-spin" size={16} />}
          {sending ? "Sending…" : "Send OTP"}
        </Button>

        <form onSubmit={handleVerify} className="space-y-4">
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
              className="text-center tracking-widest text-lg"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" size={16} />}
            {loading ? "Verifying…" : "Verify"}
          </Button>
        </form>
      </CardContent>
    </Card>
    </div>
  );
}
