"use client";

import { useState } from "react";

type RunRow = {
  id: string;
  result?: string | null;
  paused?: boolean;
  cancelled?: boolean;
  nodeInterventions?: { id: string; nodeId: string; action: string; reason: string | null; createdAt: Date }[];
};

type NodeRow = {
  id: string;
  nodeId: string;
  type: string;
  status: string;
};

const ACTION_LABELS: Record<string, string> = {
  pause_run: "Run paused",
  resume_run: "Run resumed",
  cancel_run: "Run cancelled",
  skip_node: "Node skipped",
  rerun_node: "Node re-run",
};

export function OperatorPanel({
  taskId,
  run,
  nodes,
}: {
  taskId: string;
  run: RunRow;
  nodes: NodeRow[];
}) {
  const [loading, setLoading] = useState<string | null>(null);
  const [skipConfirm, setSkipConfirm] = useState<string | null>(null);

  const runEnded = !!run.cancelled || run.result === "success" || run.result === "failed" || run.result === "cancelled";
  const canPauseResume = !runEnded && !run.cancelled;
  const canCancel = !runEnded && !run.cancelled;

  async function post(path: string) {
    setLoading(path);
    try {
      const res = await fetch(path, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) window.location.reload();
      else alert(data.error ?? "Request failed");
    } finally {
      setLoading(null);
      setSkipConfirm(null);
    }
  }

  const interventions = run.nodeInterventions ?? [];

  return (
    <section style={{ marginTop: "1rem", padding: "1rem", background: "#1e293b", borderRadius: 8 }}>
      <h2 style={{ marginTop: 0 }}>Operator</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1rem" }}>
        {canPauseResume && (
          <button
            type="button"
            onClick={() => post(`/api/tasks/${taskId}/${run.paused ? "resume" : "pause"}`)}
            disabled={!!loading}
            style={{
              padding: "0.5rem 1rem",
              background: run.paused ? "#22c55e" : "#64748b",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading === `/api/tasks/${taskId}/${run.paused ? "resume" : "pause"}` ? "…" : run.paused ? "Resume Run" : "Pause Run"}
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={() => (confirm("Cancel this run? Pending nodes will be skipped.") ? post(`/api/tasks/${taskId}/cancel`) : undefined)}
            disabled={!!loading}
            style={{
              padding: "0.5rem 1rem",
              background: "#dc2626",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading === `/api/tasks/${taskId}/cancel` ? "…" : "Cancel Run"}
          </button>
        )}
      </div>

      {nodes.length > 0 && (
        <div style={{ marginBottom: "1rem" }}>
          <h3 style={{ fontSize: "0.875rem", marginBottom: "0.5rem" }}>Per-node</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            {nodes.map((node) => {
              const canSkip = !run.cancelled && (node.status === "pending" || node.status === "running") && (node.type !== "verify" || run.paused);
              const canRerun = !run.cancelled && (node.status === "failed" || node.status === "skipped" || node.status === "completed");
              return (
                <li key={node.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span style={{ minWidth: 80, fontWeight: 500 }}>{node.nodeId}</span>
                  <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>{node.type} · {node.status}</span>
                  {canSkip && (
                    <button
                      type="button"
                      onClick={() => setSkipConfirm(node.id)}
                      disabled={!!loading}
                      style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", background: "#475569", color: "#e2e8f0", border: "none", borderRadius: 4, cursor: "pointer" }}
                    >
                      Skip
                    </button>
                  )}
                  {canRerun && (
                    <button
                      type="button"
                      onClick={() => post(`/api/nodes/${node.id}/rerun`)}
                      disabled={!!loading}
                      style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", background: "#334155", color: "#e2e8f0", border: "none", borderRadius: 4, cursor: "pointer" }}
                    >
                      {loading === `/api/nodes/${node.id}/rerun` ? "…" : "Rerun"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {skipConfirm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 }}>
          <div style={{ background: "#1e293b", padding: "1.5rem", borderRadius: 8, maxWidth: 360 }}>
            <p style={{ margin: "0 0 1rem" }}>Skip this node? Next runnable nodes will be enqueued.</p>
            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setSkipConfirm(null)} style={{ padding: "0.5rem 1rem", background: "#334155", color: "#e2e8f0", border: "none", borderRadius: 6, cursor: "pointer" }}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => post(`/api/nodes/${skipConfirm}/skip`)}
                style={{ padding: "0.5rem 1rem", background: "#f59e0b", color: "#000", border: "none", borderRadius: 6, cursor: "pointer" }}
              >
                Skip node
              </button>
            </div>
          </div>
        </div>
      )}

      {interventions.length > 0 && (
        <div>
          <h3 style={{ fontSize: "0.875rem", marginBottom: "0.5rem" }}>Intervention history</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: "0.875rem", color: "#94a3b8" }}>
            {interventions.map((i) => (
              <li key={i.id} style={{ padding: "0.25rem 0" }}>
                {new Date(i.createdAt).toLocaleString()} — {ACTION_LABELS[i.action] ?? i.action}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
