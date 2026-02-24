"use client";

import { useState } from "react";

export function NotificationsClient({
  notifications,
}: {
  notifications: Array<{
    id: string;
    type: string;
    message: string;
    readAt: Date | null;
    createdAt: Date;
  }>;
}) {
  const [readIds, setReadIds] = useState(new Set(notifications.filter((n) => n.readAt).map((n) => n.id)));

  const markAsRead = async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, { method: "POST" });
    setReadIds(new Set([...readIds, id]));
  };

  const unread = notifications.filter((n) => !readIds.has(n.id));
  const read = notifications.filter((n) => readIds.has(n.id));

  return (
    <div style={{ marginTop: "1.5rem" }}>
      {unread.length > 0 && (
        <section>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>Unread</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {unread.map((n) => (
              <li
                key={n.id}
                style={{
                  padding: "1rem",
                  background: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: 8,
                  marginBottom: "0.75rem",
                  cursor: "pointer",
                }}
                onClick={() => markAsRead(n.id)}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>
                      {n.type === "success" ? "✅" : n.type === "blocked" ? "⚠️" : n.type === "recovered" ? "🔄" : "📊"}
                      {" "}
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                    <div style={{ color: "#e2e8f0" }}>{n.message}</div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {read.length > 0 && (
        <section style={{ marginTop: "2rem" }}>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>Read</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {read.map((n) => (
              <li
                key={n.id}
                style={{
                  padding: "1rem",
                  background: "#1a1a1a",
                  border: "1px solid #334155",
                  borderRadius: 8,
                  marginBottom: "0.75rem",
                  opacity: 0.6,
                }}
              >
                <div style={{ fontSize: "0.75rem", color: "#64748b", marginBottom: "0.25rem" }}>
                  {n.type === "success" ? "✅" : n.type === "blocked" ? "⚠️" : n.type === "recovered" ? "🔄" : "📊"}
                  {" "}
                  {new Date(n.createdAt).toLocaleString()}
                </div>
                <div style={{ color: "#94a3b8" }}>{n.message}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {notifications.length === 0 && (
        <p style={{ color: "#64748b", marginTop: "2rem" }}>No notifications yet.</p>
      )}
    </div>
  );
}
