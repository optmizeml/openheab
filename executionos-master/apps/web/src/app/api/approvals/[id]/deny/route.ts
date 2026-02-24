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
  });
  if (!approval || approval.status !== "pending") {
    return NextResponse.json({ error: "Approval not found or already decided" }, { status: 404 });
  }

  await prisma.approvalRequest.update({
    where: { id: approvalId },
    data: { status: "denied", decidedAt: new Date() },
  });

  await prisma.task.update({
    where: { id: approval.taskId },
    data: { status: "Cancelled", resultSummary: "User denied approval" },
  });

  if (approval.stepId) {
    await prisma.step.updateMany({
      where: { id: approval.stepId },
      data: { status: "skipped" },
    });
  }
  if (approval.nodeId) {
    await prisma.node.updateMany({
      where: { id: approval.nodeId },
      data: { status: "skipped" },
    });
  }

  return NextResponse.json({ ok: true });
}
