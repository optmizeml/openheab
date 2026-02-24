import type { PrismaClient } from "@prisma/client";
import { classifyGoalType } from "../compiler/classifier";
import { getDomainReliabilityTier } from "../reliability/domainReliability";

/**
 * On verified run success, record or update a SitePlaybook for the domain+goalType.
 */
export async function recordPlaybookOnSuccess(
  prisma: PrismaClient,
  taskId: string,
  runId: string
): Promise<void> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { intent: true },
  });
  if (!task) return;

  const run = await prisma.taskRun.findUnique({
    where: { id: runId },
    select: { taskGraphId: true },
  });
  if (!run?.taskGraphId) return;

  const nodes = await prisma.node.findMany({
    where: { taskRunId: runId, status: "completed" },
    orderBy: { orderIndex: "asc" },
    select: { nodeId: true, type: true, inputParams: true },
  });

  const snapshotEvidence = await prisma.evidence.findFirst({
    where: {
      type: "page_snapshot",
      node: { taskRunId: runId },
    },
    orderBy: { createdAt: "desc" },
    select: { metadata: true },
  });
  const metadata = snapshotEvidence?.metadata as Record<string, unknown> | null;
  const url = (metadata?.url as string) ?? "";
  let domain = "";
  try {
    if (url) domain = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    // ignore
  }
  const classified = classifyGoalType(task.intent);
  if (!domain && classified.domains.length > 0) domain = classified.domains[0] ?? "";
  if (!domain) domain = "default";

  const goalType = classified.goalType;
  const playbookJson = {
    successfulNodeSequence: nodes.map((n) => n.nodeId),
    tools: nodes.map((n) => {
      const p = n.inputParams as { tool?: string } | null;
      return p?.tool ?? n.type;
    }),
    toolInputsRedacted: nodes.map((n) => {
      const p = n.inputParams as Record<string, unknown> | null;
      if (!p) return {};
      const { tool, ...rest } = p;
      return rest;
    }),
    verificationMethod: nodes.some((n) => n.type === "verify") ? "verify" : "none",
  };

  const tier = await getDomainReliabilityTier(prisma, domain).catch(() => "good" as const);
  const existing = await prisma.sitePlaybook.findFirst({
    where: { domain, goalType },
    orderBy: { version: "desc" },
  });
  // Learning feedback: boost successRate when tier improves, lower when unstable
  const baseSuccessRate = tier === "good" ? 1.0 : tier === "degraded" ? 0.8 : 0.5;
  const adjustedSuccessRate = existing
    ? Math.min(1.0, (existing.successRate ?? 0.5) * 0.9 + baseSuccessRate * 0.1) // Weighted average
    : baseSuccessRate;
  if (existing) {
    await prisma.sitePlaybook.update({
      where: { id: existing.id },
      data: {
        playbookJson: playbookJson as object,
        successRate: adjustedSuccessRate,
        lastUsedAt: new Date(),
      },
    });
  } else {
    await prisma.sitePlaybook.create({
      data: {
        domain,
        goalType,
        version: 1,
        playbookJson: playbookJson as object,
        successRate: adjustedSuccessRate,
        lastUsedAt: new Date(),
      },
    });
  }
}
