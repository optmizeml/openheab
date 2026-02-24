import { Queue } from "bullmq";
import { Redis } from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
export const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

export const TASK_QUEUE_NAME = "executionos-task-steps";
export const MONITOR_QUEUE_NAME = "executionos-monitors";

export interface TaskStepJobPayload {
  taskId: string;
  stepId: string;
  runId: string;
  userId: string;
  type: string;
  input?: Record<string, unknown>;
}

/** Graph runner: run a single Node via Tool Bus */
export interface TaskNodeJobPayload {
  taskId: string;
  runId: string;
  nodeId: string; // Node table id (cuid)
  userId: string;
}

export type TaskJobPayload = TaskStepJobPayload | TaskNodeJobPayload;

export function isNodeJob(p: TaskJobPayload): p is TaskNodeJobPayload {
  return "nodeId" in p && !("stepId" in p);
}

export const taskStepQueue = new Queue(TASK_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: { count: 500 },
  },
});

export interface MonitorRunJobPayload {
  monitorId: string;
}

export type MonitorJobPayload = { type: "tick" } | MonitorRunJobPayload;

export const monitorQueue = new Queue<MonitorJobPayload>(MONITOR_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    attempts: 2,
    removeOnComplete: { count: 200 },
  },
});
