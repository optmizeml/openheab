/**
 * Domain Reliability: aggregated metrics per domain for adaptive execution policy.
 * Recomputes whenever a RunInsight is inserted.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";

export type ReliabilityTier = "good" | "degraded" | "unstable";

export interface DomainReliabilityMetrics {
  successRate24h: number;
  blockRate24h: number;
  captchaRate24h: number;
  repairRate24h: number;
  avgDurationMs: number;
  reliabilityTier: ReliabilityTier;
}

/**
 * Compute reliability tier from metrics.
 */
export function computeReliabilityTier(metrics: {
  successRate24h: number;
  captchaRate24h: number;
}): ReliabilityTier {
  if (metrics.successRate24h >= 0.9 && metrics.captchaRate24h < 0.1) {
    return "good";
  }
  if (metrics.successRate24h >= 0.7) {
    return "degraded";
  }
  return "unstable";
}

/**
 * Recompute DomainReliability for a domain from RunInsight data (last 24h).
 */
export async function recomputeDomainReliability(
  prisma: PrismaClient,
  domain: string
): Promise<void> {
  if (!domain) return;
  try {
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const insights = await prisma.runInsight.findMany({
      where: {
        domain,
        createdAt: { gte: last24h },
      },
      select: {
        result: true,
        blockedReason: true,
        repairAttempts: true,
        durationMs: true,
      },
    });

    if (insights.length === 0) {
      // No data: keep existing or default to good
      await prisma.domainReliability.upsert({
        where: { domain },
        create: {
          domain,
          successRate24h: null,
          blockRate24h: null,
          captchaRate24h: null,
          repairRate24h: null,
          avgDurationMs: null,
          reliabilityTier: "good",
        },
        update: {},
      });
      return;
    }

    const total = insights.length;
    const success = insights.filter((i) => i.result === "success").length;
    const blocked = insights.filter((i) => i.result === "blocked").length;
    const captcha = insights.filter((i) => i.blockedReason?.toLowerCase().includes("captcha")).length;
    const withRepair = insights.filter((i) => (i.repairAttempts ?? 0) > 0).length;
    const durations = insights.map((i) => i.durationMs).filter((d): d is number => d !== null && d > 0);

    const successRate24h = total > 0 ? success / total : 0;
    const blockRate24h = total > 0 ? blocked / total : 0;
    const captchaRate24h = total > 0 ? captcha / total : 0;
    const repairRate24h = total > 0 ? withRepair / total : 0;
    const avgDurationMs = durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : null;

    const reliabilityTier = computeReliabilityTier({ successRate24h, captchaRate24h });

    await prisma.domainReliability.upsert({
      where: { domain },
      create: {
        domain,
        successRate24h,
        blockRate24h,
        captchaRate24h,
        repairRate24h,
        avgDurationMs,
        reliabilityTier,
      },
      update: {
        successRate24h,
        blockRate24h,
        captchaRate24h,
        repairRate24h,
        avgDurationMs,
        reliabilityTier,
      },
    });
  } catch (e) {
    logger.warn({ err: e, domain }, "recomputeDomainReliability failed");
  }
}

/**
 * Get reliability tier for a domain (defaults to "good" if not computed).
 */
export async function getDomainReliabilityTier(
  prisma: PrismaClient,
  domain: string
): Promise<ReliabilityTier> {
  if (!domain) return "good";
  try {
    const rel = await prisma.domainReliability.findUnique({
      where: { domain },
      select: { reliabilityTier: true },
    });
    return (rel?.reliabilityTier as ReliabilityTier) ?? "good";
  } catch {
    return "good";
  }
}
