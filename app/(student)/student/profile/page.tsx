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
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { useUpload } from "@/hooks/useUpload";
import { ErrorBoundary } from "@/components/student/ErrorBoundary";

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
  const [whatsapp, setWhatsapp] = useState("");
  const [file, setFile] = useState<File | null>(null);

  // Use custom hook for object URL management (auto cleanup)
  const preview = useObjectUrl(file);

  // Use upload hook for progress tracking
  const { uploading, progress, upload } = useUpload();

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

    // Validate file size
    if (f.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB");
      e.target.value = ""; // Reset input
      return;
    }

    // Validate file type - only allow specific image types
    const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowedTypes.includes(f.type)) {
      toast.error("Please select an image file");
      e.target.value = "";
      return;
    }

    setFile(f);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();

    // Validate WhatsApp number (more flexible)
    const cleaned = whatsapp.replace(/[\s\-\(\)]/g, "");
    if (!/^\+?\d{10,15}$/.test(cleaned)) {
      toast.error("Enter a valid WhatsApp number (10-15 digits)");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("whatsapp_number", cleaned);
      if (file) formData.append("profile_picture", file);

      // Use upload hook for progress tracking
      const res = await upload("/api/student/profile", formData, {
        method: "POST",
      });

      const data = (await res.json()) as { error?: string; user?: Profile };

      if (!res.ok) {
        toast.error(data.error ?? "Failed to save profile");
        return;
      }

      toast.success("Profile updated successfully");

      // Update local state
      if (data.user) {
        setProfile(data.user);
        setWhatsapp(data.user.whatsapp_number ?? "");
      }

      // Clear file selection (object URL auto-cleaned by hook)
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : "Network error";
      toast.error(errorMsg);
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
    <ErrorBoundary>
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

              {/* Upload progress bar */}
              {uploading && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[--color-muted-foreground]">
                      Uploading...
                    </span>
                    <span className="font-semibold text-[--color-foreground]">
                      {progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                    <div
                      className="h-full bg-[--color-primary] transition-all duration-300"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={uploading}>
                {uploading && <Loader2 size={14} className="animate-spin" />}
                {uploading ? `Uploading ${progress}%` : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </ErrorBoundary>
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
