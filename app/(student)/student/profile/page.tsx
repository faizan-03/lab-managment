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
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { motion, useReducedMotion } from "framer-motion";
import { rise, stagger } from "@/lib/ui/motion";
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
  const reduce = useReducedMotion();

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
      <div className="max-w-3xl space-y-6 animate-in fade-in duration-300">
        <div className="space-y-2">
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-4 w-56" />
        </div>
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
    return (
      <div className="max-w-3xl space-y-6">
        <PageHeader title="Profile" />
        <EmptyState
          icon={<UserX size={20} />}
          title="Profile not found"
          hint="We could not load your details. Reload the page — if it keeps happening, ask your class admin to check your account."
          tone="blocked"
        />
      </div>
    );

  const avatarSrc = preview ?? profile.avatarUrl;

  const infoRows = [
    { icon: <User    size={15} />, label: "Name",        value: profile.name },
    { icon: <Mail    size={15} />, label: "Email",       value: profile.email },
    { icon: <Hash    size={15} />, label: "Roll Number", value: profile.roll_number ?? "—" },
  ];

  return (
    <ErrorBoundary>
      <motion.div
        variants={reduce ? undefined : stagger}
        initial={reduce ? undefined : "hidden"}
        animate={reduce ? undefined : "show"}
        className="max-w-3xl space-y-6"
      >
        <PageHeader
          title="Profile"
          description="Your details as your instructors see them. Only your photo and WhatsApp number are yours to change."
          actions={
            <Badge
              variant={profile.is_verified ? "success" : "secondary"}
              className="gap-1.5 px-3 py-1"
            >
              <ShieldCheck size={11} />
              {profile.is_verified ? "Verified" : "Unverified"}
            </Badge>
          }
        />

        {/* ── Hero ─────────────────────────────────────────────── */}
        <motion.div variants={reduce ? undefined : rise}>
          <Card className="overflow-hidden">
            {/* Soft accent wash at the top */}
            <div className="h-20 bg-[linear-gradient(135deg,hsl(var(--accent-role)/0.28),transparent_70%)]" />
            <div className="relative -mt-12 flex flex-col items-center px-5 pb-6">
              {/* Avatar */}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Upload profile picture"
                className="group relative h-24 w-24 overflow-hidden rounded-full border-4 border-[hsl(var(--surface-1))] bg-[hsl(var(--surface-3))] transition-transform hover:scale-105"
              >
                {avatarSrc ? (
                  <img src={avatarSrc} alt="Avatar" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[--color-muted-foreground]">
                    <UserCircle size={40} />
                  </div>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera size={18} className="text-white" />
                </span>
              </button>

              <div className="mt-3.5 text-center">
                <h2 className="t-h2 text-[--color-foreground]">{profile.name}</h2>
                <p className="t-caption mt-0.5">{profile.email}</p>
                {profile.roll_number && (
                  <p className="mt-2 inline-block rounded-full bg-[hsl(var(--surface-3))] px-2.5 py-0.5 text-xs tabular-nums text-[--color-muted-foreground]">
                    Roll No {profile.roll_number}
                  </p>
                )}
              </div>
            </div>
          </Card>
        </motion.div>

        {/* ── Account Info + Update Form side by side ──────────── */}
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">

          {/* ── Account Info ────────────────────────────────────── */}
          <motion.div variants={reduce ? undefined : rise}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Account info</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[--color-border] pt-0">
                {infoRows.map((r) => (
                  <div key={r.label} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-2.5 text-[--color-muted-foreground]">
                      <span className="rounded-md bg-[hsl(var(--surface-3))] p-1.5">{r.icon}</span>
                      <span className="text-xs">{r.label}</span>
                    </div>
                    <span className="max-w-[60%] truncate text-right text-sm font-medium">{r.value}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </motion.div>

          {/* ── Update form ──────────────────────────────────────── */}
          <motion.div variants={reduce ? undefined : rise}>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle>Update profile</CardTitle>
              </CardHeader>
              <CardContent className="pt-2">
                <form onSubmit={handleSave} className="space-y-4">

                  {/* Drag-and-drop avatar zone */}
                  <div
                    ref={dropRef}
                    onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileRef.current?.click()}
                    className={`relative flex h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed transition-colors ${
                      dragging
                        ? "border-[hsl(var(--accent-role))] bg-[hsl(var(--accent-role)/0.08)]"
                        : "border-[--color-border] hover:border-[hsl(var(--accent-role)/0.55)] hover:bg-[hsl(var(--surface-2))]"
                    }`}
                  >
                    {avatarSrc ? (
                      <img src={avatarSrc} alt="Preview" className="h-20 w-20 rounded-full object-cover" />
                    ) : (
                      <>
                        <div className="rounded-full bg-[hsl(var(--surface-3))] p-2">
                          <Upload size={18} className="text-[--color-muted-foreground]" />
                        </div>
                        <p className="t-caption text-center leading-relaxed">
                          Drag and drop, or click to choose a photo<br />
                          <span className="opacity-70">JPEG, PNG, WEBP · max 5 MB</span>
                        </p>
                      </>
                    )}
                    {file && (
                      <span className="absolute bottom-2 max-w-[90%] truncate text-[10px] font-medium text-[hsl(var(--accent-role))]">
                        {file.name}
                      </span>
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
                      className="h-10"
                    />
                    <p className="t-caption">Used for lab reminders. 10–15 digits.</p>
                  </div>

                  {/* Upload progress bar */}
                  {uploading && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[--color-muted-foreground]">Uploading…</span>
                        <span className="font-semibold tabular-nums">{progress}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[hsl(var(--surface-3))]">
                        <div
                          className="h-full rounded-full bg-[hsl(var(--accent-role))] transition-all duration-300"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <Button type="submit" className="h-10 w-full" disabled={uploading}>
                    {uploading ? <><Loader2 size={14} className="animate-spin" /> Uploading {progress}%</> : "Save changes"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </motion.div>

        </div>{/* end 2-col grid */}
      </motion.div>
    </ErrorBoundary>
  );
}
