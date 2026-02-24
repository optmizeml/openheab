"use client";

import React from "react";

interface TrustPanelProps {
  task: {
    id: string;
    intent: string | null;
    resultSummary: string | null;
    runs: Array<{
      id: string;
      result: string | null;
      nodes: Array<{
        id: string;
        nodeId: string;
        type: string;
        status: string;
        inputParams: unknown;
        outputParams: unknown;
        outputSummary: string | null;
      }>;
    }>;
  };
}

export function TrustPanel({ task }: TrustPanelProps) {
  const latestRun = task.runs?.[0];
  if (!latestRun || latestRun.result !== "success") return null;

  const verifyNodes = latestRun.nodes.filter((n) => n.type === "verify" && n.status === "completed");
  const browseNodes = latestRun.nodes.filter((n) => n.type === "browse" && n.status === "completed");
  const actions = browseNodes.map((n) => {
    const tool = (n.inputParams as { tool?: string })?.tool ?? "";
    if (tool.includes("navigate")) return "Navigated to page";
    if (tool.includes("click")) return "Clicked button";
    if (tool.includes("fill")) return "Filled form";
    if (tool.includes("submit")) return "Submitted form";
    if (n.outputSummary) return n.outputSummary;
    return "Performed action";
  });

  const verifications = verifyNodes.map((n) => {
    const output = n.outputParams as { verified?: boolean; message?: string } | null;
    if (output?.verified && output?.message) return output.message;
    if (output?.verified && n.outputSummary) return n.outputSummary;
    if (output?.verified) return "Verified completion";
    return null;
  }).filter(Boolean) as string[];

  if (actions.length === 0 && verifications.length === 0) return null;

  return (
    <div style={{
      padding: "1rem",
      background: "#1e293b",
      border: "1px solid #334155",
      borderRadius: 8,
      marginTop: "1.5rem",
    }}>
      <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "0.75rem" }}>Why this worked</h3>
      
      {actions.length > 0 && (
        <div style={{ marginBottom: "1rem" }}>
          <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginBottom: "0.5rem" }}>Actions taken:</div>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: "0.875rem", color: "#e2e8f0" }}>
            {actions.map((action, i) => (
              <li key={i} style={{ marginBottom: "0.25rem" }}>• {action}</li>
            ))}
          </ul>
        </div>
      )}

      {verifications.length > 0 && (
        <div>
          <div style={{ fontSize: "0.875rem", color: "#94a3b8", marginBottom: "0.5rem" }}>Confirmations passed:</div>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: "0.875rem", color: "#e2e8f0" }}>
            {verifications.map((verification, i) => (
              <li key={i} style={{ marginBottom: "0.25rem" }}>✓ {verification}</li>
            ))}
          </ul>
        </div>
      )}

      {task.resultSummary && (
        <div style={{ marginTop: "1rem", paddingTop: "1rem", borderTop: "1px solid #334155", fontSize: "0.875rem", color: "#94a3b8" }}>
          {task.resultSummary}
        </div>
      )}
    </div>
  );
}
