"use client";

/**
 * Admin chat inbox — conversation list (left) + active thread (right).
 * Live via Realtime: the shared admin:inbox channel triggers a list refetch,
 * and the open conversation channel appends messages instantly.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Loader2, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useHeartbeat, useRealtimeChannel } from "@/hooks/useChatRealtime";
import { adminInboxTopic, conversationTopic, staffInboxTopic } from "@/lib/realtime/topics";

type Conversation = {
  id: string;
  student: { id: string; name: string; roll_number: string | null; section: string | null };
  last_message_at: string;
  last_message_preview: string | null;
  admin_unread: number;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_role: "STUDENT" | "CLASSADMIN" | "LAB_ATTENDANT" | "ADMIN";
  body: string;
  created_at: string;
  /** Local-only flag while an optimistic message is in flight. */
  pending?: boolean;
};

type AdminThread = {
  conversationId: string;
  student: { id: string; name: string; roll_number: string | null; section: string | null };
  messages: Message[];
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminChatPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [thread, setThread] = useState<AdminThread | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  /** Own identity, needed to subscribe to the right inbox channel. */
  const [me, setMe] = useState<{ id: string; role: string } | null>(null);

  useHeartbeat();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && d && setMe({ id: d.id, role: d.role }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const loadList = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/chat");
      if (!res.ok) throw new Error("Failed to load conversations");
      const data = (await res.json()) as { conversations: Conversation[] };
      setConversations(data.conversations);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load conversations");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  // New activity → refresh the list/badges.
  //
  // An admin watches the shared pool channel; an instructor watches only their
  // own, so they are not woken by — and cannot infer the existence of — another
  // instructor's conversations. Empty topic until identity resolves, which the
  // hook treats as "do not subscribe".
  const inboxTopic = !me
    ? ""
    : me.role === "ADMIN"
      ? adminInboxTopic()
      : staffInboxTopic(me.id);

  useRealtimeChannel<{ conversationId: string }>(inboxTopic, "inbox_update", () => {
    void loadList();
  });

  // Open a conversation.
  const openConversation = useCallback(async (id: string) => {
    setActiveId(id);
    setThread(null);
    setThreadLoading(true);
    try {
      const res = await fetch(`/api/admin/chat/${id}`);
      if (!res.ok) throw new Error("Failed to load conversation");
      const data = (await res.json()) as AdminThread;
      setThread(data);
      // Clear the unread badge locally now that it's read server-side.
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, admin_unread: 0 } : c)),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setThreadLoading(false);
    }
  }, []);

  // Live messages for the open thread.
  useRealtimeChannel<{ message: Message }>(
    activeId ? conversationTopic(activeId) : null,
    "new_message",
    ({ message }) => {
      setThread((prev) => {
        if (!prev || prev.conversationId !== message.conversation_id) return prev;
        if (prev.messages.some((m) => m.id === message.id)) return prev;
        return { ...prev, messages: [...prev.messages, message] };
      });
    },
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread?.messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending || !activeId) return;
    const id = activeId;

    // Optimistic: render the reply instantly, then reconcile with the server.
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      conversation_id: id,
      sender_id: "me",
      sender_role: "ADMIN",
      body,
      created_at: new Date().toISOString(),
      pending: true,
    };
    setThread((prev) =>
      prev && prev.conversationId === id ? { ...prev, messages: [...prev.messages, optimistic] } : prev,
    );
    setDraft("");
    setSending(true);

    try {
      const res = await fetch(`/api/admin/chat/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok || !data.message) {
        toast.error(data.error ?? "Failed to send");
        setThread((prev) =>
          prev && prev.conversationId === id
            ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) }
            : prev,
        );
        setDraft(body);
        return;
      }
      // Replace the temp message with the real one (dedupe vs the realtime echo).
      setThread((prev) => {
        if (!prev || prev.conversationId !== id) return prev;
        const withoutTemp = prev.messages.filter((m) => m.id !== tempId);
        const messages = withoutTemp.some((m) => m.id === data.message!.id)
          ? withoutTemp
          : [...withoutTemp, data.message!];
        return { ...prev, messages };
      });
      void loadList();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Network error");
      setThread((prev) =>
        prev && prev.conversationId === id
          ? { ...prev, messages: prev.messages.filter((m) => m.id !== tempId) }
          : prev,
      );
      setDraft(body);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] gap-4">
      {/* ── Conversation list ─────────────────────────────────────────── */}
      <aside
        className={cn(
          "flex w-full flex-col rounded-xl border border-[--color-border] bg-[--color-card] md:w-80",
          activeId ? "hidden md:flex" : "flex",
        )}
      >
        <div className="flex items-center gap-2 border-b border-[--color-border] px-4 py-3">
          <MessageSquare size={18} className="text-[hsl(var(--primary))]" />
          <h1 className="text-sm font-bold text-[--color-foreground]">Messages</h1>
        </div>
        <div className="flex-1 overflow-y-auto">
          {listLoading ? (
            <div className="space-y-2 p-3">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <p className="p-6 text-center text-sm text-[--color-muted-foreground]">
              No conversations yet.
            </p>
          ) : (
            conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => openConversation(c.id)}
                className={cn(
                  "flex w-full flex-col gap-1 border-b border-[--color-border] px-4 py-3 text-left transition-colors hover:bg-[hsl(220_16%_16%)]",
                  activeId === c.id && "bg-[hsl(220_16%_16%)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[--color-foreground]">
                    {c.student.name}
                  </span>
                  {c.admin_unread > 0 && (
                    <Badge variant="destructive" className="shrink-0">
                      {c.admin_unread}
                    </Badge>
                  )}
                </div>
                <span className="truncate text-[11px] text-[--color-muted-foreground]">
                  {c.student.roll_number ?? "—"}
                  {c.student.section ? ` · ${c.student.section}` : ""}
                </span>
                {c.last_message_preview && (
                  <span className="truncate text-xs text-[--color-muted-foreground]">
                    {c.last_message_preview}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* ── Active thread ─────────────────────────────────────────────── */}
      <section
        className={cn(
          "flex-1 flex-col rounded-xl border border-[--color-border] bg-[--color-card]",
          activeId ? "flex" : "hidden md:flex",
        )}
      >
        {!activeId ? (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-[--color-muted-foreground]">
              Select a conversation to view messages.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-[--color-border] px-4 py-3">
              <button
                onClick={() => setActiveId(null)}
                className="md:hidden text-[--color-muted-foreground]"
                aria-label="Back to list"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[--color-foreground]">
                  {thread?.student.name ?? "…"}
                </p>
                <p className="truncate text-[11px] text-[--color-muted-foreground]">
                  {thread?.student.roll_number ?? ""}
                  {thread?.student.section ? ` · ${thread.student.section}` : ""}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {threadLoading ? (
                <div className="space-y-3">
                  {[...Array(4)].map((_, i) => (
                    <Skeleton key={i} className={cn("h-12", i % 2 ? "w-2/3" : "ml-auto w-1/2")} />
                  ))}
                </div>
              ) : thread && thread.messages.length > 0 ? (
                <div className="space-y-3">
                  {thread.messages.map((m) => {
                    const mine = m.sender_role === "ADMIN" || m.sender_role === "LAB_ATTENDANT";
                    return (
                      <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                        <div
                          className={cn(
                            "max-w-[80%] rounded-2xl px-4 py-2 text-sm transition-opacity",
                            mine
                              ? "bg-[hsl(var(--primary)/0.85)] text-white"
                              : "border border-[--color-border] bg-[hsl(220_16%_16%)] text-[--color-foreground]",
                            m.pending && "opacity-60",
                          )}
                        >
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                          <p className={cn("mt-1 text-[10px]", mine ? "text-white/70" : "text-[--color-muted-foreground]")}>
                            {mine ? "You" : "Student"} · {m.pending ? "Sending…" : formatTime(m.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>
              ) : (
                <p className="text-center text-sm text-[--color-muted-foreground]">No messages yet.</p>
              )}
            </div>

            <form onSubmit={handleSend} className="flex gap-2 border-t border-[--color-border] p-3">
              <Input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type a reply…"
                maxLength={2000}
                disabled={threadLoading}
              />
              <Button type="submit" size="icon" disabled={sending || threadLoading || !draft.trim()}>
                {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </Button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
