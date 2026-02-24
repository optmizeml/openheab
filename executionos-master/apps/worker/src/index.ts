/**
 * ExecutionOS Worker — BullMQ job processor.
 * Handles legacy steps and graph Nodes via Tool Bus; monitor scheduler (tick + run).
 */
import { Worker } from "bullmq";
import { logger, registerTool } from "@executionos/core";
import { registerBrowserTools } from "@executionos/browser";
import { registerConnectorTools } from "./connectorTools.js";
import type { TaskJobPayload, MonitorJobPayload } from "./queue.js";
import { isNodeJob } from "./queue.js";
import { processStep } from "./processStep.js";
import { processNode } from "./processNode.js";
import { processMonitorJob, getTickRepeatOptions } from "./monitorWorker.js";
import { TASK_QUEUE_NAME, MONITOR_QUEUE_NAME, monitorQueue, connection } from "./queue.js";

registerBrowserTools(registerTool);
registerConnectorTools(registerTool);

async function processJob(payload: TaskJobPayload): Promise<void> {
  if (isNodeJob(payload)) {
    await processNode(payload);
  } else {
    await processStep(payload);
  }
}

const worker = new Worker<TaskJobPayload>(
  TASK_QUEUE_NAME,
  async (job) => {
    await processJob(job.data as TaskJobPayload);
  },
  {
    connection,
    concurrency: 2,
  }
);

const monitorWorker = new Worker<MonitorJobPayload>(
  MONITOR_QUEUE_NAME,
  async (job) => {
    await processMonitorJob(job.data as { type?: string; monitorId?: string });
  },
  {
    connection,
    concurrency: 1,
  }
);

monitorQueue.add("tick", { type: "tick" }, { repeat: getTickRepeatOptions() }).catch((e) => {
  logger.warn({ err: e }, "Monitor tick repeatable job add failed");
});

worker.on("completed", (job) => logger.info({ jobId: job.id }, "Job completed"));
worker.on("failed", (job, err) =>
  logger.error({ jobId: job?.id, err }, "Job failed")
);
monitorWorker.on("failed", (job, err) =>
  logger.error({ jobId: job?.id, queue: "monitor", err }, "Monitor job failed")
);

logger.info("Worker started");
process.on("SIGTERM", () => {
  worker.close();
  monitorWorker.close();
});
