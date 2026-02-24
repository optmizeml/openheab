/**
 * Notification system for autopilot feedback loop.
 */
import type { PrismaClient } from "@prisma/client";
import { logger } from "../logger";

export type NotificationType = "success" | "blocked" | "recovered" | "summary";

/**
 * Create notification for responsibility run result.
 */
export async function createResponsibilityNotification(
  prisma: PrismaClient,
  userId: string,
  responsibilityName: string,
  result: "success" | "blocked" | "failed",
  wasRecovered: boolean = false
): Promise<void> {
  let type: NotificationType;
  let message: string;

  if (result === "success") {
    if (wasRecovered) {
      type = "recovered";
      message = `Recovered and completed: ${responsibilityName}`;
    } else {
      type = "success";
      message = `Handled automatically: ${responsibilityName}`;
    }
  } else if (result === "blocked") {
    type = "blocked";
    message = `Needs you: ${responsibilityName}`;
  } else {
    return; // Don't notify on failures
  }

  try {
    await prisma.userNotification.create({
      data: {
        userId,
        type,
        message,
      },
    });
  } catch (e) {
    logger.warn({ err: e, userId }, "createResponsibilityNotification failed");
  }
}

/**
 * Create daily summary notification.
 */
export async function createDailySummaryNotification(
  prisma: PrismaClient,
  userId: string,
  tasksHandled: number,
  timeSavedHours: number,
  valueGenerated: number
): Promise<void> {
  const message = `Today ExecutionOS handled ${tasksHandled} task${tasksHandled !== 1 ? "s" : ""}, saved ~${timeSavedHours.toFixed(1)}h, generated ~$${valueGenerated.toFixed(2)} value.`;

  try {
    await prisma.userNotification.create({
      data: {
        userId,
        type: "summary",
        message,
      },
    });
  } catch (e) {
    logger.warn({ err: e, userId }, "createDailySummaryNotification failed");
  }
}
