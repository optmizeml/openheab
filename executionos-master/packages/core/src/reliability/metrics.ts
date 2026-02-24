import type { PrismaClient } from "@prisma/client";

export interface RunMetricInput {
  success: boolean;
  verified: boolean;
  repairAttempts: number;
  userInterventions: number;
  totalNodes: number;
  durationMs: number;
  domain: string;
  /** Run result: "success" | "failed" | "blocked" (only "failed" counts for circuit breaker) */
  result: "success" | "failed" | "blocked";
}

export async function recordRunMetrics(
  prisma: PrismaClient,
  taskRunId: string,
  input: RunMetricInput
): Promise<void> {
  const rows = [
    { taskRunId, key: "success", valueNumber: input.success ? 1 : 0, valueText: null },
    { taskRunId, key: "verified", valueNumber: input.verified ? 1 : 0, valueText: null },
    { taskRunId, key: "repairAttempts", valueNumber: input.repairAttempts, valueText: null },
    { taskRunId, key: "userInterventions", valueNumber: input.userInterventions, valueText: null },
    { taskRunId, key: "totalNodes", valueNumber: input.totalNodes, valueText: null },
    { taskRunId, key: "durationMs", valueNumber: input.durationMs, valueText: null },
    { taskRunId, key: "domain", valueNumber: null, valueText: input.domain },
    { taskRunId, key: "result", valueNumber: null, valueText: input.result },
  ];
  await prisma.runMetric.createMany({ data: rows });
}

export async function getDomainForRun(prisma: PrismaClient, runId: string): Promise<string> {
  const ev = await prisma.evidence.findFirst({
    where: { type: "page_snapshot", node: { taskRunId: runId } },
    orderBy: { createdAt: "desc" },
    select: { metadata: true },
  });
  const m = ev?.metadata as { url?: string } | null;
  const url = m?.url;
  if (typeof url !== "string") return "default";
  try {
    return new URL(url).hostname.replace(/^www\./, "") || "default";
  } catch {
    return "default";
  }
}

export async function recordRunMetricsAndUpdateHealth(
  prisma: PrismaClient,
  runId: string
): Promise<void> {
  const run = await prisma.taskRun.findUnique({
    where: { id: runId },
    select: { result: true, startedAt: true, endedAt: true, errorMessage: true },
  });
  if (!run || run.result === null || run.result === undefined) return;
  const domain = await getDomainForRun(prisma, runId);
  const nodes = await prisma.node.findMany({
    where: { taskRunId: runId },
    select: { type: true, status: true, inputParams: true },
  });
  const totalNodes = nodes.length;
  let repairAttempts = 0;
  let userInterventions = 0;
  for (const n of nodes) {
    const params = n.inputParams as { repairAttempts?: number } | null;
    if (params?.repairAttempts) repairAttempts += params.repairAttempts;
    if (n.type === "ask_user" && n.status === "completed") userInterventions += 1;
  }
  const verified =
    run.result === "success" ||
    (await prisma.node.findMany({
      where: { taskRunId: runId, type: "verify", status: "completed" },
      select: { outputParams: true },
    })).some(
      (n) =>
        n.outputParams &&
        typeof n.outputParams === "object" &&
        (n.outputParams as { verified?: boolean }).verified === true
    );
  const success = run.result === "success";
  const durationMs =
    run.startedAt && run.endedAt
      ? run.endedAt.getTime() - run.startedAt.getTime()
      : 0;
  await recordRunMetrics(prisma, runId, {
    success,
    verified,
    repairAttempts,
    userInterventions,
    totalNodes,
    durationMs,
    domain,
    result: run.result as "success" | "failed" | "blocked",
  });
  if (run.result === "success" || run.result === "failed") {
    await updateDomainHealth(prisma, domain, success, run.errorMessage ?? undefined);
  }
}

const CIRCUIT_BREAKER_FAILURES = 3;
const CIRCUIT_BREAKER_WINDOW_MS = 30 * 60 * 1000;
const DEGRADED_DURATION_MS = 30 * 60 * 1000;

export async function updateDomainHealth(
  prisma: PrismaClient,
  domain: string,
  success: boolean,
  failureReason?: string | null
): Promise<void> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - CIRCUIT_BREAKER_WINDOW_MS);
  const degradedUntil = new Date(now.getTime() + DEGRADED_DURATION_MS);

  const domainRows = await prisma.runMetric.findMany({
    where: { key: "domain", valueText: domain },
    select: { taskRunId: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  const runToLatest = new Map<string, Date>();
  for (const r of domainRows) {
    if (!runToLatest.has(r.taskRunId)) runToLatest.set(r.taskRunId, r.createdAt);
  }
  const runIdsByTime = [...runToLatest.entries()]
    .sort((a, b) => b[1].getTime() - a[1].getTime())
    .map(([id]) => id);
  const resultRows = await prisma.runMetric.findMany({
    where: { taskRunId: { in: runIdsByTime.slice(0, 20) }, key: "result" },
    select: { taskRunId: true, valueText: true },
  });
  const resultByRun = new Map(resultRows.map((r) => [r.taskRunId, r.valueText]));
  const lastNRunIds = runIdsByTime.slice(0, CIRCUIT_BREAKER_FAILURES);
  const lastNAllFailed = lastNRunIds.every((id) => resultByRun.get(id) === "failed");
  const inWindow = lastNRunIds.filter((id) => (runToLatest.get(id)?.getTime() ?? 0) >= windowStart.getTime());
  const setDegraded = lastNAllFailed && inWindow.length >= CIRCUIT_BREAKER_FAILURES;

  const last24hStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const runs24h = await prisma.runMetric.findMany({
    where: { key: "domain", valueText: domain, createdAt: { gte: last24hStart } },
    select: { taskRunId: true },
    distinct: ["taskRunId"],
  });
  const runIds24h = runs24h.map((r) => r.taskRunId);
  const success24h = runIds24h.length
    ? await prisma.runMetric.findMany({
        where: { taskRunId: { in: runIds24h }, key: "success" },
        select: { valueNumber: true },
      })
    : [];
  const total = success24h.length;
  const successes = success24h.filter((r) => r.valueNumber === 1).length;
  const last24hSuccessRate = total > 0 ? successes / total : null;

  await prisma.domainHealth.upsert({
    where: { domain },
    create: {
      domain,
      last24hSuccessRate: last24hSuccessRate ?? undefined,
      lastFailureReason: failureReason ?? undefined,
      isDegraded: setDegraded,
      degradedUntil: setDegraded ? degradedUntil : undefined,
    },
    update: {
      last24hSuccessRate: last24hSuccessRate ?? undefined,
      lastFailureReason: failureReason ?? undefined,
      isDegraded: setDegraded,
      degradedUntil: setDegraded ? degradedUntil : undefined,
    },
  });
}

export async function isDomainDegraded(prisma: PrismaClient, domain: string): Promise<boolean> {
  const health = await prisma.domainHealth.findUnique({
    where: { domain },
  });
  if (!health?.isDegraded || !health.degradedUntil) return false;
  return health.degradedUntil > new Date();
}
