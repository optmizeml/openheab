"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

const NAV_LINKS = [
  { href: "/app/autopilot", label: "Autopilot" },
  { href: "/app", label: "Command Center" },
  { href: "/app/money", label: "Money Guardian" },
  { href: "/app/responsibilities", label: "Guards" },
  { href: "/app/connections", label: "Connections" },
  { href: "/app/outcomes", label: "Outcomes" },
  { href: "/app/monitors", label: "Watches" },
  { href: "/app/skills", label: "Skills" },
  { href: "/app/policy", label: "Policy" },
];

export function AppNav() {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetch("/api/notifications/unread-count")
      .then((r) => r.json())
      .then((d) => setUnreadCount(d.count ?? 0))
      .catch(() => {});
    const interval = setInterval(() => {
      fetch("/api/notifications/unread-count")
        .then((r) => r.json())
        .then((d) => setUnreadCount(d.count ?? 0))
        .catch(() => {});
    }, 30000); // Poll every 30s
    return () => clearInterval(interval);
  }, []);

  return (
    <nav
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "0.5rem 1rem",
        padding: "0.75rem 1rem",
        background: "#0f172a",
        borderBottom: "1px solid #1e293b",
        fontSize: "0.9rem",
        alignItems: "center",
      }}
    >
      {NAV_LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          style={{
            color: "#94a3b8",
            textDecoration: "none",
          }}
        >
          {label}
        </Link>
      ))}
      <Link href="/app/tasks" style={{ color: "#94a3b8", textDecoration: "none", marginLeft: "auto" }}>
        Actions
      </Link>
      <Link
        href="/app/notifications"
        style={{
          color: "#94a3b8",
          textDecoration: "none",
          position: "relative",
          padding: "0.25rem 0.5rem",
        }}
      >
        🔔
        {unreadCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: "-4px",
              right: "0",
              background: "#ef4444",
              color: "#fff",
              borderRadius: "50%",
              width: "18px",
              height: "18px",
              fontSize: "0.7rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </Link>
    </nav>
  );
}
