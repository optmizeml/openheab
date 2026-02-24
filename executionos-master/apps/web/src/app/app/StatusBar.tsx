"use client";

import Link from "next/link";
import { useState, useEffect } from "react";

type Status = {
  device: "active" | "stopped" | null;
  needsYouCount: number;
  verifiedTodayCount: number;
};

export function StatusBar() {
  const [status, setStatus] = useState<Status>({ device: null, needsYouCount: 0, verifiedTodayCount: 0 });

  useEffect(() => {
    type Summary = { needsYouCount?: number; verifiedTodayCount?: number };
    Promise.all([
      fetch("/api/connections").then((r) => r.json()),
      fetch("/api/autopilot/summary").then((r) => (r.ok ? r.json() : {}) as Promise<Summary>).catch((): Summary => ({})),
    ]).then(([conn, summary]) => {
      const device = conn?.device?.status === "active" ? "active" : conn?.device ? "stopped" : null;
      const sessions = conn?.sessions ?? [];
      const needsYouCount = sessions.filter((s: { health: string }) => s.health !== "ok").length;
      setStatus({
        device: device ?? null,
        needsYouCount: (summary?.needsYouCount ?? 0) + needsYouCount,
        verifiedTodayCount: summary?.verifiedTodayCount ?? 0,
      });
    });
  }, []);

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "1rem",
        padding: "0.5rem 1rem",
        background: "#1e293b",
        borderBottom: "1px solid #334155",
        fontSize: "0.85rem",
        color: "#94a3b8",
      }}
    >
      <span>
        Device:{" "}
        <span style={{ color: status.device === "active" ? "#22c55e" : status.device === "stopped" ? "#eab308" : "#64748b" }}>
          {status.device ?? "—"}
        </span>
      </span>
      <span>
        Needs you:{" "}
        {status.needsYouCount > 0 ? (
          <Link href="/app/autopilot#needs-you" style={{ color: "#f59e0b", fontWeight: 600 }}>
            {status.needsYouCount}
          </Link>
        ) : (
          "0"
        )}
      </span>
      <span>Verified today: {status.verifiedTodayCount}</span>
    </div>
  );
}
