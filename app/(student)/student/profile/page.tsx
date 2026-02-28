"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Upload,
  UserCircle,
  User,
  Mail,
  Hash,
  ShieldCheck,
  Phone,
  Camera,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useObjectUrl } from "@/hooks/useObjectUrl";
import { useUpload } from "@/hooks/useUpload";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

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
  const dropRef = useRef<HTMLDivElement>(null);
  const [profile,   setProfile]   = useState<Profile | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [whatsapp,  setWhatsapp]  = useState("");
  const [file,      setFile]      = useState<File | null>(null);
  const [dragging,  setDragging]  = useState(false);

  const preview = useObjectUrl(file);
  const { uploading, progress, upload } = useUpload();

  useEffect(() => {
    fetch("/api/student/profile")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ user?: Profile }>;
      })
      .then((d) => {
        if (d.user) { setProfile(d.user); setWhatsapp(d.user.whatsapp_number ?? ""); }
      })
      .catch(() => toast.error("Failed to load profile"))
      .finally(() => setLoading(false));
  }, []);

  function validateFile(f: File) {
    if (f.size > 5 * 1024 * 1024) { toast.error("Image must be under 5 MB"); return false; }
    if (!["image/jpeg","image/png","image/webp","image/gif"].includes(f.type)) { toast.error("Please select an image file"); return false; }
    return true;
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f && validateFile(f)) setFile(f);
    else if (e.target) e.target.value = "";
  }

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f && validateFile(f)) setFile(f);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = whatsapp.replace(/[\s\-\(\)]/g, "");
    if (!/^\+?\d{10,15}$/.test(cleaned)) { toast.error("Enter a valid WhatsApp number (10-15 digits)"); return; }

    try {
      const formData = new FormData();
      formData.append("whatsapp_number", cleaned);
      if (file) formData.append("profile_picture", file);

      const res  = await upload("/api/student/profile", formData, { method: "POST" });
      const data = (await res.json()) as { error?: string; user?: Profile };

      if (!res.ok) { toast.error(data.error ?? "Failed to save profile"); return; }

      toast.success("Profile updated!");
      if (data.user) { setProfile(data.user); setWhatsapp(data.user.whatsapp_number ?? ""); }
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Network error");
    }
  }

  if (loading)
    return (
      <div className="max-w-lg space-y-4 animate-in fade-in duration-300">
        <div className="flex flex-col items-center gap-3 py-6">
          <Skeleton className="h-28 w-28 rounded-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </div>
      </div>
    );

  if (!profile)
    return <p className="text-[--color-destructive]">Profile not found.</p>;

  const avatarSrc = preview ?? profile.avatarUrl;

  const infoRows = [
    { icon: <User    size={15} />, label: "Name",        value: profile.name },
    { icon: <Mail    size={15} />, label: "Email",       value: profile.email },
    { icon: <Hash    size={15} />, label: "Roll Number", value: profile.roll_number ?? "—" },
  ];

  return (
    <ErrorBoundary>
      <div className="max-w-3xl space-y-5">

        {/* ── Hero ─────────────────────────────────────────────── */}
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)] overflow-hidden">
          {/* Soft glow strip at top */}
          <div className="h-20 bg-linear-to-br from-[hsl(var(--primary)/25%)] to-transparent" />
          <div className="-mt-10 flex flex-col items-center pb-5 px-5 relative">
            {/* Avatar */}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile picture"
              className="relative h-24 w-24 rounded-full border-4 border-[hsl(220_16%_14%)] bg-[hsl(220_16%_18%)] overflow-hidden shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt="Avatar" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[--color-muted-foreground]">
                  <UserCircle size={40} />
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                <Camera size={18} className="text-white" />
              </div>
            </button>

            <div className="mt-3 text-center">
              <h1 className="text-lg font-bold">{profile.name}</h1>
              <p className="text-xs text-[--color-muted-foreground]">{profile.email}</p>
              <div className="flex items-center justify-center gap-2 mt-1.5">
                {profile.roll_number && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[hsl(220_16%_20%)] text-[--color-muted-foreground]">
                    {profile.roll_number}
                  </span>
                )}
                <Badge variant={profile.is_verified ? "success" : "secondary"} className="text-xs flex items-center gap-1">
                  <ShieldCheck size={10} />
                  {profile.is_verified ? "Verified" : "Unverified"}
                </Badge>
              </div>
            </div>
          </div>
        </Card>

        {/* ── Account Info + Update Form side by side ──────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">

        {/* ── Account Info ────────────────────────────────────── */}
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-sm font-semibold">Account Info</CardTitle>
          </CardHeader>
          <CardContent className="pt-3 pb-3 divide-y divide-[--color-border]/50">
            {infoRows.map((r) => (
              <div key={r.label} className="flex items-center justify-between py-2.5 gap-3">
                <div className="flex items-center gap-2.5 text-[--color-muted-foreground]">
                  <span className="p-1.5 rounded-md bg-[hsl(220_16%_18%)]">{r.icon}</span>
                  <span className="text-xs">{r.label}</span>
                </div>
                <span className="text-sm font-medium text-right truncate max-w-[60%]">{r.value}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* ── Update form ──────────────────────────────────────── */}
        <Card className="border-[--color-border] bg-linear-to-br from-[hsl(220_16%_14%)] to-[hsl(220_16%_11%)]">
          <CardHeader className="border-b border-[--color-border]/50 pb-3">
            <CardTitle className="text-sm font-semibold">Update Profile</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <form onSubmit={handleSave} className="space-y-4">

              {/* Drag-and-drop avatar zone */}
              <div
                ref={dropRef}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
                className={`relative flex flex-col items-center justify-center gap-2 h-28 rounded-xl border-2 border-dashed cursor-pointer transition-all
                  ${dragging
                    ? "border-primary bg-[hsl(var(--primary)/8%)]"
                    : "border-[--color-border] hover:border-[hsl(var(--primary)/60%)] hover:bg-[hsl(220_16%_16%)]"
                  }`}
              >
                {avatarSrc ? (
                  <img src={avatarSrc} alt="Preview" className="h-20 w-20 rounded-full object-cover" />
                ) : (
                  <>
                    <div className="p-2 rounded-full bg-[hsl(220_16%_18%)]">
                      <Upload size={18} className="text-[--color-muted-foreground]" />
                    </div>
                    <p className="text-xs text-[--color-muted-foreground] text-center leading-relaxed">
                      Drag & drop or click to upload<br />
                      <span className="text-[10px] opacity-60">JPEG, PNG, WEBP · Max 5 MB</span>
                    </p>
                  </>
                )}
                {file && (
                  <span className="absolute bottom-2 text-[10px] text-primary font-medium">{file.name}</span>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleFileChange}
              />

              {/* WhatsApp */}
              <div className="space-y-1.5">
                <Label htmlFor="whatsapp" className="flex items-center gap-1.5 text-xs font-medium">
                  <Phone size={12} className="text-[--color-muted-foreground]" />
                  WhatsApp Number
                </Label>
                <Input
                  id="whatsapp"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+92 300 0000000"
                  required
                  className="focus:ring-2 focus:ring-[hsl(var(--primary)/50%)]"
                />
              </div>

              {/* Upload progress bar */}
              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[--color-muted-foreground]">Uploading…</span>
                    <span className="font-semibold">{progress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[hsl(220_16%_18%)] overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-300 rounded-full"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={uploading}>
                {uploading ? <><Loader2 size={14} className="animate-spin" /> Uploading {progress}%</> : "Save Changes"}
              </Button>
            </form>
          </CardContent>
        </Card>

        </div>{/* end 2-col grid */}
      </div>
    </ErrorBoundary>
  );
}
