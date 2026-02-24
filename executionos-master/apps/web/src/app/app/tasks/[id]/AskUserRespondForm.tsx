"use client";

import { useState } from "react";

type Field = { key: string; label: string; type: string; required?: boolean };

export function AskUserRespondForm({
  nodeId,
  title,
  reason,
  expected,
}: {
  nodeId: string;
  title?: string;
  reason?: string;
  expected?: { fields?: Field[] };
}) {
  const fields = expected?.fields ?? [];
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`/api/nodes/${nodeId}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values }),
      });
      if (res.ok) {
        setDone(true);
        window.location.reload();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? "Request failed");
      }
    } finally {
      setLoading(false);
    }
  }

  if (fields.length === 0) return null;

  return (
    <section style={{ marginTop: "1rem", padding: "1rem", background: "#1e3a5f", borderRadius: 8 }}>
      <h3 style={{ marginTop: 0 }}>{title ?? "Your input needed"}</h3>
      {reason && <p style={{ color: "#94a3b8", marginBottom: "1rem" }}>{reason}</p>}
      <form onSubmit={handleSubmit}>
        {fields.map((f) => (
          <div key={f.key} style={{ marginBottom: "0.75rem" }}>
            <label htmlFor={f.key} style={{ display: "block", marginBottom: "0.25rem", fontWeight: 500 }}>
              {f.label}
              {f.required && " *"}
            </label>
            <input
              id={f.key}
              type={f.type === "text" ? "text" : "text"}
              value={values[f.key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              required={f.required}
              style={{
                width: "100%",
                maxWidth: 400,
                padding: "0.5rem",
                background: "#0f172a",
                border: "1px solid #334155",
                borderRadius: 6,
                color: "#e2e8f0",
              }}
            />
          </div>
        ))}
        <button
          type="submit"
          disabled={loading || done}
          style={{
            padding: "0.5rem 1rem",
            background: loading || done ? "#334155" : "#3b82f6",
            color: "#fff",
            border: "none",
            borderRadius: 6,
            cursor: loading || done ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "Submitting…" : done ? "Done" : "Submit"}
        </button>
      </form>
    </section>
  );
}
