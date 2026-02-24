/**
 * Monitor worker: runs scheduled monitors (interval only).
 * Tick job runs every 60s and enqueues "run" jobs for due monitors.
 * Run job: create Task from monitor intent, compile graph, create run, enqueue nodes, create MonitorRun.
 */
import {
  createPrismaClient,
  compileIntent,
  createTaskGraph,
  createRunFromGraph,
  getRunnableNodeIds,
  logger,
} from "@executionos/core";
import { monitorQueue, taskStepQueue, type MonitorRunJobPayload } from "./queue.js";

const TICK_INTERVAL_MS = 60_000;

async function runMonitor(monitorId: string): Promise<void> {
  const prisma = createPrismaClient();
  const monitor = await prisma.monitor.findUnique({
    where: { id: monitorId },
  });
  if (!monitor || !monitor.enabled) {
    logger.info({ monitorId }, "Monitor not found or disabled");
    return;
  }

  const intent = monitor.intent.trim() || "Check status";
  const user = await prisma.user.findUnique({
    where: { id: monitor.userId },
  });
  if (!user) {
    logger.warn({ monitorId, userId: monitor.userId }, "Monitor user not found");
    return;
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
    region: "GB",
    policyProfile: policyProfile
      ? {
          maxSpendPerTask: policyProfile.maxSpendPerTask ?? undefined,
          maxEmailsPerDay: policyProfile.maxEmailsPerDay ?? undefined,
          approvedDomains: policyProfile.approvedDomains
            ? (JSON.parse(policyProfile.approvedDomains) as string[])
            : undefined,
          autoApproveLowRisk: policyProfile.autoApproveLowRisk ?? false,
        }
      : undefined,
    connections: connections.map((c) => ({ provider: c.provider, status: "active" })),
    browserAvailable: !!browserProfile?.encryptedBlobRef,
  };

  const compiled = await compileIntent({ intent, ctx: compilerCtx }, prisma);
  if (compiled.graph.nodes.length === 0) {
    logger.warn({ monitorId, intent }, "Compiled graph has no nodes");
    return;
  }

  const task = await prisma.task.create({
    data: {
      intent: `Monitor: ${intent}`,
      status: "Running",
      region: "GB",
      createdById: user.id,
      monitorId: monitor.id,
      planJson: compiled.graph as unknown as object,
      verificationCriteria: `Goal: ${compiled.goalType}`,
    },
  });

  if (monitor.mode === "until_resolved") {
    await prisma.monitor.update({
      where: { id: monitor.id },
      data: { status: "running" },
    });
  }

  const { taskGraphId } = await createTaskGraph(prisma, task.id, compiled.graph);
  const { taskRunId } = await createRunFromGraph(prisma, task.id, taskGraphId);

  const monitorRun = await prisma.monitorRun.create({
    data: {
      monitorId: monitor.id,
      taskId: task.id,
      startedAt: new Date(),
    },
  });

  const responsibility = await prisma.responsibility.findUnique({
    where: { monitorId: monitor.id },
    select: { id: true },
  });
  if (responsibility) {
    await prisma.responsibilityRun.create({
      data: {
        responsibilityId: responsibility.id,
        taskId: task.id,
        startedAt: new Date(),
      },
    });
  }

  const runnable = await getRunnableNodeIds(prisma, taskRunId);
  for (const nodeId of runnable) {
    await taskStepQueue.add(
      "node",
      { taskId: task.id, runId: taskRunId, nodeId, userId: user.id },
      { jobId: `node-${taskRunId}-${nodeId}` }
    );
  }

  logger.info(
    { monitorId, monitorRunId: monitorRun.id, taskId: task.id, taskRunId },
    "Monitor run started"
  );
}

async function tick(): Promise<void> {
  const prisma = createPrismaClient();
  const now = new Date();
  const monitors = await prisma.monitor.findMany({
    where: { enabled: true },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 1 },
    },
  });

  for (const m of monitors) {
    const lastRun = m.runs[0];
    const lastStarted = lastRun?.startedAt ?? new Date(0);
    const elapsedSec = (now.getTime() - lastStarted.getTime()) / 1000;
    if (elapsedSec >= m.intervalSec) {
      await monitorQueue.add("run", { monitorId: m.id } as MonitorRunJobPayload, {
        jobId: `monitor-run-${m.id}-${now.getTime()}`,
      });
    }
  }
}

export async function processMonitorJob(
  payload: { type?: string; monitorId?: string }
): Promise<void> {
  if (payload.type === "tick" || (!payload.monitorId && !payload.type)) {
    await tick();
    return;
  }
  if (payload.monitorId) {
    await runMonitor(payload.monitorId);
  }
}

export function getTickRepeatOptions(): { every: number } {
  return { every: TICK_INTERVAL_MS };
}
