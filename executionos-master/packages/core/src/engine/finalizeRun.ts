import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";
import { recordRunMetricsAndUpdateHealth } from "../reliability/metrics";
import {
  countPassingStrategies,
  inferGoalTypeFromIntent,
  type VerifyNodeRow,
} from "../verify/strategies";
import { recomputeDomainReliability } from "../reliability/domainReliability";
import { getAdjustedRequiredStrategiesForTask } from "../reliability/adaptivePolicy";
import { flushUsageEvents, calculateExecutionCost } from "../usage/flush";
import { estimateOutcomeValue, recordOutcomeValue } from "../usage/valueEstimator";
import { createResponsibilityNotification } from "../launch/notifications";
import { trackActivationMetrics } from "../launch/activation";

export type FinalizeResult = "success" | "failed" | "blocked" | "cancelled";

export interface FinalizeRunOptions {
  errorMessage?: string;
  taskStatus?: string;
  usageAccumulator?: import("../usage/accumulator").RunUsageAccumulator;
}

const RESULT_TO_STATUS: Record<FinalizeResult, string> = {
  success: "Completed",
  failed: "Failed",
  blocked: "Blocked",
  cancelled: "Cancelled",
};

/** Recoverable failures: retry/backoff or fallback can eventually succeed. */
function isRecoverableFailure(errorMessage: string | null, errorCodePatterns: string[]): boolean {
  const msg = (errorMessage ?? "").toLowerCase();
  const recoverable = [
    "rate_limit",
    "rate limited",
    "selector_missing",
    "navigation_failed",
    "timeout",
    "degraded",
    "needs_user",
    "captcha",
    "login",
  ];
  if (recoverable.some((r) => msg.includes(r))) return true;
  return errorCodePatterns.some((c) => msg.includes(c.toLowerCase()));
}

/**
 * Single terminal path for run completion. Never throws; logs and returns on error.
 * - Enforces verify gating: result cannot be success unless a verify node has outputParams.verified === true.
 * - On cancelled, marks pending nodes as skipped.
 * - Updates TaskRun, Task, OutcomeRun, MonitorRun, metrics, DomainHealth, and Monitor (until_resolved).
 */
