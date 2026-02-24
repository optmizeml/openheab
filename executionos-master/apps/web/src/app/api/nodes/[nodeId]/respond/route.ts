import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueRunnableNodes } from "@/lib/queue";

/**
 * POST /api/nodes/[nodeId]/respond
 * For ask_user nodes: store user response in outputParams, mark node completed, enqueue next runnable nodes.
 */
export async function POST(
  request: Request,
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

  if (node.type !== "ask_user") {
    return NextResponse.json({ error: "Node is not an ask_user node" }, { status: 400 });
  }
  if (node.status !== "pending" && node.status !== "blocked") {
    return NextResponse.json({ error: "Node already processed" }, { status: 400 });
  }

  let body: { values?: Record<string, unknown> };
  try {
    body = (await request.json()) as { values?: Record<string, unknown> };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const values = { ...(body.values ?? {}) } as Record<string, unknown>;
  let primaryDomain: string | null = null;
  if (typeof values.domain === "string" && values.domain) {
    const domain = values.domain.replace(/^https?:\/\//, "").split("/")[0] ?? values.domain;
    values.accountUrl = `https://www.${domain}`;
    primaryDomain = domain.replace(/^www\./, "").toLowerCase();
  }
  const run = node.run as { id: string; taskId: string; cancelled?: boolean };
  const taskId = (node.run as { taskId: string }).taskId;
  if (run.cancelled) return NextResponse.json({ error: "Run is cancelled" }, { status: 400 });

  if (primaryDomain) {
    await prisma.task.update({
      where: { id: taskId },
      data: { primaryDomain },
    });
  }
  await prisma.node.update({
    where: { id: node.id },
    data: {
      status: "completed",
      endedAt: new Date(),
      outputParams: values as object,
      outputSummary: "User responded",
    },
  });
  await enqueueRunnableNodes(prisma, run.id, run.taskId, user.id);
  return NextResponse.json({ ok: true });
}
