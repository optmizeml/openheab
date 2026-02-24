"use client";

import React from "react";
import Link from "next/link";

export function AutopilotClientView(props) {
  const { owned, needsYou, inProgress, monitors, proofPacks, unstableDomains = [], responsibilityHealth = {}, executionTrends = { successToday: 0, blockedToday: 0, recoveredToday: 0 }, economicInsights = { timeSavedToday: 0, valueGeneratedToday: 0, executionTimeUsedMinutes: 0 } } = props;
  const containerStyle = { marginTop: "1.5rem", display: "flex", flexDirection: "column", gap: "1.5rem" };

  return (
    <div style={containerStyle}>
      {unstableDomains.length > 0 && (
        <section id="reliability-warnings">
          <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Reliability Warnings</h2>
          <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.75rem" }}>Sites that frequently change or block automation</p>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {unstableDomains.map((domain) => (
              <li key={domain} style={{ padding: "0.5rem 0", borderBottom: "1px solid #334155", color: "#fca5a5" }}>
                {domain}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="execution-trends">
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Execution Trends (today)</h2>
        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", fontSize: "0.9rem", color: "#94a3b8" }}>
          <span>Success: <strong style={{ color: "#86efac" }}>{executionTrends.successToday}</strong></span>
          <span>Blocked: <strong style={{ color: "#fcd34d" }}>{executionTrends.blockedToday}</strong></span>
          <span>Recovered: <strong style={{ color: "#93c5fd" }}>{executionTrends.recoveredToday}</strong></span>
        </div>
      </section>

      {economicInsights && (
        <section id="economic-insights">
          <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Economic Insights (today)</h2>
          <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", fontSize: "0.9rem", color: "#94a3b8" }}>
            <span>Time saved: <strong style={{ color: "#86efac" }}>{economicInsights.timeSavedToday}h</strong></span>
            <span>Value generated: <strong style={{ color: "#86efac" }}>${economicInsights.valueGeneratedToday.toFixed(2)}</strong></span>
            <span>Execution time used: <strong style={{ color: "#fcd34d" }}>{economicInsights.executionTimeUsedMinutes}m</strong></span>
          </div>
        </section>
      )}

      <section id="owned">
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Owned outcomes (today)</h2>
        <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.75rem" }}>Completed, verified actions</p>
        {owned.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>None in the last 24h</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {owned.map((r) => (
              <li key={r.id} style={{ padding: "0.5rem 0", borderBottom: "1px solid #334155" }}>
                <Link href={`/app/tasks/${r.taskId}`} style={{ color: "#93c5fd" }}>{r.name}</Link>
                {r.summary != null ? <span style={{ marginLeft: "0.5rem", color: "#64748b", fontSize: "0.85rem" }}>{" — "}{r.summary}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="responsibility-health">
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Responsibility Health</h2>
        <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.75rem" }}>Health status from recent runs</p>
        {Object.keys(responsibilityHealth).length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No responsibilities yet</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {Object.entries(responsibilityHealth).map(([id, health]) => {
              const color = health === "healthy" ? "#86efac" : health === "watching" ? "#fcd34d" : health === "needs_attention" ? "#f59e0b" : "#fca5a5";
              return (
                <li key={id} style={{ padding: "0.35rem 0", borderBottom: "1px solid #334155", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <Link href={`/app/responsibilities/${id}`} style={{ color: "#93c5fd", fontSize: "0.9rem" }}>Responsibility {id.slice(0, 8)}</Link>
                  <span style={{ fontSize: "0.8rem", color }}>{health.replace(/_/g, " ")}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="needs-you">
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Needs you</h2>
        <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.75rem" }}>Blocked (2FA / CAPTCHA / login) — Connect then Retry</p>
        {needsYou.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>All clear</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {needsYou.map((r) => {
              const health = responsibilityHealth[r.id] ?? "healthy";
              const healthColor = health === "healthy" ? "#86efac" : health === "watching" ? "#fcd34d" : health === "needs_attention" ? "#f59e0b" : "#fca5a5";
              return (
                <li
                  key={r.id}
                  style={{
                    padding: "0.75rem",
                    background: "#422006",
                    border: "1px solid #b45309",
                    borderRadius: 8,
                    marginBottom: "0.5rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
                    <strong>{r.name}</strong>
                    <span style={{ fontSize: "0.75rem", color: healthColor, padding: "0.15rem 0.5rem", borderRadius: 4, background: "#1a1a1a" }}>{health.replace(/_/g, " ")}</span>
                  </div>
                  <p style={{ margin: "0.25rem 0 0", fontSize: "0.9rem", color: "#fef3c7" }}>{r.intent.slice(0, 80)}{r.intent.length > 80 ? "…" : ""}</p>
                <div style={{ marginTop: "0.5rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {r.primaryDomain != null ? (
                    <Link
                      href={`/app/browser/connect?domain=${encodeURIComponent(r.primaryDomain)}`}
                      style={{ padding: "0.35rem 0.75rem", background: "#f59e0b", color: "#000", borderRadius: 6, textDecoration: "none", fontSize: "0.85rem" }}
                    >
                      Connect {r.primaryDomain}
                    </Link>
                  ) : null}
                  {r.lastRun?.taskId != null ? (
                    <Link
                      href={`/app/tasks/${r.lastRun.taskId}`}
                      style={{ padding: "0.35rem 0.75rem", background: "#334155", color: "#e2e8f0", borderRadius: 6, textDecoration: "none", fontSize: "0.85rem" }}
                    >
                      View task / Retry
                    </Link>
                  ) : null}
                  <Link href={`/app/responsibilities/${r.id}`} style={{ fontSize: "0.85rem", color: "#fcd34d" }}>Manage →</Link>
                </div>
              </li>
            );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>In progress</h2>
        {inProgress.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No runs in progress</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {inProgress.map((t) => (
              <li key={t.id} style={{ padding: "0.5rem 0", borderBottom: "1px solid #334155" }}>
                <Link href={`/app/tasks/${t.id}`} style={{ color: "#93c5fd" }}>{t.intent != null ? t.intent.slice(0, 60) : ""}{(t.intent?.length ?? 0) > 60 ? "…" : ""}</Link>
                <span style={{ marginLeft: "0.5rem", fontSize: "0.8rem", color: "#64748b" }}>{t.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Monitors</h2>
        {monitors.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No active monitors</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {monitors.map((m) => (
              <li key={m.id} style={{ padding: "0.5rem 0", borderBottom: "1px solid #334155", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span><strong>{m.name}</strong> <span style={{ fontSize: "0.8rem", color: "#64748b" }}>{m.status ?? "running"}</span></span>
                <Link href="/app/monitors" style={{ fontSize: "0.85rem", color: "#94a3b8" }}>View</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>Proof and Audit</h2>
        <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.5rem" }}>Last 10 completed tasks (proof pack available)</p>
        {proofPacks.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>None yet</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {proofPacks.slice(0, 10).map((t) => (
              <li key={t.id} style={{ padding: "0.35rem 0" }}>
                <Link href={`/app/tasks/${t.id}`} style={{ color: "#93c5fd", fontSize: "0.9rem" }}>{t.intent != null ? t.intent.slice(0, 50) : ""}…</Link>
                {" · "}
                <Link href={`/api/tasks/${t.id}/proof-pack`} style={{ fontSize: "0.85rem", color: "#94a3b8" }}>Download proof</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
