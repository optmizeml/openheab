"use client";

export function ProofShareClient({
  task,
}: {
  task: {
    id: string;
    intent: string;
    resultSummary: string | null;
    verified: boolean;
    outcomeValue: number | null;
  };
}) {
  return (
    <div>
      <div style={{
        textAlign: "center",
        marginBottom: "2rem",
        padding: "2rem",
        background: "#0f172a",
        borderRadius: 12,
      }}>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem", fontWeight: 600 }}>
          ExecutionOS Completed
        </h1>
        <p style={{ fontSize: "1.25rem", color: "#94a3b8", marginBottom: "1rem" }}>
          {task.intent}
        </p>
        {task.verified && (
          <div style={{
            display: "inline-block",
            padding: "0.5rem 1rem",
            background: "#14532d",
            border: "1px solid #22c55e",
            borderRadius: 6,
            color: "#86efac",
            fontWeight: 600,
            marginBottom: "1rem",
          }}>
            ✓ Confirmed
          </div>
        )}
        {task.outcomeValue && (
          <p style={{ fontSize: "1.5rem", color: "#22c55e", fontWeight: 600, marginTop: "1rem" }}>
            Value saved: ${task.outcomeValue.toFixed(2)}
          </p>
        )}
      </div>

      {task.resultSummary && (
        <div style={{
          padding: "1.5rem",
          background: "#1e293b",
          border: "1px solid #334155",
          borderRadius: 8,
          marginBottom: "2rem",
        }}>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>What was done</h2>
          <p style={{ color: "#e2e8f0", lineHeight: 1.6 }}>{task.resultSummary}</p>
        </div>
      )}

      <div style={{
        padding: "1.5rem",
        background: "#1e293b",
        border: "1px solid #334155",
        borderRadius: 8,
        marginBottom: "2rem",
      }}>
        <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Proof</h2>
        <p style={{ color: "#94a3b8", fontSize: "0.9rem" }}>
          This action was verified and confirmed. ExecutionOS handles tasks automatically so you don't have to.
        </p>
        <a
          href={`/api/tasks/${task.id}/proof-pack`}
          download
          style={{
            display: "inline-block",
            marginTop: "1rem",
            padding: "0.75rem 1.5rem",
            background: "#3b82f6",
            color: "#fff",
            borderRadius: 6,
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Download Proof Pack
        </a>
      </div>

      <div style={{
        textAlign: "center",
        padding: "2rem",
        background: "#0f172a",
        borderRadius: 8,
      }}>
        <p style={{ color: "#94a3b8", marginBottom: "1rem" }}>
          Want ExecutionOS to handle tasks for you?
        </p>
        <a
          href="/"
          style={{
            display: "inline-block",
            padding: "0.75rem 1.5rem",
            background: "#3b82f6",
            color: "#fff",
            borderRadius: 6,
            textDecoration: "none",
            fontWeight: 500,
          }}
        >
          Get Started
        </a>
      </div>
    </div>
  );
}
