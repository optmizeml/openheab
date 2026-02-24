"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type OutcomeOption = { id: string; name: string };

export function NewResponsibilityForm({ outcomeOptions }: { outcomeOptions: OutcomeOption[] }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [outcomeId, setOutcomeId] = useState(outcomeOptions[0]?.id ?? "general");
  const [intent, setIntent] = useState("");
  const [primaryDomain, setPrimaryDomain] = useState("");
  const [scheduleType, setScheduleType] = useState<"interval" | "until_resolved" | "manual">("interval");
  const [intervalSec, setIntervalSec] = useState(3600);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/responsibilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || intent.slice(0, 50),
          outcomeId,
          intent: intent.trim(),
          primaryDomain: primaryDomain.trim() || undefined,
          scheduleType,
          intervalSec: scheduleType === "manual" ? null : intervalSec,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to create");
      router.push(`/app/responsibilities/${data.responsibility?.id ?? ""}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: "1.5rem" }}>
      {step === 1 && (
        <div style={{ marginBottom: "1.5rem" }}>
          <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: 600 }}>Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Manage Netflix subscription"
            style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
          />
          <label style={{ display: "block", marginTop: "1rem", marginBottom: "0.5rem", fontWeight: 600 }}>Outcome type</label>
          <select
            value={outcomeId}
            onChange={(e) => setOutcomeId(e.target.value)}
            style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
          >
            {outcomeOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          <button type="button" onClick={() => setStep(2)} style={{ marginTop: "1rem", padding: "0.5rem 1rem", background: "#334155", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
            Next
          </button>
        </div>
      )}

      {step === 2 && (
        <div style={{ marginBottom: "1.5rem" }}>
          <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: 600 }}>Mission (intent)</label>
          <textarea
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
            placeholder="What should ExecutionOS do? e.g. Cancel my Netflix subscription if I haven't used it this month"
            rows={4}
            style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5", resize: "vertical" }}
          />
          <label style={{ display: "block", marginTop: "1rem", marginBottom: "0.5rem", fontWeight: 600 }}>Primary domain (optional)</label>
          <input
            type="text"
            value={primaryDomain}
            onChange={(e) => setPrimaryDomain(e.target.value)}
            placeholder="e.g. netflix.com"
            style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
          />
          <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
            <button type="button" onClick={() => setStep(1)} style={{ padding: "0.5rem 1rem", background: "#334155", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Back
            </button>
            <button type="button" onClick={() => setStep(3)} style={{ padding: "0.5rem 1rem", background: "#334155", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Next
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div style={{ marginBottom: "1.5rem" }}>
          <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: 600 }}>Schedule</label>
          <select
            value={scheduleType}
            onChange={(e) => setScheduleType(e.target.value as "interval" | "until_resolved" | "manual")}
            style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
          >
            <option value="interval">Interval (run every N seconds)</option>
            <option value="until_resolved">Until resolved (keep running until verified success)</option>
            <option value="manual">Manual only</option>
          </select>
          {scheduleType !== "manual" && (
            <>
              <label style={{ display: "block", marginTop: "1rem", marginBottom: "0.5rem" }}>Interval (seconds)</label>
              <input
                type="number"
                min={60}
                max={86400}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
              />
            </>
          )}
          <div style={{ marginTop: "1rem", display: "flex", gap: "0.5rem" }}>
            <button type="button" onClick={() => setStep(2)} style={{ padding: "0.5rem 1rem", background: "#334155", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
              Back
            </button>
            <button type="submit" disabled={loading || !intent.trim()} style={{ padding: "0.5rem 1rem", background: loading || !intent.trim() ? "#475569" : "#2563eb", color: "#fff", border: "none", borderRadius: 6, cursor: loading || !intent.trim() ? "not-allowed" : "pointer", fontWeight: 600 }}>
              {loading ? "Creating…" : "Create and activate"}
            </button>
          </div>
        </div>
      )}

      {error && <p style={{ color: "#ef4444", marginTop: "0.5rem" }}>{error}</p>}
    </form>
  );
}
