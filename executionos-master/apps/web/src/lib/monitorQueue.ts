import { Queue } from "bullmq";
import { Redis } from "ioredis";

const MONITOR_QUEUE_NAME = "executionos-monitors";
let queue: Queue<{ type?: string; monitorId?: string }> | null = null;

function getConnection(): Redis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  try {
    return new Redis(url, { maxRetriesPerRequest: null });
  } catch {
    return null;
  }
}

export function getMonitorQueue(): Queue<{ type?: string; monitorId?: string }> | null {
  if (queue) return queue;
  const conn = getConnection();
  if (!conn) return null;
  queue = new Queue(MONITOR_QUEUE_NAME, {
    connection: conn,
    defaultJobOptions: { attempts: 2, removeOnComplete: { count: 200 } },
  });
  return queue;
}
