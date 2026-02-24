import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return new Response("Unauthorized", { status: 401 });
  }
  const taskId = params.id;
  if (!taskId) {
    return new Response("Missing task id", { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return new Response("User not found", { status: 404 });
  }

  const task = await prisma.task.findFirst({
    where: { id: taskId, createdById: user.id },
    include: {
      steps: { orderBy: { orderIndex: "asc" }, include: { evidence: true } },
      runs: {
        include: {
          nodes: { orderBy: { orderIndex: "asc" }, include: { toolCalls: true, evidence: true } },
        },
      },
      approvalRequests: true,
    },
  });
  if (!task) {
    return new Response("Task not found", { status: 404 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      send("init", {
        task: {
          id: task.id,
          status: task.status,
          resultSummary: task.resultSummary,
        },
        steps: task.steps.map((s) => ({
          id: s.id,
          type: s.type,
          status: s.status,
          outputSummary: s.outputSummary,
          startedAt: s.startedAt,
          endedAt: s.endedAt,
          evidence: s.evidence.length,
        })),
        runs: task.runs.map((r) => ({
          id: r.id,
          result: r.result,
          nodes: r.nodes?.map((n) => ({
            id: n.id,
            nodeId: n.nodeId,
            type: n.type,
            status: n.status,
            outputSummary: n.outputSummary,
            errorCode: n.errorCode,
            startedAt: n.startedAt,
            endedAt: n.endedAt,
          })),
        })),
        approvalRequests: task.approvalRequests.filter((a) => a.status === "pending"),
      });
      const interval = setInterval(async () => {
        const updated = await prisma.task.findFirst({
          where: { id: taskId, createdById: user.id },
          include: {
            steps: { orderBy: { orderIndex: "asc" }, include: { evidence: true } },
            runs: {
              include: {
                nodes: { orderBy: { orderIndex: "asc" }, include: { toolCalls: true, evidence: true } },
              },
            },
            approvalRequests: true,
          },
        });
        if (!updated) return;
        send("update", {
          task: { id: updated.id, status: updated.status, resultSummary: updated.resultSummary },
          steps: updated.steps.map((s) => ({ id: s.id, type: s.type, status: s.status, outputSummary: s.outputSummary, startedAt: s.startedAt, endedAt: s.endedAt, evidence: s.evidence.length })),
          runs: updated.runs.map((r) => ({ id: r.id, result: r.result, nodes: r.nodes?.map((n) => ({ id: n.id, nodeId: n.nodeId, type: n.type, status: n.status, outputSummary: n.outputSummary, errorCode: n.errorCode, startedAt: n.startedAt, endedAt: n.endedAt })) })),
          approvalRequests: updated.approvalRequests.filter((a) => a.status === "pending"),
        });
      }, 2000);
      const close = () => {
        clearInterval(interval);
        controller.close();
      };
      (controller as unknown as { _close?: () => void })._close = close;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive",
    },
  });
}
