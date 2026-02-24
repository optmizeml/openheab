"use client";

import Link from "next/link";
import { useState } from "react";

type Run = { id: string; startedAt: Date; endedAt: Date | null; result: string | null; verified: boolean };
type Responsibility = {
  id: string;
  name: string;
  intent: string;
  status: string;
  scheduleType: string;
  intervalSec: number | null;
  primaryDomain: string | null;
  runs: Run[];
};

export function ResponsibilitiesClient({ responsibilities }: { responsibilities: Responsibility[] }) {
  const [loading, setLoading] = useState<string | null>(null);

  async function patch(id: string, data: { status?: string }) {
    setLoading(id);
    try {
      const res = await fetch(`/api/responsibilities/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) window.location.reload();
    } finally {
      setLoading(null);
    }
  }

  async function runNow(id: string) {
    setLoading(id);
    try {
      const res = await fetch(`/api/responsibilities/${id}`, {
        method: "POST",
        headers: { "X-Action": "run" },
      });
      if (res.ok) window.location.reload();
    } finally {
      setLoading(null);
    }
  }

  if (responsibilities.length === 0) {
    return (
      <p style={{ marginTop: "1.5rem", color: "#64748b" }}>
        No responsibilities yet. Create one from the Command Center or &quot;New responsibility&quot;.
      </p>
    );
  }

  return (
    <ul style={{ listStyle: "none", padding: 0, marginTop: "1.5rem" }}>
      {responsibilities.map((r) => {
        const lastRun = r.runs[0];
        const successRate =
          r.runs.length > 0
            ? (r.runs.filter((x) => x.result === "success" && x.verified).length / r.runs.length) * 100
            : null;
        return (
          <li
            key={r.id}
            style={{
              padding: "1rem",
              background: "#1a1a1a",
              borderRadius: 8,
              marginBottom: "0.75rem",
              borderLeft: `4px solid ${
                r.status === "needs_you" ? "#f59e0b" : r.status === "active" ? "#22c55e" : r.status === "satisfied" ? "#15803d" : r.status === "error" ? "#b91c1c" : "#64748b"
              }`,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem" }}>
              <div>
                <strong>{r.name}</strong>
                <span
                  style={{
                    marginLeft: "0.5rem",
                    fontSize: "0.8rem",
                    padding: "0.15rem 0.5rem",
                    borderRadius: 4,
                    background:
                      r.status === "needs_you" ? "#854d0e" : r.status === "active" ? "#166534" : r.status === "satisfied" ? "#166534" : r.status === "error" ? "#7f1d1d" : "#334155",
                    color: "#fff",
                  }}
                >
                  {r.status.replace(/_/g, " ")}
                </span>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.9rem", color: "#94a3b8" }}>{r.intent.slice(0, 80)}{r.intent.length > 80 ? "…" : ""}</p>
                <p style={{ margin: "0.25rem 0 0", fontSize: "0.8rem", color: "#64748b" }}>
                  {r.scheduleType === "manual" ? "Manual" : `Every ${r.intervalSec ?? 0}s`}
                  {lastRun && ` · Last run: ${lastRun.result ?? "—"} ${lastRun.verified ? "✓" : ""}`}
                  {successRate != null && ` · ${Math.round(successRate)}% success`}
                </p>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                {r.status === "active" && (
                  <button
                    type="button"
                    onClick={() => patch(r.id, { status: "paused" })}
                    disabled={loading === r.id}
                    style={{ padding: "0.35rem 0.75rem", background: "#475569", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: "0.85rem" }}
                  >
                    Pause
                  </button>
                )}
                {r.status === "paused" && (
                  <button
                    type="button"
                    onClick={() => patch(r.id, { status: "active" })}
                    disabled={loading === r.id}
                    style={{ padding: "0.35rem 0.75rem", background: "#22c55e", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: "0.85rem" }}
                  >
                    Resume
                  </button>
                )}
                {r.scheduleType !== "manual" && (
                  <button
                    type="button"
                    onClick={() => runNow(r.id)}
                    disabled={loading === r.id}
                    style={{ padding: "0.35rem 0.75rem", background: "#1e3a5f", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: "0.85rem" }}
                  >
                    Run now
                  </button>
                )}
                {(r.status === "needs_you" || r.status === "error") && r.primaryDomain && (
                  <Link
                    href={`/app/browser/connect?domain=${encodeURIComponent(r.primaryDomain)}`}
                    style={{ padding: "0.35rem 0.75rem", background: "#f59e0b", color: "#000", borderRadius: 6, textDecoration: "none", fontSize: "0.85rem" }}
                  >
                    Connect
                  </Link>
                )}
                <Link href={`/app/responsibilities/${r.id}`} style={{ padding: "0.35rem 0.75rem", color: "#94a3b8", fontSize: "0.85rem" }}>
                  View details
                </Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
