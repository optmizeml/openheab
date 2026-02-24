import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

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
    include: {
      runs: {
        where: { taskGraphId: { not: null } },
        orderBy: { startedAt: "desc" },
        take: 1,
        include: { nodes: { orderBy: { orderIndex: "asc" }, take: 1 } },
      },
    },
  });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const run = task.runs[0];
  if (!run) return NextResponse.json({ error: "No run" }, { status: 400 });
  if (run.cancelled) return NextResponse.json({ error: "Already cancelled" }, { status: 400 });

  await prisma.$transaction([
    prisma.taskRun.update({
      where: { id: run.id },
      data: { cancelled: true, cancelledAt: new Date(), result: "cancelled", endedAt: new Date(), errorMessage: "Cancelled by operator" },
    }),
    prisma.node.updateMany({
      where: { taskRunId: run.id, status: "pending" },
      data: { status: "skipped", endedAt: new Date(), outputSummary: "Run cancelled" },
    }),
    prisma.task.update({
      where: { id: task.id },
      data: { status: "Cancelled", resultSummary: "Cancelled by operator" },
    }),
  ]);
  const placeholderNodeId = run.nodes[0]?.id ?? run.id;
  await prisma.nodeIntervention.create({
    data: {
      nodeId: placeholderNodeId,
      taskRunId: run.id,
      userId: user.id,
      action: "cancel_run",
    },
  });
  return NextResponse.json({ ok: true, cancelled: true });
}
