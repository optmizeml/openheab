"use client";

import Link from "next/link";
import { useState } from "react";

type Device = { id: string; status: string } | null;
type Session = {
  id: string;
  domain: string;
  health: string;
  lastUsedAt: Date | null;
  notes: string | null;
};

export function ConnectionsClient({
  device,
  sessions,
}: {
  device: Device;
  sessions: Session[];
}) {
  const [testing, setTesting] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  async function handleRemove(sessionId: string) {
    if (!confirm("Remove this connection? You will need to log in again for this domain.")) return;
    setRemoving(sessionId);
    try {
      const res = await fetch(`/api/connections/sessions/${sessionId}`, { method: "DELETE" });
      if (res.ok) window.location.reload();
    } finally {
      setRemoving(null);
    }
  }

  async function handleTest(domain: string) {
    setTesting(domain);
    setTaskId(null);
    try {
      const res = await fetch("/api/connections/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.taskId) {
        setTaskId(data.taskId);
      }
    } finally {
      setTesting(null);
    }
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      <section style={{ marginBottom: "1.5rem" }}>
        <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>ExecutionOS Device</h2>
        {device ? (
          <p>
            Status: <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{device.status}</span>
          </p>
        ) : (
          <p style={{ color: "#64748b" }}>No device yet. Connect a domain below to create one.</p>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Connected domains</h2>
        {sessions.length === 0 ? (
          <div style={{
            padding: "1.5rem",
            background: "#1e293b",
            border: "1px solid #334155",
            borderRadius: 8,
            textAlign: "center",
          }}>
            <p style={{ color: "#94a3b8", marginBottom: "1rem", fontSize: "1rem" }}>
              Connect a site to start
            </p>
            <Link href="/app/browser/connect" style={{
              display: "inline-block",
              padding: "0.5rem 1rem",
              background: "#3b82f6",
              color: "#fff",
              borderRadius: 6,
              textDecoration: "none",
            }}>
              Connect your first domain
            </Link>
          </div>
        ) : (
          {sessions.some((s) => s.health === "expired" || s.health === "needs_user" || s.health === "captcha") && (
            <div style={{
              padding: "1rem",
              background: "#422006",
              border: "1px solid #b45309",
              borderRadius: 8,
              marginBottom: "1rem",
            }}>
              <p style={{ color: "#fcd34d", margin: 0, fontWeight: 500 }}>
                Reconnect to continue automation
              </p>
            </div>
          )}
          {sessions.every((s) => s.health === "ok") && sessions.length > 0 && (
            <div style={{
              padding: "1rem",
              background: "#14532d",
              border: "1px solid #22c55e",
              borderRadius: 8,
              marginBottom: "1rem",
            }}>
              <p style={{ color: "#86efac", margin: 0, fontWeight: 500 }}>
                All systems operational
              </p>
            </div>
          )}
          <ul style={{ listStyle: "none", padding: 0 }}>
            {sessions.map((s) => (
              <li
                key={s.id}
                style={{
                  padding: "1rem",
                  background: "#1a1a1a",
                  borderRadius: 8,
                  marginBottom: "0.75rem",
                  borderLeft: `4px solid ${
                    s.health === "ok" ? "#22c55e" : s.health === "needs_user" || s.health === "captcha" ? "#eab308" : "#ef4444"
                  }`,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div>
                    <strong>{s.domain}</strong>
                    <span
                      style={{
                        marginLeft: "0.5rem",
                        fontSize: "0.8rem",
                        padding: "0.15rem 0.5rem",
                        borderRadius: 4,
                        background: s.health === "ok" ? "#166534" : "#854d0e",
                        color: "#fff",
                      }}
                    >
                      {s.health}
                    </span>
                    {s.lastUsedAt && (
                      <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "#64748b" }}>
                        Last used: {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                    )}
                    {s.notes && (
                      <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "#94a3b8" }}>
                        {s.notes}
                      </p>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <Link
                      href={`/app/browser/connect?domain=${encodeURIComponent(s.domain)}`}
                      style={{
                        padding: "0.4rem 0.75rem",
                        background: "#334155",
                        color: "#e2e8f0",
                        borderRadius: 6,
                        textDecoration: "none",
                        fontSize: "0.9rem",
                      }}
                    >
                      {s.health === "ok" ? "Reconnect" : "Connect"}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleTest(s.domain)}
                      disabled={testing !== null}
                      style={{
                        padding: "0.4rem 0.75rem",
                        background: testing === s.domain ? "#475569" : "#1e3a5f",
                        color: "#fff",
                        border: "none",
                        borderRadius: 6,
                        cursor: testing === s.domain ? "not-allowed" : "pointer",
                        fontSize: "0.9rem",
                      }}
                    >
                      {testing === s.domain ? "Running…" : "Test session"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(s.id)}
                      disabled={removing !== null}
                      style={{
                        padding: "0.4rem 0.75rem",
                        background: removing === s.id ? "#475569" : "#7f1d1d",
                        color: "#fff",
                        border: "none",
                        borderRadius: 6,
                        cursor: removing === s.id ? "not-allowed" : "pointer",
                        fontSize: "0.9rem",
                      }}
                    >
                      {removing === s.id ? "…" : "Remove"}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {taskId && (
        <p style={{ marginTop: "1rem", color: "#22c55e" }}>
          Test started.{" "}
          <Link href={`/app/tasks/${taskId}`} style={{ color: "#93c5fd" }}>
            View task →
          </Link>
        </p>
      )}

      <p style={{ marginTop: "1.5rem" }}>
        <Link
          href="/app/browser/connect"
          style={{
            display: "inline-block",
            padding: "0.5rem 1rem",
            background: "#3b82f6",
            color: "#fff",
            borderRadius: 8,
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          Connect new domain
        </Link>
      </p>
    </div>
  );
}
