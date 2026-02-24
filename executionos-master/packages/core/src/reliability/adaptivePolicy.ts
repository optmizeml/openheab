/**
 * Adaptive Execution Policy: adjust behavior based on domain reliability tier.
 * Consumed by retry logic, verification requirements, and monitor scheduling.
 */
import type { PrismaClient } from "@prisma/client";
import { getDomainReliabilityTier, type ReliabilityTier } from "./domainReliability";
import { getRequiredStrategyCount, inferGoalTypeFromIntent } from "../verify/strategies";

/**
 * Get retry delay multiplier based on reliability tier.
 * good: 1x (normal)
 * degraded: 2x (slower retries)
 * unstable: 4x (minimal retries, faster human assist escalation)
 */
export function getRetryDelayMultiplier(tier: ReliabilityTier): number {
  switch (tier) {
    case "good":
      return 1;
    case "degraded":
      return 2;
    case "unstable":
      return 4;
  }
}

/**
 * Get required verification strategies for a goal type, adjusted by domain reliability.
 * unstable domains require +1 strategy (e.g., COMMERCE 2 → 3).
 */
export function getAdjustedRequiredStrategies(
  goalType: string,
  tier: ReliabilityTier
): number {
  const base = getRequiredStrategyCount(goalType);
  return tier === "unstable" ? base + 1 : base;
}

/**
 * Get adjusted interval for monitor scheduling based on reliability tier.
 * good: unchanged
 * degraded: 2× interval
 * unstable: 4× interval
 */
export function getAdjustedMonitorInterval(
  baseIntervalSec: number,
  tier: ReliabilityTier
): number {
  switch (tier) {
    case "good":
      return baseIntervalSec;
    case "degraded":
      return baseIntervalSec * 2;
    case "unstable":
      return baseIntervalSec * 4;
  }
}

/**
 * Get required verification strategies for a task, considering domain reliability.
 */
export async function getAdjustedRequiredStrategiesForTask(
  prisma: PrismaClient,
  taskId: string
): Promise<number> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { intent: true, primaryDomain: true },
  });
  if (!task) return 1;

  const tier = await getDomainReliabilityTier(prisma, task.primaryDomain ?? "");
  const goalType = inferGoalTypeFromIntent(task.intent);

  return getAdjustedRequiredStrategies(goalType, tier);
}

/**
 * Check if domain should escalate to human assist faster (unstable tier).
 */
export async function shouldEscalateToHumanFaster(
  prisma: PrismaClient,
  domain: string
): Promise<boolean> {
  const tier = await getDomainReliabilityTier(prisma, domain);
  return tier === "unstable";
}
