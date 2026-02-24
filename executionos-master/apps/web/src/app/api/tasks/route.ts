import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import {
  createPrismaClient,
  compileIntent,
  createTaskGraph,
  createRunFromGraph,
  createPlanFromIntent,
  createTaskRunAndSteps,
} from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { enqueueStep, enqueueRunnableNodes } from "@/lib/queue";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { intent?: string; outcomeId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const intent = typeof body.intent === "string" ? body.intent.trim() : "";
  const outcomeId = typeof body.outcomeId === "string" ? body.outcomeId.trim() : undefined;
  if (!intent) {
    return NextResponse.json({ error: "intent required" }, { status: 400 });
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

  const compilerCtx = {
    userId: user.id,
    orgId: undefined,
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
  const hasGraphNodes = compiled.graph.nodes.length > 0;

  if (hasGraphNodes) {
    const task = await prisma.task.create({
      data: {
        intent,
        status: "Running",
        region: "GB",
        createdById: user.id,
        planJson: compiled.graph as unknown as object,
        verificationCriteria: `Goal: ${compiled.goalType}; Domains: ${compiled.domains.join(", ") || "none"}`,
      },
    });
    const { taskGraphId } = await createTaskGraph(prisma, task.id, compiled.graph);
    const { taskRunId } = await createRunFromGraph(prisma, task.id, taskGraphId);
    if (outcomeId) {
      await prisma.outcomeRun.create({
        data: { outcomeId, taskId: task.id, userId: user.id },
      });
    }
    await enqueueRunnableNodes(prisma, taskRunId, task.id, user.id);
    return NextResponse.json({
      taskId: task.id,
      task: { id: task.id, status: task.status, runId: taskRunId },
    });
  }

  const plan = createPlanFromIntent(intent);
  if (plan.steps.length === 0) {
    const task = await prisma.task.create({
      data: {
        intent,
        status: "Failed",
        region: "GB",
        createdById: user.id,
        planJson: plan as unknown as object,
        resultSummary: "Unsupported in MVP",
      },
    });
    return NextResponse.json({ taskId: task.id, task: { id: task.id, status: task.status } });
  }

  const task = await prisma.task.create({
    data: {
      intent,
      status: "Running",
      region: "GB",
      createdById: user.id,
      planJson: plan as unknown as object,
      verificationCriteria: plan.verification.map((v) => v.description).join("; "),
    },
  });
  const { taskRunId, stepIds } = await createTaskRunAndSteps(prisma, task.id, plan);
  const firstStepId = stepIds[0];
  if (firstStepId && plan.steps[0]) {
    await enqueueStep({
      taskId: task.id,
      stepId: firstStepId,
      runId: taskRunId,
      userId: user.id,
      type: plan.steps[0].type,
      input: (plan.steps[0].input ?? {}) as Record<string, unknown>,
    });
  }
  return NextResponse.json({
    taskId: task.id,
    task: { id: task.id, status: task.status, runId: taskRunId },
  });
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ tasks: [] });
  }
  const tasks = await prisma.task.findMany({
    where: { createdById: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, intent: true, status: true, createdAt: true },
  });
  return NextResponse.json({ tasks });
}
