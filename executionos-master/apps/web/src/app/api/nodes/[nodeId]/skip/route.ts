import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueRunnableNodes } from "@/lib/queue";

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
  const task = node.run.task as { createdById: string };
  if (task.createdById !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const run = node.run as { id: string; taskId: string; cancelled?: boolean; paused?: boolean };
  if (run.cancelled) return NextResponse.json({ error: "Run is cancelled" }, { status: 400 });
  if (node.type === "verify" && !run.paused) {
    return NextResponse.json({ error: "Cannot skip verify node unless run is paused" }, { status: 400 });
  }
  if (node.status !== "pending" && node.status !== "running") {
    return NextResponse.json({ error: "Node not in pending/running state" }, { status: 400 });
  }

  await prisma.node.update({
    where: { id: node.id },
    data: { status: "skipped", endedAt: new Date(), outputSummary: "Skipped by operator" },
  });
  await prisma.nodeIntervention.create({
    data: {
      nodeId: node.id,
      taskRunId: run.id,
      userId: user.id,
      action: "skip_node",
    },
  });
  await enqueueRunnableNodes(prisma, run.id, run.taskId, user.id);
  return NextResponse.json({ ok: true });
}
