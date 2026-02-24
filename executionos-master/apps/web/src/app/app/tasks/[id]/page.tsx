import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { ApprovalButtons } from "./ApprovalButtons";
import { RetryBlockedButton } from "./RetryBlockedButton";
import { OperatorPanel } from "./OperatorPanel";
import { AskUserRespondForm } from "./AskUserRespondForm";
import { TrustPanel } from "./TrustPanel";

export default async function TaskDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const task = await prisma.task.findFirst({
    where: { id: params.id, createdById: user.id },
    include: {
      steps: { orderBy: { orderIndex: "asc" }, include: { evidence: true } },
      runs: {
        include: {
          nodes: {
            orderBy: { orderIndex: "asc" },
            include: { toolCalls: true, evidence: true },
          },
          taskGraph: true,
          nodeInterventions: { orderBy: { createdAt: "asc" } },
        },
      },
      taskGraphs: { orderBy: { version: "desc" }, take: 1 },
      approvalRequests: true,
    },
  });
  if (!task) redirect("/app/tasks");

  const pendingApproval = task.approvalRequests.find((a) => a.status === "pending");
  const latestGraph = task.taskGraphs[0] ?? null;
  const graphRun = task.runs.find((r) => r.taskGraphId) ?? null;
  const nodes = graphRun?.nodes ?? [];
  const hasNoSessionError = nodes.some((n) => n.errorCode === "NO_SESSION");
  const hasCaptchaOrLoginOrNeedsUser = nodes.some(
    (n) =>
      n.errorCode === "CAPTCHA" ||
      n.errorCode === "LOGIN_REQUIRED" ||
      n.errorCode === "NEEDS_USER"
  );
  const hasUnknownLayout = nodes.some((n) => n.errorCode === "UNKNOWN_LAYOUT");
  const hasTimeout = nodes.some((n) => n.errorCode === "TIMEOUT");
  const graphRunId = graphRun?.id;
  const askUserNode = nodes.find((n) => n.type === "ask_user");
  const askUserInput = askUserNode?.inputParams as { title?: string; instructionsMarkdown?: string; domain?: string; requiredUserAction?: string } | null;
  const runResult = graphRun ? (graphRun as { result?: string | null }).result : null;
  const runErrorMessage = graphRun ? (graphRun as { errorMessage?: string | null }).errorMessage : null;
  const verifiedNodes = nodes.filter(
    (n) => n.type === "verify" && n.status === "completed" && (n.outputParams as { verified?: boolean } | null)?.verified === true
  );
  const verified = verifiedNodes.length > 0;
  const verificationLabel = task.resultSummary?.includes("Insufficient verification")
    ? task.resultSummary
    : verified
      ? `Confirmed ✅ (${verifiedNodes.length})`
      : null;
  const isBlocked = task.status === "Blocked" || runResult === "blocked";

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "1rem" }}>
      <p>
        <Link href="/app/tasks" style={{ color: "#94a3b8" }}>← Actions</Link>
      </p>
      <h1>Action: {task.intent.slice(0, 60)}{task.intent.length > 60 ? "…" : ""}</h1>

      {(verified || isBlocked) && (
        <div
          style={{
            marginTop: "0.75rem",
            padding: "0.75rem 1rem",
            borderRadius: 8,
            background: isBlocked ? "#422006" : "#14532d",
            border: `1px solid ${isBlocked ? "#b45309" : "#22c55e"}`,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          {verified && (
            <span style={{ fontWeight: 600, color: "#86efac" }}>{verificationLabel?.replace("Verified", "Confirmed") ?? "Confirmed ✅"}</span>
          )}
          {!verified && task.resultSummary?.includes("Insufficient verification") && (
            <span style={{ fontWeight: 600, color: "#fca5a5" }}>Not confirmed ❌ — {task.resultSummary}</span>
          )}
          {isBlocked && (
            <>
              <span style={{ fontWeight: 600, color: "#fcd34d" }}>
                Needs you: {runErrorMessage || task.resultSummary || "Action required"}
              </span>
              {askUserInput?.domain && (
                <span style={{ fontSize: "0.875rem", color: "#fcd34d" }}>Domain: {askUserInput.domain}</span>
              )}
              <Link
                href={"/app/browser/connect" + (askUserInput?.domain ? `?domain=${encodeURIComponent(askUserInput.domain)}` : "")}
                style={{
                  padding: "0.35rem 0.75rem",
                  background: "#f59e0b",
                  color: "#000",
                  borderRadius: 6,
                  textDecoration: "none",
                  fontWeight: 500,
                }}
              >
                Connect
              </Link>
              {graphRunId && (
                <RetryBlockedButton taskId={task.id} runId={graphRunId} label="Retry" />
              )}
            </>
          )}
        </div>
      )}

      <p style={{ marginTop: "1rem" }}><strong>Status:</strong> {task.status === "Blocked" ? "Needs you" : task.status === "Completed" ? "Completed" : task.status}</p>
      {task.resultSummary && !isBlocked && !task.resultSummary.includes("Insufficient verification") && (
        <p><strong>Result:</strong> {task.resultSummary}</p>
      )}

      {latestRun && latestRun.result === "success" && <TrustPanel task={{ ...task, runs: [{ ...latestRun, nodes: nodes }] }} />}
      {task.resultSummary?.includes("Insufficient verification") && (
        <p style={{ marginTop: "0.5rem", color: "#fca5a5" }}>Proof pack not generated — {task.resultSummary}</p>
      )}
      {graphRun && (task.status === "Completed" || task.status === "Failed" || task.status === "Blocked" || task.status === "Cancelled") && (
        <p style={{ marginTop: "0.5rem" }}>
          <a
            href={`/api/tasks/${task.id}/proof-pack`}
            download
            style={{ display: "inline-block", padding: "0.5rem 1rem", background: "#334155", color: "#e2e8f0", borderRadius: 6, textDecoration: "none" }}
          >
            Download Proof Pack
          </a>
        </p>
      )}

      {askUserNode && (askUserNode.status === "pending" || askUserNode.status === "blocked") && (askUserNode.inputParams as { expected?: { fields?: { key: string; label: string; type: string; required?: boolean }[] } })?.expected?.fields?.length ? (
        <AskUserRespondForm
          nodeId={askUserNode.id}
          title={(askUserNode.inputParams as { title?: string })?.title}
          reason={(askUserNode.inputParams as { reason?: string })?.reason}
          expected={(askUserNode.inputParams as { expected?: { fields?: { key: string; label: string; type: string; required?: boolean }[] } })?.expected}
        />
      ) : null}

      {graphRun && (
        <OperatorPanel
          taskId={task.id}
          run={graphRun as { id: string; result?: string | null; paused?: boolean; cancelled?: boolean; nodeInterventions?: { id: string; nodeId: string; action: string; reason: string | null; createdAt: Date }[] }}
          nodes={nodes.map((n) => ({ id: n.id, nodeId: n.nodeId, type: n.type, status: n.status }))}
        />
      )}

      {latestGraph && (() => {
        const g = latestGraph.graphJson as { nodes?: { id: string; type: string; title?: string; dependsOn?: string[]; tool?: string; toolInput?: Record<string, unknown>; onFailure?: string[] }[] };
        const planNodes = g.nodes ?? [];
        const approvalCount = planNodes.filter((n) => n.type === "human_approval" || n.type === "confirm_commit").length;
        const verifyNodes = planNodes.filter((n) => n.type === "verify");
        const fallbackNodes = planNodes.filter((n) => n.onFailure?.length);
        const hasCommerce = planNodes.some((n) => n.type === "confirm_commit");
        const hasFinance = planNodes.some((n) => n.type === "human_approval");
        const reasons: string[] = [];
        if (hasFinance) reasons.push("Money movement");
        if (hasCommerce) reasons.push("Cancellation");
        let riskLevel: "low" | "medium" | "high" = "low";
        if (approvalCount > 0 && (hasCommerce || hasFinance)) riskLevel = "high";
        else if (approvalCount > 0) riskLevel = "medium";
        return (
          <section style={{ marginTop: "1rem", padding: "1rem", background: "#1e293b", borderRadius: 8 }}>
            <h2 style={{ marginTop: 0 }}>Plan (graph)</h2>
            <div style={{ marginBottom: "1rem" }}>
              <span style={{ marginRight: "0.5rem", fontWeight: 600 }}>Risk:</span>
              <span
                style={{
                  padding: "0.2rem 0.5rem",
                  borderRadius: 4,
                  background: riskLevel === "high" ? "#7f1d1d" : riskLevel === "medium" ? "#78350f" : "#14532d",
                  color: "#fef3c7",
                  fontSize: "0.875rem",
                }}
              >
                {riskLevel}
              </span>
              {reasons.length > 0 && (
                <span style={{ marginLeft: "0.5rem", color: "#94a3b8", fontSize: "0.875rem" }}>
                  ({reasons.join(", ")})
                </span>
              )}
              {approvalCount > 0 && (
                <span style={{ marginLeft: "0.5rem", color: "#94a3b8", fontSize: "0.875rem" }}>
                  · {approvalCount} approval step(s)
                </span>
              )}
            </div>
            {verifyNodes.length > 0 && (
              <div style={{ marginBottom: "1rem", fontSize: "0.875rem" }}>
                <strong>Confirmation:</strong>
                <ul style={{ margin: "0.25rem 0 0 1rem", padding: 0 }}>
                  {verifyNodes.map((v) => (
                    <li key={v.id}>
                      {v.id} — {(v.tool as string) ?? "verify"} {v.toolInput && JSON.stringify(v.toolInput).slice(0, 60)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {fallbackNodes.length > 0 && (
              <details style={{ marginBottom: "1rem", fontSize: "0.875rem" }}>
                <summary style={{ cursor: "pointer" }}>Fallback branches ({fallbackNodes.length})</summary>
                <ul style={{ margin: "0.25rem 0 0 1rem", padding: 0 }}>
                  {fallbackNodes.map((n) => (
                    <li key={n.id}>
                      {n.id} → on failure: {(n.onFailure ?? []).join(" → ")}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {Array.isArray(planNodes) && planNodes.map((n: { id: string; type: string; title?: string; dependsOn?: string[] }) => (
                <li key={n.id} style={{ padding: "0.25rem 0", borderBottom: "1px solid #334155" }}>
                  <strong>{n.id}</strong> — {n.type}
                  {n.title && `: ${n.title}`}
                  {n.dependsOn && n.dependsOn.length > 0 && (
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}> (depends on: {n.dependsOn.join(", ")})</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })()}

      {pendingApproval && (
        <section style={{ marginTop: "1rem", padding: "1rem", background: "#1e3a5f", borderRadius: 8 }}>
          <h3>{(pendingApproval as { kind?: string }).kind === "confirm_commit" ? "Confirm action" : "Approval required"}</h3>
          <p>{pendingApproval.reason}</p>
          {(pendingApproval as { kind?: string }).kind === "confirm_commit" && (pendingApproval as { optionsJson?: { actionText?: string } }).optionsJson?.actionText && (
            <p style={{ fontWeight: 600, marginBottom: "0.5rem" }}>
              Action: {(pendingApproval as { optionsJson?: { actionText?: string } }).optionsJson?.actionText}
            </p>
          )}
          {(() => {
            const approvalNodeId = pendingApproval.nodeId;
            const approvalNode = approvalNodeId ? nodes.find((n) => n.id === approvalNodeId) : null;
            const depIds = approvalNode?.dependsOn as string[] | null;
            const prevNodeId = depIds?.[0];
            const prevNode = prevNodeId ? nodes.find((n) => n.nodeId === prevNodeId) : null;
            const preCommitEvidence = prevNode?.evidence?.find((e) => e.type === "page_snapshot");
            return preCommitEvidence ? (
              <div style={{ marginBottom: "0.75rem" }}>
                <img
                  src={`/api/evidence/${preCommitEvidence.id}/image`}
                  alt="Pre-commit snapshot"
                  style={{ maxWidth: "100%", height: "auto", maxHeight: 280, borderRadius: 6, border: "1px solid #334155" }}
                />
              </div>
            ) : null;
          })()}
          <ApprovalButtons approvalId={pendingApproval.id} />
        </section>
      )}

      {(hasNoSessionError || hasCaptchaOrLoginOrNeedsUser || hasUnknownLayout || hasTimeout || task.status === "Blocked") && (
        <section style={{ marginTop: "1rem", padding: "1rem", background: "#422006", borderRadius: 8 }}>
          <h3>{askUserInput?.title ?? "Action needed"}</h3>
          {askUserInput?.instructionsMarkdown ? (
            <div style={{ whiteSpace: "pre-wrap", marginBottom: "0.75rem" }}>
              {askUserInput.instructionsMarkdown}
            </div>
          ) : (
            <p>
              {hasNoSessionError && "Connect a browser session for this site."}
              {hasCaptchaOrLoginOrNeedsUser && "Open the connect session, solve captcha, log in, or complete 2FA."}
              {hasUnknownLayout && "The page layout was not recognized. Complete the step in the connect session."}
              {hasTimeout && "Timed out waiting for verification. Check the result and click I've done it if complete."}
              {task.status === "Blocked" && !hasNoSessionError && !hasCaptchaOrLoginOrNeedsUser && !hasUnknownLayout && !hasTimeout && "Complete the required action, then click I've done it."}
            </p>
          )}
          {askUserInput?.domain && (
            <p style={{ fontSize: "0.875rem", color: "#94a3b8" }}>Domain: {askUserInput.domain}</p>
          )}
          <Link
            href={"/app/browser/connect" + (askUserInput?.domain ? `?domain=${encodeURIComponent(askUserInput.domain)}` : "")}
            style={{ display: "inline-block", marginTop: "0.5rem", marginRight: "0.5rem", padding: "0.5rem 1rem", background: "#f59e0b", color: "#000", borderRadius: 6, textDecoration: "none" }}
          >
            {hasNoSessionError ? "Connect session for this site" : "Open connect session"}
          </Link>
          {graphRunId && (
            <span style={{ display: "inline-block", marginTop: "0.5rem" }}>
              <RetryBlockedButton taskId={task.id} runId={graphRunId} label="I've done it" />
            </span>
          )}
        </section>
      )}

      <h2 style={{ marginTop: "1.5rem" }}>Timeline</h2>

      {nodes.length > 0 ? (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {nodes.map((node) => (
            <li
              key={node.id}
              style={{
                padding: "0.75rem",
                marginBottom: "0.5rem",
                background: "#1a1a1a",
                borderRadius: 8,
                borderLeft: `4px solid ${node.status === "completed" ? "#22c55e" : node.status === "failed" ? "#ef4444" : node.status === "running" ? "#3b82f6" : "#64748b"}`,
              }}
            >
              <strong>{node.nodeId}</strong> — {node.type} · {node.status}
              {node.startedAt && <span> · Started {new Date(node.startedAt).toISOString()}</span>}
              {node.endedAt && <span> · Ended {new Date(node.endedAt).toISOString()}</span>}
              {node.errorCode && <span style={{ color: "#f87171" }}> · {node.errorCode}</span>}
              {node.outputSummary && <p style={{ margin: "0.5rem 0 0", fontSize: "0.875rem" }}>{node.outputSummary}</p>}
              {node.toolCalls && node.toolCalls.length > 0 && (
                <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem", fontSize: "0.875rem" }}>
                  {node.toolCalls.map((tc) => (
                    <li key={tc.id}>
                      <strong>{tc.toolName}</strong> — {tc.status}
                      {tc.endedAt && ` (${new Date(tc.endedAt).toISOString()})`}
                    </li>
                  ))}
                </ul>
              )}
              {node.evidence && node.evidence.length > 0 && (
                <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem", fontSize: "0.875rem" }}>
                  {node.evidence.map((e) => (
                    <li key={e.id}>
                      {e.type === "page_snapshot" ? (
                        <div style={{ marginTop: "0.5rem" }}>
                          {e.uri.startsWith("file://") && (
                            <img
                              src={`/api/evidence/${e.id}/image`}
                              alt="Page snapshot"
                              style={{ maxWidth: "100%", height: "auto", maxHeight: 200, borderRadius: 6, border: "1px solid #334155" }}
                            />
                          )}
                          {e.metadata && typeof e.metadata === "object" && (
                            <>
                              <div style={{ marginTop: "0.25rem", color: "#94a3b8" }}>
                                {(e.metadata as { url?: string }).url && (
                                  <span>{(e.metadata as { url?: string }).url}</span>
                                )}
                                {(e.metadata as { title?: string }).title && (
                                  <span> · {(e.metadata as { title?: string }).title}</span>
                                )}
                              </div>
                              {(e.metadata as { detectedBlockers?: { signals?: string[] } }).detectedBlockers?.signals?.length ? (
                                <div style={{ marginTop: "0.25rem", fontSize: "0.75rem" }}>
                                  Blockers: {(e.metadata as { detectedBlockers: { signals: string[] } }).detectedBlockers.signals.join(", ")}
                                </div>
                              ) : null}
                            </>
                          )}
                        </div>
                      ) : (
                        <>
                          {e.type}: {e.uri}
                          {e.metadata && typeof e.metadata === "object" && (
                            <pre style={{ margin: "0.25rem 0", fontSize: "0.75rem", overflow: "auto" }}>
                              {JSON.stringify(e.metadata).slice(0, 200)}
                            </pre>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <ul style={{ listStyle: "none", padding: 0 }}>
          {task.steps.map((step) => (
            <li
              key={step.id}
              style={{
                padding: "0.75rem",
                marginBottom: "0.5rem",
                background: "#1a1a1a",
                borderRadius: 8,
                borderLeft: `4px solid ${step.status === "completed" ? "#22c55e" : step.status === "failed" ? "#ef4444" : "#64748b"}`,
              }}
            >
              <strong>{step.type}</strong> — {step.status}
              {step.startedAt && <span> · Started {new Date(step.startedAt).toISOString()}</span>}
              {step.endedAt && <span> · Ended {new Date(step.endedAt).toISOString()}</span>}
              {step.outputSummary && <p style={{ margin: "0.5rem 0 0", fontSize: "0.875rem" }}>{step.outputSummary}</p>}
              {step.evidence.length > 0 && (
                <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem", fontSize: "0.875rem" }}>
                  {step.evidence.map((e) => (
                    <li key={e.id}>
                      {e.type}: {e.uri}
                      {e.metadata && typeof e.metadata === "object" && "messageId" in e.metadata && (
                        <span> (messageId: {(e.metadata as { messageId?: string }).messageId})</span>
                      )}
                      {e.metadata && typeof e.metadata === "object" && "eventId" in e.metadata && (
                        <span> (eventId: {(e.metadata as { eventId?: string }).eventId})</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
