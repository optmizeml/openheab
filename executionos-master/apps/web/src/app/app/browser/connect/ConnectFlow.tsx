"use client";

import { useState } from "react";
import Link from "next/link";

export default function ConnectFlow({
  domain,
}: {
  domain: string;
}) {
  const [connectSessionId, setConnectSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState<"idle" | "start" | "complete">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    setError(null);
    setLoading("start");
    try {
      const res = await fetch("/api/browser/connect/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domain || "default" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to start connect session");
        setLoading("idle");
        return;
      }
      setConnectSessionId(data.connectSessionId);
      setLoading("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
      setLoading("idle");
    }
  }

  async function handleComplete() {
    if (!connectSessionId) return;
    setError(null);
    setLoading("complete");
    try {
      const res = await fetch("/api/browser/connect/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectSessionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to save session");
        setLoading("idle");
        return;
      }
      window.location.href = "/app/tasks";
      return;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
      setLoading("idle");
    }
  }

  return (
    <main style={{ maxWidth: 480, margin: "2rem auto", padding: "1rem" }}>
      <p>
        <Link href="/app/tasks" style={{ color: "#94a3b8" }}>
          ← Back
        </Link>
      </p>
      <h1>Connect browser session</h1>
      {domain && (
        <p>
          Domain: <strong>{domain}</strong>
        </p>
      )}
      {error && (
        <p style={{ color: "#ef4444", marginBottom: "1rem" }}>{error}</p>
      )}

      {!connectSessionId ? (
        <>
          <p>
            Click below to open a browser window. Log in to the site there, then
            return here and click &quot;I&apos;m logged in&quot; to save your
            session. ExecutionOS will use it for browser-based tasks.
          </p>
          <button
            type="button"
            onClick={handleStart}
            disabled={loading !== "idle"}
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1.5rem",
              background: "#3b82f6",
              color: "#fff",
              border: "none",
              borderRadius: 8,
              cursor: loading === "idle" ? "pointer" : "not-allowed",
              fontWeight: 600,
            }}
          >
            {loading === "start" ? "Opening browser…" : "Open browser and start session"}
          </button>
        </>
      ) : (
        <>
          <p>
            A browser window has opened. Log in to the site there, then click
            below to save your session.
          </p>
          <button
            type="button"
            onClick={handleComplete}
            disabled={loading !== "idle"}
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1.5rem",
              background: "#22c55e",
              border: "none",
              borderRadius: 8,
              cursor: loading === "idle" ? "pointer" : "not-allowed",
              fontWeight: 600,
            }}
          >
            {loading === "complete" ? "Saving…" : "I'm logged in — save session"}
          </button>
        </>
      )}
    </main>
  );
}
