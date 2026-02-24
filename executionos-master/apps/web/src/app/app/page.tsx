"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

const SUGGESTED_MISSIONS: { label: string; href?: string; intent?: string }[] = [
  { label: "Cancel a subscription", href: "/app/presets/cancel" },
  { label: "Download latest invoice", intent: "Download my latest invoice" },
  { label: "Open a support ticket", intent: "Open a support ticket" },
  { label: "Chase unpaid invoice", intent: "Chase unpaid invoice" },
  { label: "Book meetings from replies", intent: "Book meetings from email replies" },
  { label: "Post content to socials", intent: "Post content to socials" },
];

export default function CommandCenterPage() {
  const [mission, setMission] = useState("");
  const [convertToResponsibility, setConvertToResponsibility] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [recentTasks, setRecentTasks] = useState<{ id: string; intent: string; status: string }[]>([]);
  const [responsibilitiesSummary, setResponsibilitiesSummary] = useState<{ active: number; needsYou: number }>({ active: 0, needsYou: 0 });

  useEffect(() => {
    fetch("/api/tasks")
      .then((r) => r.json())
      .then((d) => setRecentTasks((d.tasks ?? []).slice(0, 5)))
      .catch(() => {});
    fetch("/api/responsibilities")
      .then((r) => r.json())
      .then((d) => {
        const list = d.responsibilities ?? [];
        setResponsibilitiesSummary({
          active: list.filter((r: { status: string }) => r.status === "active").length,
          needsYou: list.filter((r: { status: string }) => r.status === "needs_you").length,
        });
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const intent = mission.trim();
    if (!intent) return;
    setLoading(true);
    setMessage(null);
    try {
      const body: { intent: string; convertToResponsibility?: boolean } = { intent };
      if (convertToResponsibility) body.convertToResponsibility = true;
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed");
      setMessage(`Task created. ${data.task?.id ? "View task →" : ""}`);
      setMission("");
      const tasks = await fetch("/api/tasks").then((r) => r.json()).catch(() => ({}));
      setRecentTasks((tasks.tasks ?? []).slice(0, 5));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto" }}>
      <h1>Command Center</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        ExecutionOS owns outcomes, not tasks. Say what should never require your time again.
      </p>

      <form onSubmit={handleSubmit} style={{ marginTop: "1.5rem" }}>
        <label style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.9rem", color: "#94a3b8" }}>
          Mission
        </label>
        <textarea
          value={mission}
          onChange={(e) => setMission(e.target.value)}
          placeholder="What should never require your time again?"
          rows={3}
          style={{
            width: "100%",
            padding: "0.75rem",
            background: "#1a1a1a",
            border: "1px solid #334155",
            borderRadius: 8,
            color: "#e5e5e5",
            resize: "vertical",
          }}
          disabled={loading}
        />
        <div style={{ marginTop: "0.75rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <input
            type="checkbox"
            id="convert"
            checked={convertToResponsibility}
            onChange={(e) => setConvertToResponsibility(e.target.checked)}
          />
          <label htmlFor="convert" style={{ fontSize: "0.9rem", color: "#94a3b8" }}>
            Convert to Responsibility (ongoing ownership)
          </label>
        </div>
        <button
          type="submit"
          disabled={loading || !mission.trim()}
          style={{
            marginTop: "1rem",
            padding: "0.5rem 1.25rem",
            background: loading || !mission.trim() ? "#334155" : "#2563eb",
            border: "none",
            borderRadius: 8,
            color: "#fff",
            cursor: loading || !mission.trim() ? "not-allowed" : "pointer",
            fontWeight: 600,
          }}
        >
          {loading ? "Creating…" : "Start"}
        </button>
      </form>

      <section style={{ marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Suggested missions</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
          {SUGGESTED_MISSIONS.map((item) =>
            item.href ? (
              <a
                key={item.label}
                href={item.href}
                style={{
                  padding: "0.4rem 0.75rem",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: 6,
                  color: "#e2e8f0",
                  textDecoration: "none",
                  fontSize: "0.85rem",
                }}
              >
                {item.label}
              </a>
            ) : (
              <button
                key={item.label}
                type="button"
                onClick={() => setMission(item.intent ?? item.label)}
                style={{
                  padding: "0.4rem 0.75rem",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: 6,
                  color: "#e2e8f0",
                  cursor: "pointer",
                  fontSize: "0.85rem",
                }}
              >
                {item.label}
              </button>
            )
          )}
        </div>
      </section>

      <section style={{ marginTop: "2rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }}>
        <div>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Recent actions</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {recentTasks.length === 0 && <li style={{ color: "#64748b", fontSize: "0.9rem" }}>None yet</li>}
            {recentTasks.map((t) => (
              <li key={t.id} style={{ marginBottom: "0.5rem" }}>
                <Link href={`/app/tasks/${t.id}`} style={{ color: "#93c5fd", fontSize: "0.9rem" }}>
                  {t.intent?.slice(0, 50)}{t.intent?.length > 50 ? "…" : ""}
                </Link>
                <span style={{ marginLeft: "0.5rem", fontSize: "0.8rem", color: "#64748b" }}>{t.status}</span>
              </li>
            ))}
          </ul>
          <Link href="/app/tasks" style={{ fontSize: "0.85rem", color: "#94a3b8", marginTop: "0.5rem", display: "inline-block" }}>
            View all actions →
          </Link>
        </div>
        <div>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Guards</h2>
          <p style={{ fontSize: "0.9rem", color: "#94a3b8" }}>
            <strong style={{ color: "#e2e8f0" }}>{responsibilitiesSummary.active}</strong> watching
            {responsibilitiesSummary.needsYou > 0 && (
              <> · <strong style={{ color: "#f59e0b" }}>{responsibilitiesSummary.needsYou}</strong> need you</>
            )}
          </p>
          <Link href="/app/responsibilities" style={{ fontSize: "0.85rem", color: "#94a3b8", marginTop: "0.5rem", display: "inline-block" }}>
            Manage →
          </Link>
        </div>
      </section>

      {message && (
        <p style={{ marginTop: "1rem", color: "#94a3b8", fontSize: "0.9rem" }}>
          {message}
          {message.includes("View task") && (
            <Link href="/app/tasks" style={{ marginLeft: "0.5rem", color: "#93c5fd" }}>View task</Link>
          )}
        </p>
      )}
    </main>
  );
}
