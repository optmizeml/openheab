import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient, getRunnableNodeIds } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueNode } from "@/lib/queue";

export async function POST(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const task = await prisma.task.findFirst({
    where: { id: params.id, createdById: user.id },
    include: { runs: { where: { taskGraphId: { not: null } }, orderBy: { startedAt: "desc" }, take: 1 } },
  });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const run = task.runs[0];
  if (!run) return NextResponse.json({ error: "No run" }, { status: 400 });

  const blockedCodes = ["NO_SESSION", "NEEDS_USER", "CAPTCHA", "LOGIN_REQUIRED", "UNKNOWN_LAYOUT", "TIMEOUT"];
  const blockedNodes = await prisma.node.findMany({
    where: { taskRunId: run.id, status: "failed", errorCode: { in: blockedCodes } },
    select: { id: true },
  });
  if (blockedNodes.length > 0) {
    await prisma.node.updateMany({
      where: { id: { in: blockedNodes.map((n) => n.id) } },
      data: { status: "pending", errorCode: null, endedAt: null, outputSummary: null },
    });
    await prisma.taskRun.updateMany({
      where: { id: run.id },
      data: { result: null, endedAt: null, errorMessage: null },
    });
    await prisma.task.updateMany({
      where: { id: task.id },
      data: { status: "Running", resultSummary: null },
    });
  }

  const runnable = await getRunnableNodeIds(prisma, run.id);
  for (const nodeId of runnable) {
    await enqueueNode({ taskId: task.id, runId: run.id, nodeId, userId: user.id });
  }
  return NextResponse.json({ ok: true, enqueued: runnable.length });
}
