import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueNode } from "@/lib/queue";

export async function POST(
  _request: Request,
  { params }: { params: { nodeId: string } }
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

  const node = await prisma.node.findFirst({
    where: { id: params.nodeId },
    include: { run: { include: { task: true } } },
  });
  if (!node || !node.run) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const task = node.run.task as { id: string; createdById: string };
  if (task.createdById !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const run = node.run as { id: string; taskId: string; cancelled?: boolean };
  if (run.cancelled) return NextResponse.json({ error: "Run is cancelled" }, { status: 400 });

  if (node.type === "confirm_commit") {
    const approval = await prisma.approvalRequest.findFirst({
      where: { nodeId: node.id, taskId: task.id },
    });
    if (approval?.status === "denied") {
      return NextResponse.json({ error: "Cannot rerun confirm_commit that was denied" }, { status: 400 });
    }
  }

  await prisma.node.update({
    where: { id: node.id },
    data: {
      status: "pending",
      startedAt: null,
      endedAt: null,
      errorCode: null,
      outputSummary: null,
    },
  });
  await prisma.nodeIntervention.create({
    data: {
      nodeId: node.id,
      taskRunId: run.id,
      userId: user.id,
      action: "rerun_node",
    },
  });
  await enqueueNode({ taskId: run.taskId, runId: run.id, nodeId: node.id, userId: user.id });
  return NextResponse.json({ ok: true });
}
