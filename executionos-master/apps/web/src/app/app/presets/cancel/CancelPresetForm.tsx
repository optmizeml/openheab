"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CancelPresetForm() {
  const router = useRouter();
  const [brand, setBrand] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [createResponsibility, setCreateResponsibility] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const service = brand.trim() || "subscription";
    if (!confirmed) {
      setError("Please confirm you want us to cancel.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const intent = `Cancel my ${service} subscription`;
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Failed to create task");
      const taskId = data.task?.id ?? data.taskId;
      if (createResponsibility && taskId) {
        await fetch("/api/responsibilities", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Manage subscriptions (ongoing)",
            outcomeId: "revenue_recovery",
            intent: "Cancel or manage subscriptions when requested",
            scheduleType: "manual",
          }),
        });
      }
      router.push(taskId ? `/app/tasks/${taskId}` : "/app");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: "1.5rem" }}>
      <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: 600 }}>Which service?</label>
      <input
        type="text"
        value={brand}
        onChange={(e) => setBrand(e.target.value)}
        placeholder="e.g. Netflix, Spotify"
        style={{ width: "100%", padding: "0.5rem", background: "#1a1a1a", border: "1px solid #334155", borderRadius: 6, color: "#e5e5e5" }}
      />
      <div style={{ marginTop: "1rem" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>I want ExecutionOS to cancel this subscription (I will confirm the final step)</span>
        </label>
      </div>
      <div style={{ marginTop: "1rem" }}>
        <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
          <input type="checkbox" checked={createResponsibility} onChange={(e) => setCreateResponsibility(e.target.checked)} />
          <span>Create ongoing responsibility: &quot;Manage subscriptions&quot;</span>
        </label>
      </div>
      <button
        type="submit"
        disabled={loading || !confirmed}
        style={{
          marginTop: "1.25rem",
          padding: "0.5rem 1.25rem",
          background: loading || !confirmed ? "#334155" : "#2563eb",
          color: "#fff",
          border: "none",
          borderRadius: 8,
          cursor: loading || !confirmed ? "not-allowed" : "pointer",
          fontWeight: 600,
        }}
      >
        {loading ? "Creating…" : "Start cancellation"}
      </button>
      {error && <p style={{ color: "#ef4444", marginTop: "0.5rem" }}>{error}</p>}
    </form>
  );
}
