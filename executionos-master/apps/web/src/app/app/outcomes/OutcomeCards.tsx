"use client";

import Link from "next/link";
import type { OutcomeModule } from "@executionos/core";

export function OutcomeCards({
  modules,
  runCounts,
}: {
  modules: OutcomeModule[];
  runCounts: Record<string, number>;
}) {
  return (
    <div style={{ display: "grid", gap: "1rem", marginTop: "1.5rem" }}>
      {modules.map((m) => (
        <div
          key={m.id}
          style={{
            padding: "1.25rem",
            background: "#1a1a1a",
            borderRadius: 10,
            border: "1px solid #334155",
          }}
        >
          <h2 style={{ fontSize: "1.1rem", marginBottom: "0.5rem" }}>{m.name}</h2>
          <p style={{ color: "#94a3b8", fontSize: "0.9rem", marginBottom: "0.75rem" }}>
            {m.description}
          </p>
          <p style={{ fontSize: "0.85rem", color: "#64748b", marginBottom: "0.5rem" }}>
            Proofs: {m.verificationHints.join(" · ")} ·{" "}
            {m.defaultPolicy.approvals ? "Approvals on" : "No approvals"}
          </p>
          <div style={{ marginTop: "0.75rem" }}>
            <Link
              href={`/app?intent=${encodeURIComponent(m.exampleIntents[0] ?? m.name)}&outcomeId=${m.id}`}
              style={{
                display: "inline-block",
                padding: "0.5rem 1rem",
                background: "#3b82f6",
                color: "#fff",
                borderRadius: 8,
                textDecoration: "none",
                fontWeight: 600,
                fontSize: "0.9rem",
              }}
            >
              Run this outcome
            </Link>
            {(runCounts[m.id] ?? 0) > 0 && (
              <span style={{ marginLeft: "0.75rem", color: "#64748b", fontSize: "0.85rem" }}>
                {runCounts[m.id]} run(s)
              </span>
            )}
          </div>
          <details style={{ marginTop: "0.75rem", fontSize: "0.85rem", color: "#94a3b8" }}>
            <summary>Example intents</summary>
            <ul style={{ marginTop: "0.25rem", paddingLeft: "1.25rem" }}>
              {m.exampleIntents.map((i) => (
                <li key={i}>
                  <Link
                    href={`/app?intent=${encodeURIComponent(i)}&outcomeId=${m.id}`}
                    style={{ color: "#93c5fd" }}
                  >
                    {i}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      ))}
    </div>
  );
}
