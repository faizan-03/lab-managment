"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Upload, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type Profile = {
  id: string;
  name: string;
  email: string;
  roll_number: string | null;
  whatsapp_number: string | null;
  is_verified: boolean;
  avatarUrl: string | null;
};

export default function StudentProfilePage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [whatsapp, setWhatsapp] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  // Revoke the object URL when the component unmounts to avoid memory leaks
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch("/api/student/profile")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ user?: Profile }>;
      })
      .then((d) => {
        if (d.user) {
          setProfile(d.user);
          setWhatsapp(d.user.whatsapp_number ?? "");
        }
      })
      .catch(() => toast.error("Failed to load profile"))
      .finally(() => setLoading(false));
  }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB");
      return;
    }
    // Revoke the previous preview URL before creating a new one
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = whatsapp.replace(/\s/g, "");
    if (!/^\+?\d{10,15}$/.test(cleaned)) {
      toast.error("Enter a valid WhatsApp number");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      formData.append("whatsapp_number", cleaned);
      if (file) formData.append("profile_picture", file);

      const res = await fetch("/api/student/profile", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { error?: string; user?: Profile };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to save");
        return;
      }
      toast.success("Profile updated");
      // Update local state so the avatar/whatsapp reflect the saved values immediately
      if (data.user) {
        setProfile(data.user);
        setWhatsapp(data.user.whatsapp_number ?? "");
      }
      // Revoke the blob URL — it's no longer needed once saved
      if (preview) {
        URL.revokeObjectURL(preview);
        setPreview(null);
      }
      setFile(null);
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  if (loading)
    return (
      <div className="max-w-xl space-y-4 animate-in fade-in duration-300">
        <div className="h-8 w-36 rounded-lg bg-[hsl(220_16%_18%)] animate-pulse" />
        <div className="flex flex-col items-center gap-3 py-4">
          <Skeleton className="h-24 w-24 rounded-full" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    );

  if (!profile)
    return <p className="text-[--color-destructive]">Profile not found.</p>;

  const avatarSrc = preview ?? profile.avatarUrl;

  return (
    <div className="max-w-lg space-y-5">
      <h1 className="text-2xl font-semibold">My Profile</h1>

      {/* Info card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account Info</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label="Name" value={profile.name} />
          <Row label="Email" value={profile.email} />
          <Row label="Roll Number" value={profile.roll_number ?? "—"} />
          <div className="flex justify-between">
            <span className="text-[--color-muted-foreground]">Verified</span>
            <Badge variant={profile.is_verified ? "success" : "secondary"}>
              {profile.is_verified ? "Yes" : "No"}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Edit form */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Update Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            {/* Avatar */}
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Upload profile picture"
                className="relative h-20 w-20 rounded-full border-2 border-dashed border-[--color-border] bg-[--color-muted] overflow-hidden hover:border-[--color-primary] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--color-primary]"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Avatar"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center text-[--color-muted-foreground]">
                    <UserCircle size={28} />
                  </div>
                )}
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                  <Upload size={16} className="text-white" />
                </div>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleFileChange}
              />
              <p className="text-xs text-[--color-muted-foreground]">
                Optional · Max 5 MB
              </p>
            </div>

            {/* WhatsApp */}
            <div className="space-y-1">
              <Label htmlFor="whatsapp">WhatsApp Number</Label>
              <Input
                id="whatsapp"
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+92 300 0000000"
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {saving ? "Saving…" : "Save Changes"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-[--color-muted-foreground]">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
