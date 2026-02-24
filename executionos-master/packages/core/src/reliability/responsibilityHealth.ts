/**
 * Responsibility Health: computed health status from RunInsight data.
 * healthy → last run success
 * watching → recent failures but recoverable
 * needs_attention → repeated blocked
 * failing → repeated unrecoverable failures
 */
import type { PrismaClient } from "@prisma/client";

export type ResponsibilityHealth = "healthy" | "watching" | "needs_attention" | "failing";

/**
 * Compute responsibility health from last N RunInsight entries.
 */
export async function computeResponsibilityHealth(
  prisma: PrismaClient,
  responsibilityId: string,
  lookbackRuns: number = 5
): Promise<ResponsibilityHealth> {
  const insights = await prisma.runInsight.findMany({
    where: { responsibilityId },
    orderBy: { createdAt: "desc" },
    take: lookbackRuns,
    select: {
      result: true,
      blockedReason: true,
    },
  });

  if (insights.length === 0) return "healthy";

  const last = insights[0];
  if (last?.result === "success") return "healthy";

  const blocked = insights.filter((i) => i.result === "blocked").length;
  const failed = insights.filter((i) => i.result === "failed").length;
  const cancelled = insights.filter((i) => i.result === "cancelled").length;

  if (blocked >= 2) return "needs_attention";
  if (failed >= 2 && blocked === 0) return "failing";
  if (failed >= 1 || blocked >= 1 || cancelled >= 1) return "watching";

  return "healthy";
}

/**
 * Get health for multiple responsibilities.
 */
export async function getResponsibilityHealthMap(
  prisma: PrismaClient,
  responsibilityIds: string[]
): Promise<Map<string, ResponsibilityHealth>> {
  const map = new Map<string, ResponsibilityHealth>();
  for (const id of responsibilityIds) {
    const health = await computeResponsibilityHealth(prisma, id);
    map.set(id, health);
  }
  return map;
}
