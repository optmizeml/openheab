"use client";

import { useState } from "react";

export function ApprovalButtons({ approvalId }: { approvalId: string }) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function handleApprove() {
    setLoading(true);
    try {
      const res = await fetch(`/api/approvals/${approvalId}/approve`, { method: "POST" });
      if (res.ok) setDone("approved");
      else setDone("error");
    } finally {
      setLoading(false);
    }
  }

  async function handleDeny() {
    setLoading(true);
    try {
      const res = await fetch(`/api/approvals/${approvalId}/deny`, { method: "POST" });
      if (res.ok) setDone("denied");
      else setDone("error");
    } finally {
      setLoading(false);
    }
  }

  if (done) return <p>{done === "error" ? "Something went wrong." : `Request ${done}.`}</p>;
  return (
    <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
      <button onClick={handleApprove} disabled={loading} style={{ padding: "0.5rem 1rem", background: "#22c55e", border: "none", borderRadius: 6, cursor: "pointer" }}>
        Approve
      </button>
      <button onClick={handleDeny} disabled={loading} style={{ padding: "0.5rem 1rem", background: "#ef4444", border: "none", borderRadius: 6, cursor: "pointer" }}>
        Deny
      </button>
    </div>
  );
}
