"use client";

import { useState } from "react";

const LEVELS = [
  { value: "minimal", label: "Minimal", desc: "Screenshots + URL/title only" },
  { value: "standard", label: "Standard", desc: "Screenshots + URL/title + redacted text sample" },
  { value: "full", label: "Full", desc: "Screenshots + URL/title + redacted text + redacted DOM sample" },
] as const;

export function PolicyForm({
  initialEvidenceLevel,
}: {
  initialEvidenceLevel: string;
}) {
  const [level, setLevel] = useState(initialEvidenceLevel);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/policy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ evidenceLevel: level }),
      });
      if (!res.ok) throw new Error("Save failed");
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section style={{ padding: "1rem", background: "#1e293b", borderRadius: 8 }}>
      <h2 style={{ marginTop: 0, fontSize: "1rem" }}>Evidence level</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {LEVELS.map(({ value, label, desc }) => (
          <label
            key={value}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              cursor: "pointer",
            }}
          >
            <input
              type="radio"
              name="evidenceLevel"
              value={value}
              checked={level === value}
              onChange={() => setLevel(value)}
            />
            <span>
              <strong>{label}</strong> — {desc}
            </span>
          </label>
        ))}
      </div>
      <div style={{ marginTop: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          style={{
            padding: "0.5rem 1rem",
            background: "#334155",
            color: "#e2e8f0",
            border: "none",
            borderRadius: 6,
            cursor: saving ? "not-allowed" : "pointer",
          }}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {saved && <span style={{ color: "#86efac" }}>Saved</span>}
      </div>
    </section>
  );
}
