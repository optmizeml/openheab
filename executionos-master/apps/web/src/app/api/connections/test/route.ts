import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import {
  createPrismaClient,
  compileIntent,
  createTaskGraph,
  createRunFromGraph,
} from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueRunnableNodes } from "@/lib/queue";

/**
 * POST /api/connections/test
 * Body: { domain: string }
 * Creates a Task with goal AUTH_LOGIN for that domain, compiles graph, runs it (enqueue).
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { domain?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const domain = typeof body.domain === "string" ? body.domain.trim() : "";
  if (!domain) {
    return NextResponse.json({ error: "domain required" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const connections = await prisma.account.findMany({
    where: { userId: user.id },
    select: { provider: true },
  });
  const policyProfile = await prisma.policyProfile.findUnique({
    where: { userId: user.id },
  });
  const browserProfile = await prisma.browserProfile.findUnique({
    where: { userId: user.id },
  });

  const intent = `Connect to ${domain}`;
  const compilerCtx = {
    userId: user.id,
    region: "GB",
    policyProfile: policyProfile
      ? {
          maxSpendPerTask: policyProfile.maxSpendPerTask ?? undefined,
          maxEmailsPerDay: policyProfile.maxEmailsPerDay ?? undefined,
          approvedDomains: policyProfile.approvedDomains
            ? (JSON.parse(policyProfile.approvedDomains) as string[]) : undefined,
          autoApproveLowRisk: policyProfile.autoApproveLowRisk ?? false,
        }
      : undefined,
    connections: connections.map((c) => ({ provider: c.provider, status: "active" })),
    browserAvailable: !!browserProfile?.encryptedBlobRef,
  };

  const compiled = await compileIntent({ intent, ctx: compilerCtx }, prisma);
  if (compiled.graph.nodes.length === 0) {
    return NextResponse.json({ error: "Could not compile test graph" }, { status: 400 });
  }

  const task = await prisma.task.create({
    data: {
      intent,
      status: "Running",
      region: "GB",
      createdById: user.id,
      primaryDomain: domain.replace(/^www\./, "").toLowerCase(),
      planJson: compiled.graph as unknown as object,
      verificationCriteria: `Goal: ${compiled.goalType}; Domain: ${domain}`,
    },
  });
  const { taskGraphId } = await createTaskGraph(prisma, task.id, compiled.graph);
  const { taskRunId } = await createRunFromGraph(prisma, task.id, taskGraphId);
  await enqueueRunnableNodes(prisma, taskRunId, task.id, user.id);

  return NextResponse.json({
    taskId: task.id,
    runId: taskRunId,
    message: "Test task created; check task for result.",
  });
}
