"use client";

import { useState } from "react";

export function RetryBlockedButton({ taskId, runId: _runId, label = "Retry blocked nodes" }: { taskId: string; runId: string; label?: string }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleRetry() {
    setLoading(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}/retry`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setDone(true);
        if (data.enqueued > 0) window.location.reload();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleRetry}
      disabled={loading || done}
      style={{
        padding: "0.5rem 1rem",
        background: done ? "#334155" : "#3b82f6",
        color: "#fff",
        border: "none",
        borderRadius: 6,
        cursor: loading || done ? "not-allowed" : "pointer",
        fontWeight: 500,
      }}
    >
      {loading ? "Enqueuing…" : done ? "Done" : label}
    </button>
  );
}