export async function finalizeRun(
  prisma: PrismaClient,
  runId: string,
  result: FinalizeResult,
  summary: string,
  opts: FinalizeRunOptions = {}
): Promise<void> {
  try {
    const run = await prisma.taskRun.findUnique({
      where: { id: runId },
      select: { taskId: true },
    });
    if (!run) {
      logger.warn({ runId }, "finalizeRun: run not found");
      return;
    }
    const taskId = run.taskId;

    let effectiveResult = result;
    let effectiveSummary = summary;
    let effectiveErrorMessage = opts.errorMessage;

    // Verify gating: success only if at least one verify node has verified === true
    // Dual verification: high-impact goals require >= 2 distinct strategies
    if (result === "success") {
      const verifyNodes = await prisma.node.findMany({
        where: { taskRunId: runId, type: "verify", status: "completed" },
        select: { type: true, inputParams: true, outputParams: true },
      });
      const hasVerified =
        verifyNodes.length > 0 &&
        verifyNodes.some(
          (n) =>
            n.outputParams &&
            typeof n.outputParams === "object" &&
            (n.outputParams as { verified?: boolean }).verified === true
        );
      if (!hasVerified) {
        effectiveResult = "failed";
        effectiveSummary = "No verified completion";
        effectiveErrorMessage = "No verified completion";
      } else {
        const rows: VerifyNodeRow[] = verifyNodes.map((n) => ({
          type: n.type,
          tool: (n.inputParams as { tool?: string })?.tool,
          inputParams: n.inputParams,
          outputParams: n.outputParams,
        }));
        const passing = countPassingStrategies(rows);
        const required = await getAdjustedRequiredStrategiesForTask(prisma, taskId).catch(() => 1);
        if (passing < required) {
          effectiveResult = "failed";
          effectiveSummary = `Insufficient verification (${passing}/${required} strategies).`;
          effectiveErrorMessage = effectiveSummary;
        }
      }
    }

    const taskStatus = opts.taskStatus ?? RESULT_TO_STATUS[effectiveResult];

    // On cancelled, skip all pending nodes
    if (effectiveResult === "cancelled") {
      await prisma.node
        .updateMany({
          where: { taskRunId: runId, status: "pending" },
          data: { status: "skipped", endedAt: new Date(), outputSummary: "Run cancelled" },
        })
        .catch((e) => logger.warn({ err: e, runId }, "finalizeRun: skip pending failed"));
    }

    await prisma.taskRun
      .updateMany({
        where: { id: runId },
        data: {
          result: effectiveResult,
          endedAt: new Date(),
          errorMessage: effectiveErrorMessage ?? null,
        },
      })
      .catch((e) => logger.warn({ err: e, runId }, "finalizeRun: TaskRun update failed"));

    await prisma.task
      .updateMany({
        where: { id: taskId },
        data: { status: taskStatus, resultSummary: effectiveSummary },
      })
      .catch((e) => logger.warn({ err: e, taskId }, "finalizeRun: Task update failed"));

    await recordRunMetricsAndUpdateHealth(prisma, runId).catch((e) =>
      logger.warn({ err: e, taskId, runId }, "finalizeRun: recordRunMetricsAndUpdateHealth failed")
    );

    await prisma.monitorRun
      .updateMany({
        where: { taskId },
        data: { endedAt: new Date(), result: effectiveResult, summary: effectiveSummary },
      })
      .catch((e) => logger.warn({ err: e, taskId }, "finalizeRun: MonitorRun update failed"));

    await prisma.outcomeRun
      .updateMany({
        where: { taskId },
        data: { result: effectiveResult },
      })
      .catch((e) => logger.warn({ err: e, taskId }, "finalizeRun: OutcomeRun update failed"));

    const taskForMonitor = await prisma.task.findUnique({
      where: { id: taskId },
      select: { monitorId: true, createdById: true },
    });
    if (taskForMonitor?.monitorId) {
      const monitor = await prisma.monitor.findUnique({
        where: { id: taskForMonitor.monitorId },
        select: { mode: true },
      });
      if (monitor?.mode === "until_resolved") {
        if (effectiveResult === "success") {
          await prisma.monitor
            .update({
              where: { id: taskForMonitor.monitorId },
              data: { enabled: false, status: "resolved" },
            })
            .catch((e) => logger.warn({ err: e }, "finalizeRun: Monitor resolved update failed"));
        } else if (effectiveResult === "blocked") {
          await prisma.monitor
            .update({
              where: { id: taskForMonitor.monitorId },
              data: { status: "needs_user" },
            })
            .catch((e) => logger.warn({ err: e }, "finalizeRun: Monitor needs_user update failed"));
        } else if (effectiveResult === "failed") {
          await prisma.monitor
            .update({
              where: { id: taskForMonitor.monitorId },
              data: { status: "degraded" },
            })
            .catch((e) => logger.warn({ err: e }, "finalizeRun: Monitor degraded update failed"));
        }
      }
    }

    const verified = effectiveResult === "success";
    await prisma.responsibilityRun
      .updateMany({
        where: { taskId },
        data: {
          endedAt: new Date(),
          result: effectiveResult,
          verified,
          summary: effectiveSummary,
        },
      })
      .catch((e) => logger.warn({ err: e, taskId }, "finalizeRun: ResponsibilityRun update failed"));

    const respRun = await prisma.responsibilityRun.findFirst({
      where: { taskId },
      select: { responsibilityId: true },
    });

    // Create RunInsight: telemetry for operational intelligence (ONLY in finalizeRun)
    const runRow = await prisma.taskRun.findUnique({
      where: { id: runId },
      select: { startedAt: true, endedAt: true, errorMessage: true },
    }).catch(() => null);
    const taskRow = await prisma.task.findUnique({
      where: { id: taskId },
      select: { primaryDomain: true, intent: true },
    }).catch(() => null);
    const allNodes = await prisma.node.findMany({
      where: { taskRunId: runId },
      select: {
        errorCode: true,
        inputParams: true,
        outputParams: true,
        type: true,
        status: true,
      },
    }).catch(() => []);
    const verifyNodesForInsight = allNodes.filter((n) => n.type === "verify" && n.status === "completed");
    const verifyRows: VerifyNodeRow[] = verifyNodesForInsight.map((n) => ({
      type: n.type,
      tool: (n.inputParams as { tool?: string })?.tool,
      inputParams: n.inputParams,
      outputParams: n.outputParams,
    }));
    const verifyStrategyCount = countPassingStrategies(verifyRows);
    const repairAttempts = allNodes.filter((n) => {
      const params = n.inputParams as { repairAttempts?: number } | null;
      return params && typeof params.repairAttempts === "number" && params.repairAttempts > 0;
    }).length;
    const fallbackUsed = allNodes.some((n) => {
      const params = n.inputParams as { fallbackOf?: string } | null;
      return params && params.fallbackOf;
    });
    const blockedReason = effectiveResult === "blocked"
      ? (runRow?.errorMessage ?? allNodes.find((n) => n.errorCode)?.errorCode ?? "needs_you")
      : null;
    const durationMs = runRow?.startedAt && runRow?.endedAt
      ? Math.max(0, runRow.endedAt.getTime() - runRow.startedAt.getTime())
      : null;
    const goalType = inferGoalTypeFromIntent(taskRow?.intent ?? null);

    const insightDomain = taskRow?.primaryDomain ?? null;
    await prisma.runInsight
      .create({
        data: {
          taskId,
          runId,
          responsibilityId: respRun?.responsibilityId ?? null,
          domain: insightDomain,
          goalType,
          result: effectiveResult,
          blockedReason,
          verifyStrategyCount,
          repairAttempts,
          fallbackUsed,
          durationMs,
        },
      })
      .catch((e) => logger.warn({ err: e, runId }, "finalizeRun: RunInsight creation failed"));

    // Recompute domain reliability after RunInsight creation
    if (insightDomain) {
      await recomputeDomainReliability(prisma, insightDomain).catch((e) =>
        logger.warn({ err: e, domain: insightDomain }, "finalizeRun: recomputeDomainReliability failed")
      );
    }

    // Flush usage events and calculate cost
    const userId = taskForMonitor?.createdById ?? "";
    if (userId) {
      await flushUsageEvents(prisma, userId, runId, taskId, opts.usageAccumulator, respRun?.responsibilityId ?? null).catch((e) =>
        logger.warn({ err: e, runId }, "finalizeRun: flushUsageEvents failed")
      );
      let reliabilityPenalty = 0;
      if (insightDomain) {
        const { getDomainReliabilityTier } = await import("../reliability/domainReliability");
        const tier = await getDomainReliabilityTier(prisma, insightDomain).catch(() => "good" as const);
        reliabilityPenalty = tier === "unstable" ? 100 : tier === "degraded" ? 50 : 0;
      }
      await calculateExecutionCost(prisma, runId, opts.usageAccumulator, durationMs, reliabilityPenalty).catch((e) =>
        logger.warn({ err: e, runId }, "finalizeRun: calculateExecutionCost failed")
      );
    }

    // Record outcome value (only on verified success)
    if (effectiveResult === "success" && verified && taskRow?.intent && userId) {
      const valueEstimate = estimateOutcomeValue(taskRow.intent, effectiveSummary, goalType);
      if (valueEstimate) {
        await recordOutcomeValue(prisma, userId, taskId, valueEstimate, respRun?.responsibilityId ?? null).catch((e) =>
          logger.warn({ err: e, runId }, "finalizeRun: recordOutcomeValue failed")
        );
      }
    }

    // Update Responsibility status based on run result
    let wasRecovered = false;
    let isAutopilotSuccess = false;
    if (respRun) {
      type RespStatus = "active" | "needs_you" | "paused" | "satisfied" | "error";
      let newStatus: RespStatus | null = null;
      if (effectiveResult === "blocked") {
        newStatus = "needs_you";
      } else if (effectiveResult === "cancelled") {
        newStatus = "paused";
      } else if (effectiveResult === "success" && verified) {
        const responsibility = await prisma.responsibility.findUnique({
          where: { id: respRun.responsibilityId },
          select: { scheduleType: true, status: true },
        }).catch(() => null);
        wasRecovered = responsibility?.status === "needs_you";
        isAutopilotSuccess = !!taskForMonitor?.monitorId;
        newStatus = responsibility?.scheduleType === "until_resolved" ? "satisfied" : "active";
      } else if (effectiveResult === "failed") {
        const errorCodes = allNodes.map((n) => n.errorCode ?? "").filter(Boolean);
        const recoverable = isRecoverableFailure(runRow?.errorMessage ?? null, errorCodes);
        newStatus = recoverable ? "active" : "error";
      }
      if (newStatus) {
        await prisma.responsibility
          .update({
            where: { id: respRun.responsibilityId },
            data: { status: newStatus },
          })
          .catch((e) => logger.warn({ err: e }, "finalizeRun: Responsibility status update failed"));

        // Create notification for responsibility run
        if (userId && (effectiveResult === "success" || effectiveResult === "blocked")) {
          const responsibility = await prisma.responsibility.findUnique({
            where: { id: respRun.responsibilityId },
            select: { name: true },
          }).catch(() => null);
          if (responsibility) {
            await createResponsibilityNotification(
              prisma,
              userId,
              responsibility.name,
              effectiveResult === "success" ? "success" : "blocked",
              wasRecovered
            ).catch((e) => logger.warn({ err: e }, "finalizeRun: createResponsibilityNotification failed"));
          }
        }
      }
    }

    // Track activation metrics
    if (userId && effectiveResult === "success" && verified) {
      await trackActivationMetrics(prisma, userId, {
        firstSuccess: true,
        firstBlockedRecovery: wasRecovered,
        firstAutopilotSuccess: !!taskForMonitor?.monitorId,
      }).catch((e) => logger.warn({ err: e }, "finalizeRun: trackActivationMetrics failed"));
    }
  } catch (e) {
    logger.error({ err: e, runId }, "finalizeRun: unexpected error");
  }
}
