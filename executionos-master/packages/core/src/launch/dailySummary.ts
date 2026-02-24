/**
 * Daily Summary Generator: create daily summary notifications.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";
import { createDailySummaryNotification } from "./notifications";

/**
 * Generate and send daily summary for a user.
 */
export async function generateDailySummary(
  prisma: PrismaClient,
  userId: string
): Promise<void> {
  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // Check if summary already sent today
    const existingSummary = await prisma.userNotification.findFirst({
      where: {
        userId,
        type: "summary",
        createdAt: { gte: todayStart },
      },
    });
    if (existingSummary) return; // Already sent

    // Count tasks handled
    const tasksHandled = await prisma.responsibilityRun.count({
      where: {
        responsibility: { userId },
        result: "success",
        verified: true,
        endedAt: { gte: todayStart },
      },
    });

    // Calculate time saved (from support_ticket outcome values)
    const timeSavedHours = await prisma.outcomeValue.aggregate({
      where: {
        userId,
        type: "support_ticket",
        createdAt: { gte: todayStart },
      },
      _sum: { estimatedValue: true },
    }).then((r) => (r._sum.estimatedValue ?? 0) / 20); // $20/hour default

    // Calculate value generated
    const valueGenerated = await prisma.outcomeValue.aggregate({
      where: {
        userId,
        createdAt: { gte: todayStart },
      },
      _sum: { estimatedValue: true },
    }).then((r) => r._sum.estimatedValue ?? 0);

    if (tasksHandled > 0 || valueGenerated > 0) {
      await createDailySummaryNotification(prisma, userId, tasksHandled, timeSavedHours, valueGenerated);
    }
  } catch (e) {
    logger.warn({ err: e, userId }, "generateDailySummary failed");
  }
}
