"use client";

import Link from "next/link";
import { useState } from "react";

type Run = { id: string; taskId: string; startedAt: Date; endedAt: Date | null; result: string | null; verified: boolean; summary: string | null };

export function ResponsibilityDetailClient({
  responsibility,
  runs,
}: {
  responsibility: {
    id: string;
    name: string;
    intent: string;
    status: string;
    scheduleType: string;
    intervalSec: number | null;
    primaryDomain: string | null;
    monitorId: string | null;
  };
  runs: Run[];
}) {
  const [loading, setLoading] = useState(false);

  async function patch(data: { status?: string }) {
    setLoading(true);
    try {
      const res = await fetch(`/api/responsibilities/${responsibility.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) window.location.reload();
    } finally {
      setLoading(false);
    }
  }

  async function runNow() {
    setLoading(true);
    try {
      const res = await fetch(`/api/responsibilities/${responsibility.id}`, { method: "POST", headers: { "X-Action": "run" } });
      if (res.ok) window.location.reload();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ marginTop: "1rem" }}>
      <div style={{ padding: "1rem", background: "#1e293b", borderRadius: 8, marginBottom: "1rem" }}>
        <p><strong>Status:</strong> {responsibility.status}</p>
        <p><strong>Schedule:</strong> {responsibility.scheduleType === "manual" ? "Manual" : `Every ${responsibility.intervalSec ?? 0}s`}</p>
        {responsibility.primaryDomain && <p><strong>Domain:</strong> {responsibility.primaryDomain}</p>}
        <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {responsibility.status === "active" && (
            <button type="button" onClick={() => patch({ status: "paused" })} disabled={loading} style={{ padding: "0.4rem 0.8rem", background: "#475569", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Pause
            </button>
          )}
          {responsibility.status === "paused" && (
            <button type="button" onClick={() => patch({ status: "active" })} disabled={loading} style={{ padding: "0.4rem 0.8rem", background: "#22c55e", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Resume
            </button>
          )}
          {responsibility.monitorId && (
            <button type="button" onClick={runNow} disabled={loading} style={{ padding: "0.4rem 0.8rem", background: "#1e3a5f", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Run now
            </button>
          )}
          {responsibility.status === "needs_you" && responsibility.primaryDomain && (
            <Link href={`/app/browser/connect?domain=${encodeURIComponent(responsibility.primaryDomain)}`} style={{ padding: "0.4rem 0.8rem", background: "#f59e0b", color: "#000", borderRadius: 6, textDecoration: "none" }}>
              Connect domain
            </Link>
          )}
        </div>
      </div>

      <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Run history</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {runs.map((r) => (
          <li key={r.id} style={{ padding: "0.5rem 0", borderBottom: "1px solid #334155" }}>
            <Link href={`/app/tasks/${r.taskId}`} style={{ color: "#93c5fd" }}>{new Date(r.startedAt).toLocaleString()}</Link>
            <span style={{ marginLeft: "0.5rem", color: r.result === "success" ? "#22c55e" : "#94a3b8" }}>{r.result ?? "—"}</span>
            {r.verified && <span style={{ marginLeft: "0.25rem" }}>✓</span>}
            {r.summary && <span style={{ marginLeft: "0.5rem", fontSize: "0.85rem", color: "#64748b" }}>{r.summary}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
