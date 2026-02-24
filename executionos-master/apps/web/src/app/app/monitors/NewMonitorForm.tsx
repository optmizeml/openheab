"use client";

import { useState } from "react";

export function NewMonitorForm({
  presetName,
  presetIntent,
  presetIntervalSec,
}: {
  presetName?: string;
  presetIntent?: string;
  presetIntervalSec?: number;
} = {}) {
  const [name, setName] = useState(presetName ?? "");
  const [intent, setIntent] = useState(presetIntent ?? "");
  const [intervalSec, setIntervalSec] = useState(presetIntervalSec ?? 3600);
  const [mode, setMode] = useState<"interval" | "until_resolved">("interval");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isPreset = Boolean(presetName || presetIntent);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name || "Monitor",
          intent: intent || "Check status",
          intervalSec,
          mode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to create");
        setLoading(false);
        return;
      }
      window.location.href = "/app/monitors";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
      setLoading(false);
    }
  }

  async function handlePresetSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: presetName ?? "Monitor",
          intent: presetIntent ?? "Check status",
          intervalSec: presetIntervalSec ?? 3600,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Failed");
        setLoading(false);
        return;
      }
      window.location.href = "/app/monitors";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setLoading(false);
    }
  }

  if (isPreset) {
    return (
      <form onSubmit={handlePresetSubmit} style={{ display: "inline" }}>
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: "0.5rem 1rem",
            background: "#334155",
            color: "#e2e8f0",
            border: "none",
            borderRadius: 6,
            cursor: loading ? "not-allowed" : "pointer",
            fontSize: "0.9rem",
          }}
        >
          {loading ? "…" : presetName}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {error && <p style={{ color: "#ef4444" }}>{error}</p>}
      <label>
        Name
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Check invoices daily"
          style={{ display: "block", width: "100%", marginTop: "0.25rem", padding: "0.5rem" }}
        />
      </label>
      <label>
        Intent (what to run on schedule)
        <textarea
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          placeholder="e.g. Check for new support replies and update ticket"
          rows={3}
          style={{ display: "block", width: "100%", marginTop: "0.25rem", padding: "0.5rem" }}
        />
      </label>
      <label>
        Mode
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as "interval" | "until_resolved")}
          style={{ display: "block", width: "100%", marginTop: "0.25rem", padding: "0.5rem" }}
        >
          <option value="interval">Interval (run every N seconds)</option>
          <option value="until_resolved">Until resolved (keep running until verified or cancelled)</option>
        </select>
      </label>
      <label>
        Interval (seconds)
        <input
          type="number"
          min={60}
          max={86400}
          value={intervalSec}
          onChange={(e) => setIntervalSec(Number(e.target.value) || 3600)}
          style={{ display: "block", width: "100%", marginTop: "0.25rem", padding: "0.5rem" }}
        />
        <small style={{ color: "#64748b" }}>
          {intervalSec < 3600 ? `${intervalSec / 60} minutes` : `${intervalSec / 3600} hours`}
        </small>
      </label>
      <button
        type="submit"
        disabled={loading}
        style={{
          padding: "0.75rem 1.5rem",
          background: loading ? "#475569" : "#3b82f6",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          cursor: loading ? "not-allowed" : "pointer",
          fontWeight: 600,
        }}
      >
        {loading ? "Creating…" : "Create monitor"}
      </button>
    </form>
  );
}
