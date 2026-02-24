"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ResponsibilityCreateWizard({ userId }: { userId: string }) {
  const [step, setStep] = useState(1);
  const [intent, setIntent] = useState("");
  const [scheduleType, setScheduleType] = useState<"interval" | "until_resolved" | "manual">("interval");
  const [intervalSec, setIntervalSec] = useState(24 * 60 * 60); // daily
  const [approvalMode, setApprovalMode] = useState<"automatic" | "ask">("automatic");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async () => {
    if (!intent.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/responsibilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: intent,
          intent,
          scheduleType,
          intervalSec: scheduleType === "interval" ? intervalSec : null,
          approvalMode,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        // Mark onboarding complete
        await fetch("/api/onboarding/complete", { method: "POST" }).catch(() => {});
        router.push(`/app/responsibilities/${data.id}/connect`);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: "1.75rem", marginBottom: "2rem", fontWeight: 600 }}>Create Guard</h1>

      {step === 1 && (
        <div>
          <label style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.875rem", color: "#94a3b8" }}>
            What should we own?
          </label>
          <textarea
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
            placeholder="e.g., Cancel my Netflix subscription"
            style={{
              width: "100%",
              minHeight: "100px",
              padding: "0.75rem",
              background: "#1e293b",
              border: "1px solid #334155",
              borderRadius: 6,
              color: "#e2e8f0",
              fontSize: "1rem",
            }}
          />
          <button
            onClick={() => setStep(2)}
            disabled={!intent.trim()}
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1.5rem",
              background: intent.trim() ? "#3b82f6" : "#475569",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: intent.trim() ? "pointer" : "not-allowed",
            }}
          >
            Next
          </button>
        </div>
      )}

      {step === 2 && (
        <div>
          <label style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.875rem", color: "#94a3b8" }}>
            How often?
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
              <input
                type="radio"
                checked={scheduleType === "interval"}
                onChange={() => setScheduleType("interval")}
              />
              <span>Repeat on interval</span>
            </label>
            {scheduleType === "interval" && (
              <select
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value))}
                style={{
                  marginLeft: "1.5rem",
                  padding: "0.5rem",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: 4,
                  color: "#e2e8f0",
                }}
              >
                <option value={60 * 60}>Every hour</option>
                <option value={24 * 60 * 60}>Daily</option>
                <option value={7 * 24 * 60 * 60}>Weekly</option>
                <option value={30 * 24 * 60 * 60}>Monthly</option>
              </select>
            )}
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
              <input
                type="radio"
                checked={scheduleType === "until_resolved"}
                onChange={() => setScheduleType("until_resolved")}
              />
              <span>Until resolved (retry until success)</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
              <input
                type="radio"
                checked={scheduleType === "manual"}
                onChange={() => setScheduleType("manual")}
              />
              <span>Manual (run on demand)</span>
            </label>
          </div>
          <button
            onClick={() => setStep(3)}
            style={{
              padding: "0.75rem 1.5rem",
              background: "#3b82f6",
              color: "#fff",
              border: "none",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Next
          </button>
        </div>
      )}

      {step === 3 && (
        <div>
          <label style={{ display: "block", marginBottom: "0.5rem", fontSize: "0.875rem", color: "#94a3b8" }}>
            Approvals
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", marginBottom: "1rem" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
              <input
                type="radio"
                checked={approvalMode === "automatic"}
                onChange={() => setApprovalMode("automatic")}
              />
              <span>Automatic (low-risk actions proceed)</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer" }}>
              <input
                type="radio"
                checked={approvalMode === "ask"}
                onChange={() => setApprovalMode("ask")}
              />
              <span>Ask for risky actions</span>
            </label>
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              onClick={() => setStep(2)}
              style={{
                padding: "0.75rem 1.5rem",
                background: "#334155",
                color: "#e2e8f0",
                border: "none",
                borderRadius: 6,
                cursor: "pointer",
              }}
            >
              Back
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading}
              style={{
                padding: "0.75rem 1.5rem",
                background: "#3b82f6",
                color: "#fff",
                border: "none",
                borderRadius: 6,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? "Creating..." : "Create & Connect"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
