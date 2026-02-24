import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { completeConnectSession } from "@/lib/browserConnect";
import { authOptions } from "@/lib/auth";
import { enqueueRunnableNodes } from "@/lib/queue";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  const userId = user.id;

  let body: { connectSessionId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const connectSessionId = body.connectSessionId;
  if (typeof connectSessionId !== "string" || !connectSessionId) {
    return NextResponse.json(
      { error: "connectSessionId is required" },
      { status: 400 }
    );
  }

  async function onEnqueueBlockedNodes(): Promise<void> {
    const blockedCodes = ["NO_SESSION", "NEEDS_USER", "LOGIN_REQUIRED", "CAPTCHA", "TIMEOUT"];
    const blockedNodes = await prisma.node.findMany({
      where: {
        errorCode: { in: blockedCodes },
        status: "failed",
        run: {
          task: { createdById: userId },
        },
      },
      select: {
        id: true,
        taskRunId: true,
        run: { select: { taskId: true } },
      },
    });
    const runsByKey = new Map<string, { runId: string; taskId: string }>();
    for (const n of blockedNodes) {
      runsByKey.set(n.taskRunId, {
        runId: n.taskRunId,
        taskId: n.run.taskId,
      });
    }
    await prisma.node.updateMany({
      where: {
        id: { in: blockedNodes.map((n) => n.id) },
      },
      data: {
        status: "pending",
        startedAt: null,
        errorCode: null,
        endedAt: null,
        outputSummary: null,
      },
    });
    for (const { runId, taskId } of runsByKey.values()) {
      await prisma.taskRun.updateMany({
        where: { id: runId },
        data: { result: null, endedAt: null, errorMessage: null },
      });
      await prisma.task.updateMany({
        where: { id: taskId },
        data: { status: "Running", resultSummary: null },
      });
      await enqueueRunnableNodes(prisma, runId, taskId, userId);
    }
  }

  try {
    const result = await completeConnectSession(
      connectSessionId,
      prisma,
      onEnqueueBlockedNodes
    );
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Connect session not found or expired", details: message },
      { status: 404 }
    );
  }
}
