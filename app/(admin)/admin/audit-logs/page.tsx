"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";

type AuditLog = {
  id: string;
  action: string;
  actor_id: string;
  entity_type: string | null;
  entity_id: string | null;
  ip_address: string;
  created_at: string;
};

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/audit-logs")
      .then(async (r) => {
        if (!r.ok) throw new Error(await r.text());
        return r.json() as Promise<{ logs?: AuditLog[] }>;
      })
      .then((d) => setLogs(d.logs ?? []))
      .catch(() => toast.error("Failed to load audit logs"))
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return <p className="text-[--color-muted-foreground]">Loading…</p>;

  return (
    <div className="max-w-5xl space-y-4">
      <h1 className="text-2xl font-semibold">Audit Logs</h1>
      <Card>
        <CardContent className="p-0">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[--color-border] text-[--color-muted-foreground]">
                <th className="text-left px-4 py-3">Action</th>
                <th className="text-left px-4 py-3">Entity</th>
                <th className="text-left px-4 py-3">IP</th>
                <th className="text-left px-4 py-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-[--color-muted-foreground]"
                  >
                    No audit logs.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-[--color-border] hover:bg-[--color-muted]/30"
                  >
                    <td className="px-4 py-2 font-mono font-medium">
                      {log.action}
                    </td>
                    <td className="px-4 py-2 text-[--color-muted-foreground]">
                      {log.entity_type ?? "—"}
                      {log.entity_id
                        ? ` · ${log.entity_id.slice(0, 8)}${log.entity_id.length > 8 ? "…" : ""}`
                        : ""}
                    </td>
                    <td className="px-4 py-2 text-[--color-muted-foreground]">
                      {log.ip_address}
                    </td>
                    <td className="px-4 py-2 text-[--color-muted-foreground]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
