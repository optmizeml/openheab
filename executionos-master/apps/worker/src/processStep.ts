import { createPrismaClient, logger, stepRequiresApproval } from "@executionos/core";
import type { StepPlan } from "@executionos/core";
import {
  searchMessages,
  sendEmail,
  createEvent,
  type GmailMessageSummary,
} from "@executionos/connectors";
import { taskStepQueue, type TaskStepJobPayload } from "./queue.js";

const POSITIVE_KEYWORDS = [
  "yes",
  "sounds good",
  "interested",
  "book",
  "call",
  "when",
  "available",
  "let's",
  "sure",
];

function hasPositiveIntent(snippet: string): boolean {
  const lower = snippet.toLowerCase();
  return POSITIVE_KEYWORDS.some((k) => lower.includes(k));
}

export async function processStep(payload: TaskStepJobPayload): Promise<void> {
  const prisma = createPrismaClient();
  const { taskId, stepId, runId, userId, type, input } = payload;

  const step = await prisma.step.findFirst({
    where: { id: stepId, taskId },
    include: { task: true },
  });
  if (!step) {
    logger.warn({ taskId, stepId }, "Step not found");
    return;
  }

  await prisma.step.update({
    where: { id: stepId },
    data: { status: "running", startedAt: new Date() },
  });

  try {
    if (type === "gmail_search") {
      const query = (input?.query as string) ?? "newer_than:7d";
      const maxResults = (input?.maxResults as number) ?? 20;
      const messages = await searchMessages(prisma, userId, query, maxResults);
      await prisma.evidence.create({
        data: {
          stepId,
          type: "log",
          uri: "gmail-search-results",
          metadata: {
            messageIds: messages.map((m: GmailMessageSummary) => m.id),
            count: messages.length,
            snippets: messages.map((m: GmailMessageSummary) => ({ id: m.id, snippet: m.snippet, from: m.from, subject: m.subject })),
          },
        },
      });
      await prisma.step.update({
        where: { id: stepId },
        data: {
          status: "completed",
          endedAt: new Date(),
          outputSummary: `Found ${messages.length} messages`,
        },
      });
      await enqueueNext(prisma, payload);
      return;
    }

    if (type === "verify") {
      const prevSteps = await prisma.step.findMany({
        where: { taskId, orderIndex: { lt: step.orderIndex } },
        orderBy: { orderIndex: "desc" },
        include: { evidence: true },
      });
      let foundPositive = false;
      for (const s of prevSteps) {
        for (const e of s.evidence) {
          const meta = e.metadata as { snippets?: { snippet?: string }[] } | null;
          const snippets = meta?.snippets ?? [];
          for (const snip of snippets) {
            if (snip.snippet && hasPositiveIntent(snip.snippet)) {
              foundPositive = true;
              break;
            }
          }
        }
      }
      if (!foundPositive) {
        await prisma.task.update({
          where: { id: taskId },
          data: { status: "Completed", resultSummary: "No positive replies found" },
        });
        await prisma.step.update({
          where: { id: stepId },
          data: { status: "completed", endedAt: new Date(), outputSummary: "No positive replies" },
        });
        return;
      }
      await prisma.evidence.create({
        data: {
          stepId,
          type: "log",
          uri: "verify-positive",
          metadata: { positiveFound: true },
        },
      });
      await prisma.step.update({
        where: { id: stepId },
        data: { status: "completed", endedAt: new Date(), outputSummary: "Positive intent found" },
      });
      await enqueueNext(prisma, payload);
      return;
    }

    if (type === "gmail_send") {
      const to = input?.to as string | undefined;
      const subject = (input?.subject as string) ?? "Meeting follow-up";
      const body = (input?.body as string) ?? "Would you like to schedule a call?";
      const recipientCount = to ? 1 : 0;
      const stepPlan: StepPlan = {
        id: stepId,
        type: "gmail_send",
        title: step.outputSummary ?? "Send email",
        input: input ?? {},
        costCredits: 0,
      };
      if (stepRequiresApproval(stepPlan, { recipientCount: recipientCount || 2 })) {
        const approval = await prisma.approvalRequest.findFirst({
          where: { taskId, stepId },
        });
        if (approval?.status === "pending") {
          await prisma.step.update({
            where: { id: stepId },
            data: { status: "blocked", outputSummary: "Awaiting approval" },
          });
          return;
        }
        if (approval?.status !== "approved") {
          await prisma.approvalRequest.create({
            data: {
              taskId,
              stepId,
              reason: "Send email to recipient(s). Approval required.",
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
              status: "pending",
            },
          });
          await prisma.step.update({
            where: { id: stepId },
            data: { status: "blocked", outputSummary: "Awaiting approval" },
          });
          return;
        }
      }
      if (!to) {
        await prisma.step.update({
          where: { id: stepId },
          data: { status: "failed", endedAt: new Date(), outputSummary: "Missing recipient" },
        });
        await failTask(prisma, taskId, "Missing recipient");
        return;
      }
      const messageId = await sendEmail(prisma, userId, to, subject, body);
      await prisma.evidence.create({
        data: {
          stepId,
          type: "email",
          uri: `gmail://message/${messageId}`,
          metadata: { messageId },
        },
      });
      await prisma.step.update({
        where: { id: stepId },
        data: { status: "completed", endedAt: new Date(), outputSummary: `Sent to ${to}` },
      });
      await enqueueNext(prisma, payload);
      return;
    }

    if (type === "calendar_create") {
      const summary = (input?.summary as string) ?? "Follow-up call";
      const start = (input?.start as string) ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const end = (input?.end as string) ?? new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();
      const attendees = (input?.attendees as { email: string }[]) ?? [];
      const stepPlan: StepPlan = {
        id: stepId,
        type: "calendar_create",
        title: step.outputSummary ?? "Create event",
        input: input ?? {},
        costCredits: 0,
      };
      if (stepRequiresApproval(stepPlan, { hasExternalAttendees: attendees.length > 0 })) {
        const approval = await prisma.approvalRequest.findFirst({
          where: { taskId, stepId },
        });
        if (approval?.status === "pending") {
          await prisma.step.update({
            where: { id: stepId },
            data: { status: "blocked", outputSummary: "Awaiting approval" },
          });
          return;
        }
        if (approval?.status !== "approved") {
          await prisma.approvalRequest.create({
            data: {
              taskId,
              stepId,
              reason: "Create calendar event with external attendees. Approval required.",
              expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
              status: "pending",
            },
          });
          await prisma.step.update({
            where: { id: stepId },
            data: { status: "blocked", outputSummary: "Awaiting approval" },
          });
          return;
        }
      }
      const eventId = await createEvent(prisma, userId, {
        summary,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
        attendees: attendees.length > 0 ? attendees : undefined,
      });
      await prisma.evidence.create({
        data: {
          stepId,
          type: "txn",
          uri: `calendar://event/${eventId}`,
          metadata: { eventId },
        },
      });
      await prisma.step.update({
        where: { id: stepId },
        data: { status: "completed", endedAt: new Date(), outputSummary: `Event created: ${eventId}` },
      });
      await enqueueNext(prisma, payload);
      return;
    }

    await prisma.step.update({
      where: { id: stepId },
      data: { status: "failed", endedAt: new Date(), outputSummary: `Unknown step type: ${type}` },
    });
    await failTask(prisma, taskId, `Unknown step type: ${type}`);
  } catch (err) {
    logger.error({ err, taskId, stepId }, "Step execution failed");
    await prisma.step.update({
      where: { id: stepId },
      data: {
        status: "failed",
        endedAt: new Date(),
        outputSummary: err instanceof Error ? err.message : "Execution error",
      },
    });
    await failTask(prisma, taskId, err instanceof Error ? err.message : "Execution error");
  }
}

async function enqueueNext(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  payload: TaskStepJobPayload
): Promise<void> {
  const { taskId, runId, userId } = payload;
  const current = await prisma.step.findFirst({
    where: { id: payload.stepId, taskId },
  });
  if (!current) return;
  const next = await prisma.step.findFirst({
    where: { taskId, runId, orderIndex: { gt: current.orderIndex } },
    orderBy: { orderIndex: "asc" },
  });
  if (!next) {
    await prisma.taskRun.updateMany({
      where: { id: runId },
      data: { endedAt: new Date(), result: "success" },
    });
    await prisma.task.update({
      where: { id: taskId },
      data: { status: "Completed", resultSummary: "All steps completed" },
    });
    return;
  }
  await taskStepQueue.add("step", {
    taskId,
    stepId: next.id,
    runId,
    userId,
    type: next.type,
    input: (next.inputParams as Record<string, unknown>) ?? {},
  });
}

async function failTask(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  taskId: string,
  message: string
): Promise<void> {
  await prisma.task.update({
    where: { id: taskId },
    data: { status: "Failed", resultSummary: message },
  });
}
