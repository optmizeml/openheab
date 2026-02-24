"use client";

import Link from "next/link";

type Run = { id: string; startedAt: Date; endedAt: Date | null; result: string | null; summary: string | null; taskId: string | null };
type Monitor = {
  id: string;
  name: string;
  intent: string;
  intervalSec: number;
  enabled: boolean;
  mode?: string | null;
  status?: string | null;
  runs: Run[];
};

const STATUS_COLOR: Record<string, string> = {
  running: "#3b82f6",
  resolved: "#22c55e",
  needs_user: "#eab308",
  degraded: "#ef4444",
};

export function MonitorsList({ monitors }: { monitors: Monitor[] }) {
  async function toggleEnabled(id: string, enabled: boolean) {
    await fetch(`/api/monitors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    window.location.reload();
  }

  async function markResolved(id: string) {
    await fetch(`/api/monitors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markResolved: true }),
    });
    window.location.reload();
  }

  if (monitors.length === 0) {
    return (
      <p style={{ color: "#64748b", marginTop: "1rem" }}>
        No monitors yet. <Link href="/app/monitors/new" style={{ color: "#3b82f6" }}>Create one</Link> (e.g. &quot;Check for new support replies every 10 minutes&quot;).
      </p>
    );
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, marginTop: "1rem" }}>
      {monitors.map((m) => {
        const status = m.status ?? (m.enabled ? "running" : null);
        const statusColor = status ? STATUS_COLOR[status] ?? "#64748b" : "#64748b";
        return (
          <li
            key={m.id}
            style={{
              padding: "1rem",
              background: "#1a1a1a",
              borderRadius: 8,
              marginBottom: "0.75rem",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
              <div>
                <strong>{m.name}</strong>
                <span style={{ marginLeft: "0.5rem", fontSize: "0.75rem", color: "#64748b" }}>
                  {m.mode === "until_resolved" ? "until resolved" : "interval"}
                </span>
                {status && (
                  <span
                    style={{
                      marginLeft: "0.5rem",
                      fontSize: "0.75rem",
                      padding: "0.15rem 0.5rem",
                      borderRadius: 4,
                      background: statusColor,
                      color: "#fff",
                    }}
                  >
                    {status}
                  </span>
                )}
                <p style={{ margin: "0.25rem 0 0", color: "#94a3b8", fontSize: "0.9rem" }}>
                  {m.intent.slice(0, 120)}{m.intent.length > 120 ? "…" : ""}
                </p>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.8rem", color: "#64748b" }}>
                  Every {m.intervalSec < 3600 ? `${m.intervalSec / 60} min` : `${m.intervalSec / 3600}h`}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                {m.mode === "until_resolved" && m.enabled && (
                  <button
                    type="button"
                    onClick={() => markResolved(m.id)}
                    style={{
                      padding: "0.35rem 0.65rem",
                      fontSize: "0.85rem",
                      background: "#334155",
                      color: "#e2e8f0",
                      border: "none",
                      borderRadius: 6,
                      cursor: "pointer",
                    }}
                  >
                    Mark resolved
                  </button>
                )}
                {status === "needs_user" && (
                  <Link
                    href="/app/browser/connect"
                    style={{
                      padding: "0.35rem 0.65rem",
                      fontSize: "0.85rem",
                      background: "#b45309",
                      color: "#fff",
                      borderRadius: 6,
                      textDecoration: "none",
                    }}
                  >
                    Open connect
                  </Link>
                )}
                <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", whiteSpace: "nowrap" }}>
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => toggleEnabled(m.id, e.target.checked)}
                  />
                  <span>{m.enabled ? "On" : "Off"}</span>
                </label>
              </div>
            </div>
            {m.runs.length > 0 && (
              <div style={{ marginTop: "0.75rem", fontSize: "0.85rem", color: "#64748b" }}>
                Last runs:
                {m.runs.slice(0, 3).map((r) => (
                  <span key={r.id} style={{ marginLeft: "0.5rem" }}>
                    <Link href={r.taskId ? `/app/tasks/${r.taskId}` : "#"} style={{ color: "#94a3b8" }}>
                      {new Date(r.startedAt).toLocaleString()}
                    </Link>
                    {r.result && <span> — {r.result}</span>}
                  </span>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
