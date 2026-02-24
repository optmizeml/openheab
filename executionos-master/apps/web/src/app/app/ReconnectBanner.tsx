"use client";

import Link from "next/link";
import { useState, useEffect } from "react";

type Session = { domain: string; health: string };

export function ReconnectBanner() {
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    fetch("/api/connections")
      .then((r) => r.json())
      .then((data) => {
        const list = (data.sessions ?? []).filter((s: Session) => s.health !== "ok");
        setSessions(list);
      })
      .catch(() => {});
  }, []);

  if (sessions.length === 0) return null;

  return (
    <div
      style={{
        marginBottom: "1rem",
        padding: "0.75rem 1rem",
        background: "#422006",
        border: "1px solid #b45309",
        borderRadius: 8,
        color: "#fef3c7",
      }}
    >
      <strong>Reconnect needed:</strong>{" "}
      {sessions.map((s) => (
        <span key={s.domain} style={{ marginRight: "0.5rem" }}>
          <Link
            href={`/app/browser/connect?domain=${encodeURIComponent(s.domain)}`}
            style={{ color: "#fcd34d", textDecoration: "underline" }}
          >
            {s.domain}
          </Link>
          <span style={{ fontSize: "0.85rem", opacity: 0.9 }}> ({s.health})</span>
        </span>
      ))}
      <Link
        href="/app/connections"
        style={{ marginLeft: "0.5rem", color: "#fcd34d", fontSize: "0.9rem" }}
      >
        Manage connections →
      </Link>
    </div>
  );
}
