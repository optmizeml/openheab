import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const taskId = params.id;
  if (!taskId) {
    return NextResponse.json({ error: "Missing task id" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, createdById: user.id },
    include: {
      steps: {
        orderBy: { orderIndex: "asc" },
        include: { evidence: true },
      },
      runs: {
        include: {
          nodes: {
            orderBy: { orderIndex: "asc" },
            include: {
              toolCalls: true,
              evidence: true,
            },
          },
          taskGraph: true,
          nodeInterventions: { orderBy: { createdAt: "asc" } },
        },
      },
      taskGraphs: { orderBy: { version: "desc" }, take: 1 },
      approvalRequests: true,
    },
  });

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const latestGraph = task.taskGraphs[0] ?? null;
  const latestRun = task.runs.find((r) => r.taskGraphId) ?? task.runs[0] ?? null;
  const planSummary = latestGraph?.graphJson
    ? computePlanSummary(latestGraph.graphJson as { nodes: { id: string; type: string; tool?: string; toolInput?: Record<string, unknown>; onFailure?: string[] }[] })
    : null;

  return NextResponse.json({
    task: {
      id: task.id,
      intent: task.intent,
      status: task.status,
      planJson: task.planJson,
      verificationCriteria: task.verificationCriteria,
      resultSummary: task.resultSummary,
      createdAt: task.createdAt,
      steps: task.steps.map((s) => ({
        id: s.id,
        orderIndex: s.orderIndex,
        type: s.type,
        status: s.status,
        inputParams: s.inputParams,
        outputSummary: s.outputSummary,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
        evidence: s.evidence.map((e) => ({
          id: e.id,
          type: e.type,
          uri: e.uri,
          metadata: e.metadata,
        })),
      })),
      runs: task.runs.map((r) => ({
        id: r.id,
        taskId: r.taskId,
        taskGraphId: r.taskGraphId,
        startedAt: r.startedAt,
        endedAt: r.endedAt,
        result: r.result,
        errorMessage: r.errorMessage,
        paused: (r as { paused?: boolean }).paused,
        cancelled: (r as { cancelled?: boolean }).cancelled,
        pausedAt: (r as { pausedAt?: Date | null }).pausedAt,
        cancelledAt: (r as { cancelledAt?: Date | null }).cancelledAt,
        interventions: (r as { nodeInterventions?: { id: string; nodeId: string; action: string; reason: string | null; createdAt: Date }[] }).nodeInterventions?.map((i) => ({
          id: i.id,
          nodeId: i.nodeId,
          action: i.action,
          reason: i.reason,
          createdAt: i.createdAt,
        })) ?? [],
        nodes: r.nodes?.map((n) => ({
          id: n.id,
          nodeId: n.nodeId,
          type: n.type,
          status: n.status,
          orderIndex: n.orderIndex,
          outputSummary: n.outputSummary,
          startedAt: n.startedAt,
          endedAt: n.endedAt,
          errorCode: n.errorCode,
          toolCalls: n.toolCalls?.map((tc) => ({
            id: tc.id,
            toolName: tc.toolName,
            status: tc.status,
            startedAt: tc.startedAt,
            endedAt: tc.endedAt,
            inputRedactedJson: tc.inputRedactedJson,
            outputRedactedJson: tc.outputRedactedJson,
          })),
          evidence: n.evidence?.map((e) => ({
            id: e.id,
            type: e.type,
            uri: e.uri,
            metadata: e.metadata,
          })),
        })),
      })),
      taskGraph: latestGraph
        ? {
            id: latestGraph.id,
            version: latestGraph.version,
            graphJson: latestGraph.graphJson,
            compiledAt: latestGraph.compiledAt,
          }
        : null,
      latestRun: latestRun
        ? {
            id: latestRun.id,
            taskGraphId: latestRun.taskGraphId,
            result: latestRun.result,
            nodes: latestRun.nodes,
          }
        : null,
      approvalRequests: task.approvalRequests,
      planSummary,
    },
  });
}

function computePlanSummary(graph: {
  nodes: { id: string; type: string; tool?: string; toolInput?: Record<string, unknown>; onFailure?: string[] }[];
}): {
  goalType: string;
  primaryDomain?: string;
  requiredConnections: string[];
  riskSummary: { riskLevel: "low" | "medium" | "high"; reasons: string[]; approvalsCount: number };
  verificationSummary: { nodeId: string; verifyTool?: string; criteria?: unknown }[];
  fallbackSummary: { nodeId: string; fallbackChain: string[] }[];
} {
  const nodes = graph.nodes ?? [];
  const approvalCount = nodes.filter((n) => n.type === "human_approval" || n.type === "confirm_commit").length;
  const verifyNodes = nodes.filter((n) => n.type === "verify");
  const hasBrowse = nodes.some((n) => n.tool?.startsWith("browser."));
  const hasCommunicate = nodes.some((n) => n.type === "communicate" || n.tool?.includes("email"));
  const hasCommerce = nodes.some((n) => n.type === "confirm_commit");
  const hasFinance = nodes.some((n) => n.type === "human_approval" && (n.toolInput as { reason?: string })?.reason?.toLowerCase().includes("payment"));

  const reasons: string[] = [];
  if (hasFinance) reasons.push("Money movement");
  if (hasCommerce) reasons.push("Cancellation");
  if (hasCommunicate) reasons.push("External messaging");

  let riskLevel: "low" | "medium" | "high" = "low";
  if (approvalCount > 0 && (hasCommerce || hasFinance)) riskLevel = "high";
  else if (approvalCount > 0) riskLevel = "medium";

  const verificationSummary = verifyNodes.map((n) => ({
    nodeId: n.id,
    verifyTool: n.tool,
    criteria: n.toolInput,
  }));

  const fallbackSummary = nodes
    .filter((n) => n.onFailure?.length)
    .map((n) => ({ nodeId: n.id, fallbackChain: n.onFailure ?? [] }));

  const requiredConnections: string[] = [];
  if (hasBrowse) requiredConnections.push("browser");
  if (hasCommunicate) requiredConnections.push("google");

  let goalType = "RESEARCH";
  if (hasCommerce) goalType = "COMMERCE";
  else if (hasFinance) goalType = "FINANCE_OPS";
  else if (nodes.some((n) => n.type === "communicate")) goalType = "COMMUNICATION";
  else if (verifyNodes.length > 0 && hasBrowse) goalType = "SUPPORT";

  return {
    goalType,
    requiredConnections,
    riskSummary: { riskLevel, reasons, approvalsCount: approvalCount },
    verificationSummary,
    fallbackSummary,
  };
}
