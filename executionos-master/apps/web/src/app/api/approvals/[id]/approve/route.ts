import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueStep, enqueueNode } from "@/lib/queue";

export async function POST(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const approvalId = params.id;
  if (!approvalId) {
    return NextResponse.json({ error: "Missing approval id" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const approval = await prisma.approvalRequest.findFirst({
    where: { id: approvalId, task: { createdById: user.id } },
    include: { task: true },
  });
  if (!approval || approval.status !== "pending") {
    return NextResponse.json({ error: "Approval not found or already decided" }, { status: 404 });
  }

  await prisma.approvalRequest.update({
    where: { id: approvalId },
    data: { status: "approved", decidedAt: new Date() },
  });

  if (approval.stepId) {
    const step = await prisma.step.findFirst({
      where: { id: approval.stepId, taskId: approval.taskId },
    });
    if (step) {
      const task = await prisma.task.findUnique({
        where: { id: approval.taskId },
        include: { runs: { take: 1, orderBy: { startedAt: "desc" } } },
      });
      const runId = task?.runs[0]?.id;
      if (runId) {
        await enqueueStep({
          taskId: approval.taskId,
          stepId: step.id,
          runId,
          userId: user.id,
          type: step.type,
          input: (step.inputParams as Record<string, unknown>) ?? {},
        });
      }
    }
  }

  if (approval.nodeId) {
    const node = await prisma.node.findFirst({
      where: { id: approval.nodeId },
      include: { run: true },
    });
    if (node && node.run && node.run.taskId === approval.taskId) {
      await enqueueNode({
        taskId: approval.taskId,
        runId: node.run.id,
        nodeId: node.id,
        userId: user.id,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
