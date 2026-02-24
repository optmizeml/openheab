/**
 * Weekly Report Generator: create weekly summary notifications.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";
import { createDailySummaryNotification } from "../launch/notifications";

/**
 * Generate and send weekly summary for a user.
 */
export async function generateWeeklySummary(
  prisma: PrismaClient,
  userId: string
): Promise<void> {
  try {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 7);
    weekStart.setHours(0, 0, 0, 0);

    // Check if summary already sent this week
    const existingSummary = await prisma.userNotification.findFirst({
      where: {
        userId,
        type: "summary",
        message: { contains: "This week" },
        createdAt: { gte: weekStart },
      },
    });
    if (existingSummary) return; // Already sent

    // Count actions handled
    const actionsHandled = await prisma.responsibilityRun.count({
      where: {
        responsibility: { userId },
        result: "success",
        verified: true,
        endedAt: { gte: weekStart },
      },
    });

    // Calculate value prevented (from outcome values)
    const valuePrevented = await prisma.outcomeValue.aggregate({
      where: {
        userId,
        createdAt: { gte: weekStart },
      },
      _sum: { estimatedValue: true },
    }).then((r) => r._sum.estimatedValue ?? 0);

    if (actionsHandled > 0 || valuePrevented > 0) {
      const message = `This week ExecutionOS prevented $${valuePrevented.toFixed(2)} in wasted spend and handled ${actionsHandled} action${actionsHandled !== 1 ? "s" : ""} automatically.`;

      await prisma.userNotification.create({
        data: {
          userId,
          type: "summary",
          message,
        },
      });
    }
  } catch (e) {
    logger.warn({ err: e, userId }, "generateWeeklySummary failed");
  }
}
