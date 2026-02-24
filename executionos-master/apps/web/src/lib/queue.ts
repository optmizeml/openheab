import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { getRunnableNodeIds, createPrismaClient } from "@executionos/core";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

export const TASK_STEP_QUEUE_NAME = "executionos-task-steps";

export const taskStepQueue = new Queue(TASK_STEP_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
  },
});

export interface TaskStepJobPayload {
  taskId: string;
  stepId: string;
  runId: string;
  userId: string;
  type: string;
  input?: Record<string, unknown>;
}

export interface TaskNodeJobPayload {
  taskId: string;
  runId: string;
  nodeId: string;
  userId: string;
}

export async function enqueueStep(payload: TaskStepJobPayload): Promise<void> {
  await taskStepQueue.add("step", payload);
}

export async function enqueueNode(payload: TaskNodeJobPayload): Promise<void> {
  await taskStepQueue.add("node", payload, { jobId: `node-${payload.runId}-${payload.nodeId}` });
}

export async function enqueueRunnableNodes(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  runId: string,
  taskId: string,
  userId: string
): Promise<void> {
  const runnable = await getRunnableNodeIds(prisma, runId);
  for (const nodeId of runnable) {
    await enqueueNode({ taskId, runId, nodeId, userId });
  }
}
