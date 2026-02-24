/**
 * Flush usage events and calculate execution cost in finalizeRun.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";
import type { RunUsageAccumulator, UsageEventData } from "./accumulator";

/**
 * Flush accumulated usage events to database.
 */
export async function flushUsageEvents(
  prisma: PrismaClient,
  userId: string,
  runId: string,
  taskId: string,
  accumulator: RunUsageAccumulator | undefined,
  responsibilityId?: string | null
): Promise<void> {
  if (!accumulator) return;
  const events = accumulator.getEvents();
  if (events.length === 0) return;

  try {
    // Get or create billing account for user
    const billingAccount = await prisma.billingAccount.findUnique({
      where: { userId },
    }).catch(() => null);
    if (!billingAccount) {
      // Create default billing account if missing
      const account = await prisma.billingAccount.create({
        data: { userId },
      });
      await prisma.usageEvent.createMany({
        data: events.map((e) => ({
          billingAccountId: account.id,
          userId,
          runId,
          taskId,
          refTaskId: taskId,
          refRunId: runId,
          responsibilityId: responsibilityId ?? null,
          type: e.type,
          quantity: e.quantity,
          unit: e.unit ?? "count",
          metadata: e.metadata ?? null,
        })),
      });
    } else {
      await prisma.usageEvent.createMany({
        data: events.map((e) => ({
          billingAccountId: billingAccount.id,
          userId,
          runId,
          taskId,
          refTaskId: taskId,
          refRunId: runId,
          responsibilityId: responsibilityId ?? null,
          type: e.type,
          quantity: e.quantity,
          unit: e.unit ?? "count",
          metadata: e.metadata ?? null,
        })),
      });
    }
    accumulator.clear();
  } catch (e) {
    logger.warn({ err: e, runId }, "flushUsageEvents failed");
  }
}

/**
 * Calculate execution cost from usage events and store.
 */
export async function calculateExecutionCost(
  prisma: PrismaClient,
  runId: string,
  accumulator: RunUsageAccumulator | undefined,
  durationMs: number | null,
  reliabilityPenalty: number = 0
): Promise<void> {
  if (!accumulator) return;
  const events = accumulator.getEvents();

  let executionTimeMs = durationMs ?? 0;
  let browserActions = 0;
  let verifications = 0;

  for (const e of events) {
    if (e.type === "execution_time_ms") {
      executionTimeMs = Math.max(executionTimeMs, e.quantity);
    } else if (e.type === "browser_actions") {
      browserActions += e.quantity;
    } else if (e.type === "verifications_run") {
      verifications += e.quantity;
    }
  }

  const browserTimeMs = browserActions * 1000; // Estimate 1s per browser action
  const totalCostUnits = executionTimeMs + browserActions * 5 + verifications * 2 + reliabilityPenalty;

  try {
    await prisma.executionCost.upsert({
      where: { runId },
      create: {
        runId,
        estimatedComputeMs: executionTimeMs,
        browserTimeMs,
        reliabilityPenalty,
        totalCostUnits,
      },
      update: {
        estimatedComputeMs: executionTimeMs,
        browserTimeMs,
        reliabilityPenalty,
        totalCostUnits,
      },
    });
  } catch (e) {
    logger.warn({ err: e, runId }, "calculateExecutionCost failed");
  }
}
