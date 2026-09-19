"use client";

/**
 * Admin → Lab Attendants
 *
 * Creates the accounts that hold classes. An attendant sees only the classes he
 * is assigned, so this page is purely about the accounts themselves — the
 * assignment happens on the Classes page.
 */

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, UserPlus, Copy, Check, ShieldOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { LoadingButton } from "@/components/admin/LoadingButton";
import { TableSkeleton } from "@/components/ui/skeleton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";

type Attendant = {
  id: string;
  name: string;
  email: string;
  is_active: boolean;
  last_login_at: string | null;
  classCount: number;
  created_at: string;
};

async function jsonOrThrow(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export default function AttendantsPage() {
  const [attendants, setAttendants] = useState<Attendant[] | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [creating, setCreating] = useState(false);

  /** Sign-in details for the account just created, plus whether the e-mail sent. */
  const [issued, setIssued] = useState<
    { email: string; tempPassword: string; emailSent: boolean } | null
  >(null);
  const [copied, setCopied] = useState(false);

  const [toDeactivate, setToDeactivate] = useState<Attendant | null>(null);
  const [deactivating, setDeactivating] = useState(false);

  const load = useCallback(async () => {
    try {
      const body = await jsonOrThrow(await fetch("/api/admin/attendants"));
      setAttendants(body.attendants ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to load attendants");
      setAttendants([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      toast.error("Name and email are required");
      return;
    }
    setCreating(true);
    try {
      const body = await jsonOrThrow(
        await fetch("/api/admin/attendants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), email: email.trim() }),
        }),
      );
      setIssued({
        email: body.attendant.email,
        tempPassword: body.attendant.tempPassword,
        emailSent: body.attendant.emailSent,
      });
      setCopied(false);
      setName("");
      setEmail("");
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create attendant");
    } finally {
      setCreating(false);
    }
  }

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    setDeactivating(true);
    try {
      const body = await jsonOrThrow(
        await fetch(`/api/admin/attendants/${toDeactivate.id}`, { method: "DELETE" }),
      );
      toast.success(
        body.orphanedOfferings > 0
          ? `Deactivated. ${body.orphanedOfferings} class(es) now need a new instructor.`
          : "Attendant deactivated.",
      );
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to deactivate");
    } finally {
      setDeactivating(false);
      setToDeactivate(null);
    }
  }

  return (
    <ErrorBoundary>
      <div className="max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[--color-foreground]">Lab Attendants</h1>
          <p className="mt-1 text-sm text-[--color-muted-foreground]">
            Each attendant manages only the classes assigned to them — their students, tasks,
            attendance and requests. They cannot see another attendant&apos;s classes. Creating one
            emails them their sign-in details.
          </p>
        </div>

        {issued && (
          <Card className="border-[hsl(var(--primary)/0.4)]">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                {issued.emailSent
                  ? `Sign-in details sent to ${issued.email}`
                  : `Account created for ${issued.email}`}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-md bg-[--color-muted] px-3 py-2 font-mono text-sm">
                  {issued.tempPassword}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(issued.tempPassword);
                    setCopied(true);
                  }}
                  aria-label="Copy temporary password"
                  className="rounded-md border border-[--color-border] p-2 hover:bg-[--color-muted]"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              {issued.emailSent ? (
                <p className="text-xs text-[--color-muted-foreground]">
                  Emailed to them with sign-in instructions. The password is the part of their
                  address before the <code>@</code>, so you can always repeat it — and they are
                  required to change it the first time they sign in.
                </p>
              ) : (
                <p className="text-xs text-[--color-destructive]">
                  The account was created, but the email could not be sent. Pass these details on
                  yourself. The password is the part of their address before the <code>@</code>.
                </p>
              )}
              <button
                type="button"
                onClick={() => setIssued(null)}
                className="text-xs text-[--color-primary] hover:underline"
              >
                Dismiss
              </button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus size={16} className="text-[--color-primary]" /> New Attendant
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={create} className="flex flex-col gap-3 sm:flex-row">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Sana Iqbal"
                  maxLength={120}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="22021519-040@uog.edu.pk"
                  maxLength={200}
                />
                <p className="text-xs text-[--color-muted-foreground]">
                  {email.includes("@") && email.split("@")[0]
                    ? <>Their password will be <code>{email.split("@")[0]}</code>, emailed to them.</>
                    : "Their password will be the part before the @, emailed to them."}
                </p>
              </div>
              <div className="sm:self-end">
                <LoadingButton type="submit" loading={creating} className="w-full sm:w-auto">
                  <UserPlus size={14} className="mr-1.5" />
                  Create
                </LoadingButton>
              </div>
            </form>
          </CardContent>
        </Card>

        {attendants === null ? (
          <TableSkeleton />
        ) : attendants.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-[--color-muted-foreground]">
              No lab attendants yet.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {attendants.map((a) => (
              <Card key={a.id}>
                <CardContent className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[--color-foreground]">{a.name}</span>
                      {!a.is_active && <Badge variant="destructive">deactivated</Badge>}
                    </div>
                    <p className="truncate text-xs text-[--color-muted-foreground]">
                      {a.email} · {a.classCount} class{a.classCount === 1 ? "" : "es"} ·{" "}
                      {a.last_login_at
                        ? `last seen ${new Date(a.last_login_at).toLocaleDateString()}`
                        : "never signed in"}
                    </p>
                  </div>
                  {a.is_active && (
                    <button
                      type="button"
                      onClick={() => setToDeactivate(a)}
                      aria-label={`Deactivate ${a.name}`}
                      className="shrink-0 rounded px-2 py-1 text-[--color-destructive] hover:bg-[--color-muted]"
                    >
                      <ShieldOff size={15} />
                    </button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog
          isOpen={toDeactivate !== null}
          onClose={() => setToDeactivate(null)}
          onConfirm={confirmDeactivate}
          title={`Deactivate ${toDeactivate?.name}?`}
          description={
            (toDeactivate?.classCount ?? 0) > 0
              ? `They can no longer sign in. Their ${toDeactivate?.classCount} class(es) stay exactly as they are — reassign them to another instructor from the Classes page.`
              : "They can no longer sign in. This can be reversed by an admin."
          }
          confirmText="Deactivate"
          isDestructive
          isLoading={deactivating}
        />
      </div>
    </ErrorBoundary>
  );
}
