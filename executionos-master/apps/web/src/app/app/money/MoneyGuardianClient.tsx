"use client";

import Link from "next/link";

interface Responsibility {
  id: string;
  name: string;
  intent: string;
  status: string;
  runs: Array<{
    id: string;
    result: string | null;
    verified: boolean;
    summary: string | null;
    startedAt: Date;
    endedAt: Date | null;
  }>;
}

export function MoneyGuardianClient({
  activeSubscriptions,
  invoiceTasks,
  refundTasks,
  chargeTracking,
  upcomingBills,
  recentValue,
}: {
  activeSubscriptions: Responsibility[];
  invoiceTasks: Responsibility[];
  refundTasks: Responsibility[];
  chargeTracking: Responsibility[];
  upcomingBills: Responsibility[];
  recentValue: number;
}) {
  return (
    <div>
      <h1 style={{ fontSize: "2rem", marginBottom: "0.5rem", fontWeight: 600 }}>Money Guardian</h1>
      <p style={{ color: "#94a3b8", marginBottom: "2rem", fontSize: "1rem" }}>
        ExecutionOS is watching your accounts and preventing wasted spend.
      </p>

      <div style={{
        padding: "1rem",
        background: "#14532d",
        border: "1px solid #22c55e",
        borderRadius: 8,
        marginBottom: "2rem",
      }}>
        <p style={{ color: "#86efac", margin: 0, fontWeight: 500 }}>
          This month: Prevented ${recentValue.toFixed(2)} in wasted spend
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.5rem" }}>
        <section>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Active Subscriptions</h2>
          {activeSubscriptions.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No subscription guards active</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {activeSubscriptions.map((r) => (
                <li key={r.id} style={{ marginBottom: "0.75rem", padding: "0.75rem", background: "#1e293b", borderRadius: 6 }}>
                  <Link href={`/app/responsibilities/${r.id}`} style={{ color: "#e2e8f0", textDecoration: "none" }}>
                    <strong>{r.name}</strong>
                  </Link>
                  <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                    Status: {r.status === "active" ? "Watching" : r.status === "needs_you" ? "Needs you" : r.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Possible Wasted Payments</h2>
          {chargeTracking.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No charge watches active</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {chargeTracking.map((r) => (
                <li key={r.id} style={{ marginBottom: "0.75rem", padding: "0.75rem", background: "#1e293b", borderRadius: 6 }}>
                  <Link href={`/app/responsibilities/${r.id}`} style={{ color: "#e2e8f0", textDecoration: "none" }}>
                    <strong>{r.name}</strong>
                  </Link>
                  <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                    Status: {r.status === "active" ? "Watching" : r.status === "needs_you" ? "Needs you" : r.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Recent Charges</h2>
          {chargeTracking.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No recent activity</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {chargeTracking.slice(0, 5).flatMap((r) =>
                r.runs.slice(0, 2).map((run) => (
                  <li key={run.id} style={{ marginBottom: "0.5rem", padding: "0.5rem", background: "#1e293b", borderRadius: 4, fontSize: "0.875rem" }}>
                    {run.summary || r.name}
                    {run.verified && <span style={{ marginLeft: "0.5rem", color: "#22c55e" }}>✓ Confirmed</span>}
                  </li>
                ))
              )}
            </ul>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Refund Opportunities</h2>
          {refundTasks.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No refund recovery guards active</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {refundTasks.map((r) => (
                <li key={r.id} style={{ marginBottom: "0.75rem", padding: "0.75rem", background: "#1e293b", borderRadius: 6 }}>
                  <Link href={`/app/responsibilities/${r.id}`} style={{ color: "#e2e8f0", textDecoration: "none" }}>
                    <strong>{r.name}</strong>
                  </Link>
                  <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                    Status: {r.status === "active" ? "Watching" : r.status === "needs_you" ? "Needs you" : r.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: "1.25rem", marginBottom: "0.75rem" }}>Bills Upcoming</h2>
          {upcomingBills.length === 0 ? (
            <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No bill watches active</p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0 }}>
              {upcomingBills.map((r) => (
                <li key={r.id} style={{ marginBottom: "0.75rem", padding: "0.75rem", background: "#1e293b", borderRadius: 6 }}>
                  <Link href={`/app/responsibilities/${r.id}`} style={{ color: "#e2e8f0", textDecoration: "none" }}>
                    <strong>{r.name}</strong>
                  </Link>
                  <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                    Status: {r.status === "active" ? "Watching" : r.status === "needs_you" ? "Needs you" : r.status}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div style={{ marginTop: "2rem", padding: "1rem", background: "#1e293b", borderRadius: 8 }}>
        <h3 style={{ fontSize: "1rem", marginBottom: "0.5rem" }}>Invoice Downloads</h3>
        {invoiceTasks.length === 0 ? (
          <p style={{ color: "#64748b", fontSize: "0.9rem" }}>No invoice guards active</p>
        ) : (
          <ul style={{ listStyle: "none", padding: 0 }}>
            {invoiceTasks.map((r) => (
              <li key={r.id} style={{ marginBottom: "0.5rem", padding: "0.5rem", background: "#0f172a", borderRadius: 4 }}>
                <Link href={`/app/responsibilities/${r.id}`} style={{ color: "#e2e8f0", textDecoration: "none", fontSize: "0.9rem" }}>
                  {r.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
