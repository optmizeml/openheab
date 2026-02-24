/**
 * Activation Metrics: track first value moments.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";

export interface ActivationEvent {
  firstSuccess?: boolean;
  firstBlockedRecovery?: boolean;
  firstAutopilotSuccess?: boolean;
}

/**
 * Track activation metrics (first success, recovery, autopilot success).
 */
export async function trackActivationMetrics(
  prisma: PrismaClient,
  userId: string,
  events: ActivationEvent
): Promise<void> {
  try {
    const existing = await prisma.activationMetric.findUnique({
      where: { userId },
    });

    const updates: {
      firstSuccessAt?: Date;
      firstBlockedRecoveryAt?: Date;
      firstAutopilotSuccessAt?: Date;
    } = {};

    if (events.firstSuccess && !existing?.firstSuccessAt) {
      updates.firstSuccessAt = new Date();
    }
    if (events.firstBlockedRecovery && !existing?.firstBlockedRecoveryAt) {
      updates.firstBlockedRecoveryAt = new Date();
    }
    if (events.firstAutopilotSuccess && !existing?.firstAutopilotSuccessAt) {
      updates.firstAutopilotSuccessAt = new Date();
    }

    if (Object.keys(updates).length > 0) {
      if (existing) {
        await prisma.activationMetric.update({
          where: { userId },
          data: updates,
        });
      } else {
        await prisma.activationMetric.create({
          data: {
            userId,
            ...updates,
          },
        });
      }
    }
  } catch (e) {
    logger.warn({ err: e, userId }, "trackActivationMetrics failed");
  }
}
