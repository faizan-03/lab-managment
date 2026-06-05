"use client";

import { useEffect, useRef } from "react";
import { getBrowserRealtimeClient } from "@/lib/realtime/browser";

const HEARTBEAT_MS = 25_000;

/**
 * Sends a presence heartbeat every ~25s while mounted, so the server can tell
 * the user is online (and skip the offline email fallback). Fires once
 * immediately on mount.
 */
export function useHeartbeat(enabled = true): void {
  useEffect(() => {
    if (!enabled) return;

    const ping = () => {
      void fetch("/api/chat/heartbeat", { method: "POST" }).catch(() => undefined);
    };

    ping();
    const id = setInterval(ping, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [enabled]);
}

/**
 * Subscribes to a Realtime broadcast channel and invokes `onEvent` with the
 * payload of each matching broadcast. Re-subscribes when `topic`/`event` change.
 *
 * `onEvent` is kept in a ref so the subscription isn't torn down on every
 * render when callers pass an inline handler.
 */
export function useRealtimeChannel<T = unknown>(
  topic: string | null,
  event: string,
  onEvent: (payload: T) => void,
): void {
  const handlerRef = useRef(onEvent);
  useEffect(() => {
    handlerRef.current = onEvent;
  });

  useEffect(() => {
    if (!topic) return;

    const client = getBrowserRealtimeClient();
    const channel = client.channel(topic);

    // supabase-js's broadcast `.on` overload is awkward to satisfy generically;
    // cast the method to the exact signature we use (runtime behaviour is correct).
    const onBroadcast = channel.on.bind(channel) as unknown as (
      type: "broadcast",
      filter: { event: string },
      cb: (message: { payload: T }) => void,
    ) => typeof channel;

    onBroadcast("broadcast", { event }, (message) => {
      handlerRef.current(message.payload);
    }).subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [topic, event]);
}
