/**
 * Plan Enforcement: check limits before starting runs.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";

export interface PlanLimits {
  executionBudget: number; // milliseconds per month
  monitorLimit: number | null; // null = unlimited
  maxResponsibilities: number | null; // null = unlimited
  maxDomains: number | null; // null = unlimited
}

export interface PlanCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Get user's current plan limits.
 */
export async function getUserPlanLimits(
  prisma: PrismaClient,
  userId: string
): Promise<PlanLimits | null> {
  try {
    const userPlan = await prisma.userPlan.findUnique({
      where: { userId },
      include: { plan: true },
    });
    if (!userPlan) return null;
    return {
      executionBudget: userPlan.plan.executionBudget,
      monitorLimit: userPlan.plan.monitorLimit,
      maxResponsibilities: userPlan.plan.maxResponsibilities,
      maxDomains: userPlan.plan.maxDomains,
    };
  } catch {
    return null;
  }
}

/**
 * Check if user can start a new run (execution budget).
 */
export async function canStartRun(
  prisma: PrismaClient,
  userId: string
): Promise<PlanCheckResult> {
  const limits = await getUserPlanLimits(prisma, userId);
  if (!limits) {
    // No plan assigned: allow (default free tier behavior)
    return { allowed: true };
  }

  // Check execution budget within current window
  const userPlan = await prisma.userPlan.findUnique({
    where: { userId },
  });
  if (!userPlan) return { allowed: true };

  const windowStart = userPlan.usageWindowStart;
  const windowEnd = userPlan.usageWindowEnd;
  const now = new Date();
  if (now > windowEnd) {
    // Window expired: allow (new window will be created)
    return { allowed: true };
  }

  const usageMs = await prisma.usageEvent.aggregate({
    where: {
      userId: userId,
      type: "execution_time_ms",
      createdAt: { gte: windowStart, lte: windowEnd },
    },
    _sum: { quantity: true },
  });

  const usedMs = usageMs._sum.quantity ?? 0;
  if (usedMs >= limits.executionBudget) {
    return {
      allowed: false,
      reason: "Usage limit reached for current plan",
    };
  }

  return { allowed: true };
}

/**
 * Check if user can create a new responsibility.
 */
export async function canCreateResponsibility(
  prisma: PrismaClient,
  userId: string
): Promise<PlanCheckResult> {
  const limits = await getUserPlanLimits(prisma, userId);
  if (!limits || limits.maxResponsibilities === null) {
    return { allowed: true };
  }

  const count = await prisma.responsibility.count({
    where: { userId, status: { not: "satisfied" } },
  });

  if (count >= limits.maxResponsibilities) {
    return {
      allowed: false,
      reason: `Maximum ${limits.maxResponsibilities} responsibilities allowed on current plan`,
    };
  }

  return { allowed: true };
}

/**
 * Check if user can create a new monitor.
 */
export async function canCreateMonitor(
  prisma: PrismaClient,
  userId: string
): Promise<PlanCheckResult> {
  const limits = await getUserPlanLimits(prisma, userId);
  if (!limits || limits.monitorLimit === null) {
    return { allowed: true };
  }

  const count = await prisma.monitor.count({
    where: { userId, enabled: true },
  });

  if (count >= limits.monitorLimit) {
    return {
      allowed: false,
      reason: `Maximum ${limits.monitorLimit} monitors allowed on current plan`,
    };
  }

  return { allowed: true };
}
