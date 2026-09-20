"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, UserCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SetupScreen } from "@/components/auth/SetupScreen";

export default function CompleteProfilePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [whatsapp, setWhatsapp] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB");
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const cleaned = whatsapp.replace(/\s/g, "");
    if (!/^\+?\d{10,15}$/.test(cleaned)) {
      toast.error("Enter a valid WhatsApp number");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("whatsapp_number", cleaned);
      if (file) formData.append("profile_picture", file);

      const res = await fetch("/api/student/profile", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save profile");
      } else {
        toast.success("Profile saved!");
        router.push("/verify-otp");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <SetupScreen
      step={2}
      icon={<UserCircle size={18} />}
      title="Complete your profile"
      description="A WhatsApp number so you can be reached, and a picture if you want one."
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Photo — optional, so it is framed as an offer rather than a field. */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Upload profile picture"
            className="group relative h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-full border border-dashed border-[--color-border] bg-[hsl(var(--surface-2))] transition-colors hover:border-[hsl(var(--accent-role)/0.6)] hover:bg-[hsl(var(--surface-3))]"
          >
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-[--color-muted-foreground] transition-colors group-hover:text-[hsl(var(--accent-role))]">
                <Upload size={18} />
                <span className="text-[11px] leading-none">Photo</span>
              </span>
            )}
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />

          <div className="min-w-0">
            <p className="t-body font-medium text-[--color-foreground]">
              Profile picture
            </p>
            <p className="t-caption mt-0.5">
              Optional · JPG or PNG · max 5 MB
            </p>
          </div>
        </div>

        <div className="rule-fade" />

        <div className="space-y-2">
          <Label htmlFor="whatsapp">WhatsApp Number</Label>
          <Input
            id="whatsapp"
            type="tel"
            placeholder="+92 300 0000000"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            required
            className="h-11"
          />
          <p className="t-caption">Include the country code.</p>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading && <Loader2 className="animate-spin" size={16} />}
          {loading ? "Saving…" : "Save & Continue"}
        </Button>
      </form>
    </SetupScreen>
  );
}
