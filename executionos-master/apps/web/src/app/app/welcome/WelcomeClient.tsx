"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const STARTER_RESPONSIBILITIES = [
  {
    id: "cancel_subscription",
    title: "Cancel a subscription",
    intent: "Cancel my subscription",
    description: "We'll handle cancellation and verify it's done",
  },
  {
    id: "download_invoices",
    title: "Download invoices monthly",
    intent: "Download latest invoices",
    description: "Automatically download invoices every month",
  },
  {
    id: "track_refunds",
    title: "Track refunds",
    intent: "Track refund status",
    description: "Monitor refund requests until completed",
  },
  {
    id: "book_meetings",
    title: "Book meetings from replies",
    intent: "Book meetings from email replies",
    description: "Automatically schedule meetings from email responses",
  },
];

export function WelcomeClient({ userId }: { userId: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleStart = async () => {
    if (!selected) return;
    setLoading(true);
    const starter = STARTER_RESPONSIBILITIES.find((s) => s.id === selected);
    if (!starter) return;

    try {
      const res = await fetch("/api/responsibilities/create-from-starter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          starterId: selected,
          intent: starter.intent,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/app/responsibilities/${data.responsibilityId}/connect`);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: "1.75rem", marginBottom: "0.5rem", fontWeight: 600 }}>
        Give us something you never want to do again.
      </h1>
      <p style={{ color: "#94a3b8", marginBottom: "2rem", fontSize: "1rem" }}>
        Choose a starter responsibility to get started.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "2rem" }}>
        {STARTER_RESPONSIBILITIES.map((starter) => (
          <button
            key={starter.id}
            onClick={() => setSelected(starter.id)}
            disabled={loading}
            style={{
              padding: "1rem",
              border: selected === starter.id ? "2px solid #3b82f6" : "1px solid #334155",
              borderRadius: 8,
              background: selected === starter.id ? "#1e3a8a" : "transparent",
              color: "#e2e8f0",
              textAlign: "left",
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            <div style={{ fontWeight: 500, marginBottom: "0.25rem" }}>{starter.title}</div>
            <div style={{ fontSize: "0.875rem", color: "#94a3b8" }}>{starter.description}</div>
          </button>
        ))}
      </div>

      <button
        onClick={handleStart}
        disabled={!selected || loading}
        style={{
          width: "100%",
          padding: "0.75rem 1.5rem",
          background: selected ? "#3b82f6" : "#475569",
          color: "#fff",
          border: "none",
          borderRadius: 6,
          fontSize: "1rem",
          fontWeight: 500,
          cursor: selected && !loading ? "pointer" : "not-allowed",
        }}
      >
        {loading ? "Creating..." : "Continue"}
      </button>
    </div>
  );
}
