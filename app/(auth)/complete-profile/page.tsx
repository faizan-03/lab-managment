"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, UserCircle, Upload } from "lucide-react";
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
    <div className="flex justify-center">
    <Card className="w-full max-w-sm">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-[--color-primary]/10">
          <UserCircle className="text-[--color-primary]" size={24} />
        </div>
        <CardTitle>Complete Your Profile</CardTitle>
        <CardDescription>
          Add your WhatsApp number and an optional profile picture
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Avatar picker */}
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile picture"
              className="relative h-24 w-24 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-[--color-border] bg-[--color-muted] hover:border-[--color-primary] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-primary]"
            >
              {preview ? (
                <img
                  src={preview}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[--color-muted-foreground]">
                  <Upload size={20} />
                  <span className="text-xs">Photo</span>
                </div>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <p className="text-xs text-[--color-muted-foreground]">
              Optional · Max 5 MB
            </p>
          </div>

          {/* WhatsApp */}
          <div className="space-y-2">
            <Label htmlFor="whatsapp">WhatsApp Number</Label>
            <Input
              id="whatsapp"
              type="tel"
              placeholder="+92 300 0000000"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              required
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="animate-spin" size={16} />}
            {loading ? "Saving…" : "Save & Continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
    </div>
  );
}
