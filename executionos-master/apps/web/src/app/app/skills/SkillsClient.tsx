"use client";

import { useState } from "react";

type Playbook = { id: string; domain: string; goalType: string; version: number; successRate: number | null; lastUsedAt: Date | null };
type Skill = { id: string; name: string; domain: string; goalType: string; version: number; successRate: number | null };
type DomainGroup = { domain: string; playbooks: Playbook[]; skills: Skill[] };

export function SkillsClient({ domains }: { domains: DomainGroup[] }) {
  const [promoting, setPromoting] = useState<string | null>(null);

  async function promotePlaybook(playbookId: string) {
    setPromoting(playbookId);
    try {
      const res = await fetch("/api/skills/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playbookId }),
      });
      if (res.ok) window.location.reload();
    } finally {
      setPromoting(null);
    }
  }

  if (domains.length === 0) {
    return (
      <p style={{ marginTop: "1.5rem", color: "#64748b" }}>
        No playbooks recorded yet. Complete verified tasks to build playbooks; then promote them to Skills.
      </p>
    );
  }

  return (
    <div style={{ marginTop: "1.5rem" }}>
      {domains.map(({ domain, playbooks, skills }) => (
        <section key={domain} style={{ marginBottom: "1.5rem", padding: "1rem", background: "#1a1a1a", borderRadius: 8 }}>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>{domain}</h2>
          {skills.length > 0 && (
            <div style={{ marginBottom: "0.75rem" }}>
              <h3 style={{ fontSize: "0.9rem", color: "#94a3b8", marginBottom: "0.35rem" }}>Skills</h3>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {skills.map((s) => (
                  <li key={s.id} style={{ padding: "0.35rem 0", fontSize: "0.9rem" }}>
                    <strong>{s.name}</strong> — {s.goalType} v{s.version}
                    {s.successRate != null && <span style={{ color: "#64748b", marginLeft: "0.5rem" }}>({Math.round(s.successRate * 100)}% success)</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {playbooks.length > 0 && (
            <div>
              <h3 style={{ fontSize: "0.9rem", color: "#94a3b8", marginBottom: "0.35rem" }}>Playbooks</h3>
              <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                {playbooks.map((p) => (
                  <li key={p.id} style={{ padding: "0.35rem 0", display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <span>{p.goalType} v{p.version}</span>
                    {p.successRate != null && <span style={{ color: "#64748b", fontSize: "0.85rem" }}>{Math.round(p.successRate * 100)}% success</span>}
                    <button
                      type="button"
                      onClick={() => promotePlaybook(p.id)}
                      disabled={promoting !== null}
                      style={{ padding: "0.25rem 0.5rem", fontSize: "0.8rem", background: "#334155", color: "#e2e8f0", border: "none", borderRadius: 4, cursor: "pointer" }}
                    >
                      {promoting === p.id ? "…" : "Promote to Skill"}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
