"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/auth/PasswordField";
import { SetupScreen } from "@/components/auth/SetupScreen";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to change password");
      } else {
        toast.success("Password changed successfully");
        router.push("/complete-profile");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SetupScreen
      step={1}
      icon={<KeyRound size={18} />}
      title="Set a new password"
      description="You must replace the password you were issued before you can continue."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="currentPassword">Current Password</Label>
          <PasswordField
            id="currentPassword"
            value={currentPassword}
            show={showCurrent}
            onToggle={() => setShowCurrent((v) => !v)}
            onChange={setCurrentPassword}
            placeholder="Current password"
            autoComplete="current-password"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="newPassword">New Password</Label>
          <PasswordField
            id="newPassword"
            value={newPassword}
            show={showNew}
            onToggle={() => setShowNew((v) => !v)}
            onChange={setNewPassword}
            placeholder="Min. 8 characters"
            autoComplete="new-password"
          />
          <p className="t-caption">At least 8 characters.</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <PasswordField
            id="confirmPassword"
            value={confirmPassword}
            show={showNew}
            onToggle={() => setShowNew((v) => !v)}
            onChange={setConfirmPassword}
            placeholder="Repeat new password"
            autoComplete="new-password"
          />
          {newPassword && confirmPassword && newPassword !== confirmPassword && (
            <p className="t-caption text-[hsl(var(--destructive))]">
              Passwords do not match
            </p>
          )}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading && <Loader2 className="animate-spin" size={16} />}
          {loading ? "Saving…" : "Change Password"}
        </Button>
      </form>
    </SetupScreen>
  );
}
