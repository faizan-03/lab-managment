"use client";

/**
 * Shared student/class-admin chat panel — a single thread with the admin pool.
 * Mounted at /student/chat and /classadmin/student-view/chat.
 */

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, MessageSquare, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useHeartbeat, useRealtimeChannel } from "@/hooks/useChatRealtime";
import { conversationTopic } from "@/lib/realtime/topics";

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

type ThreadResponse = { conversationId: string; messages: Message[] };

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StudentChatPanel() {
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useHeartbeat();

  // Initial load.
  useEffect(() => {
    let active = true;
    fetch("/api/student/chat")
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error ?? "Failed to load chat");
        return (await r.json()) as ThreadResponse;
      })
      .then((d) => {
        if (!active) return;
        setConversationId(d.conversationId);
        setMessages(d.messages);
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "Failed to load chat"))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  // Live admin replies.
  useRealtimeChannel<{ message: Message }>(
    conversationId ? conversationTopic(conversationId) : null,
    "new_message",
    ({ message }) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
    },
  );

  // Auto-scroll to newest.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;

    // Optimistic: render the message instantly, then reconcile with the server.
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      conversation_id: conversationId ?? "",
      sender_id: "me",
      sender_role: "STUDENT",
      body,
      created_at: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft("");
    setSending(true);

    try {
      const res = await fetch("/api/student/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = (await res.json()) as { message?: Message; error?: string };
      if (!res.ok || !data.message) {
        toast.error(data.error ?? "Failed to send");
        setMessages((prev) => prev.filter((m) => m.id !== tempId)); // roll back
        setDraft(body); // restore the text so it isn't lost
        return;
      }
      // Replace the temp message with the real one (dedupe vs the realtime echo).
      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== tempId);
        return withoutTemp.some((m) => m.id === data.message!.id)
          ? withoutTemp
          : [...withoutTemp, data.message!];
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Network error");
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(body);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-7rem)] max-w-2xl flex-col">
      <div className="mb-4 flex items-center gap-3">
        <MessageSquare size={22} className="text-[hsl(var(--primary))]" />
        <div>
          <h1 className="text-xl font-bold text-[--color-foreground]">Messages</h1>
          <p className="text-xs text-[--color-muted-foreground]">
            Chat directly with the lab admin. Replies arrive live; if no admin is
            online you&apos;ll also get an email.
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto rounded-xl border border-[--color-border] bg-[--color-card] p-4">
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className={cn("h-12", i % 2 ? "w-2/3" : "ml-auto w-1/2")} />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center">
            <p className="text-sm text-[--color-muted-foreground]">
              No messages yet. Say hello to start the conversation.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => {
              const mine = m.sender_role === "STUDENT" || m.sender_role === "CLASSADMIN";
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
                      {m.sender_role === "STUDENT" || m.sender_role === "CLASSADMIN" ? "You" : "Instructor"} · {m.pending ? "Sending…" : formatTime(m.created_at)}
                    </p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message…"
          maxLength={2000}
          disabled={loading}
        />
        <Button type="submit" size="icon" disabled={sending || loading || !draft.trim()}>
          {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </Button>
      </form>
    </div>
  );
}
