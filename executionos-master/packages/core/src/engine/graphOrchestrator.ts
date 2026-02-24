import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { taskGraphSchema, type TaskGraphDef } from "../graph/schemas";
import { finalizeRun } from "./finalizeRun";

/** Stable JSON stringify for idempotency (sorted keys). */
function stableStringify(obj: unknown): string {
  if (obj === null) return "null";
  if (typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(stableStringify).join(",") + "]";
  const keys = Object.keys(obj as object).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify((obj as Record<string, unknown>)[k])).join(",") + "}";
}

function computeIdempotencyKey(runId: string, nodeId: string, toolName: string, inputParams: object): string {
  return createHash("sha256").update(runId + nodeId + toolName + stableStringify(inputParams)).digest("hex");
}

export interface CreateGraphResult {
  taskGraphId: string;
  version: number;
}

export interface CreateRunFromGraphResult {
  taskRunId: string;
  nodeIds: string[]; // Node table ids (cuid) in dependency order
}

/**
 * Persist a compiled task graph for a task.
 */
export async function createTaskGraph(
  prisma: PrismaClient,
  taskId: string,
  graph: TaskGraphDef
): Promise<CreateGraphResult> {
  const parsed = taskGraphSchema.parse(graph);
  const latest = await prisma.taskGraph.findFirst({
    where: { taskId },
    orderBy: { version: "desc" },
  });
  const version = (latest?.version ?? 0) + 1;
  const taskGraph = await prisma.taskGraph.create({
    data: {
      taskId,
      version,
      graphJson: parsed as object,
    },
  });
  return { taskGraphId: taskGraph.id, version };
}

/**
 * Create a TaskRun and Node rows from a TaskGraph. Nodes start as pending.
 * Contract: When the task already has an active or blocked run (same runId resume), we refuse to create a new run unless newRunAllowed.
 */
export async function createRunFromGraph(
  prisma: PrismaClient,
  taskId: string,
  taskGraphId: string,
  opts?: { newRunAllowed?: boolean }
): Promise<CreateRunFromGraphResult> {
  const newRunAllowed = opts?.newRunAllowed === true;
  if (!newRunAllowed) {
    const existingActive = await prisma.taskRun.findFirst({
      where: {
        taskId,
        endedAt: null,
        result: { in: [null, "blocked"] },
      },
      select: { id: true },
    });
    if (existingActive) {
      throw new Error(
        "Task has an active or blocked run; resume that run instead of creating a new one (same runId contract)"
      );
    }
  }

  const graphRecord = await prisma.taskGraph.findFirst({
    where: { id: taskGraphId, taskId },
  });
  if (!graphRecord) throw new Error("TaskGraph not found");
  const graph = graphRecord.graphJson as TaskGraphDef;
  const parsed = taskGraphSchema.parse(graph);

  const taskRun = await prisma.taskRun.create({
    data: {
      taskId,
      taskGraphId,
    },
  });

  const nodeIdToRecordId = new Map<string, string>();
  for (let i = 0; i < parsed.nodes.length; i++) {
    const n = parsed.nodes[i]!;
    const inputParams = {
      ...(n.input ?? {}),
      tool: n.tool ?? "noop",
      toolInput: n.toolInput ?? {},
      ...(n.onFailure?.length ? { onFailure: n.onFailure } : {}),
      ...(n.fallbackOf ? { fallbackOf: n.fallbackOf } : {}),
    } as object;
    const toolName = (n.tool ?? "noop") as string;
    const skipIdempotency = n.type === "ask_user" || n.type === "human_approval" || n.type === "confirm_commit";
    const idempotencyKey = skipIdempotency ? undefined : computeIdempotencyKey(taskRun.id, n.id, toolName, inputParams);
    const node = await prisma.node.create({
      data: {
        taskRunId: taskRun.id,
        nodeId: n.id,
        type: n.type,
        status: "pending",
        orderIndex: i,
        dependsOn: (n.dependsOn ?? []) as object,
        inputParams,
        idempotencyKey: idempotencyKey ?? undefined,
      },
    });
    nodeIdToRecordId.set(n.id, node.id);
  }

  const nodeIds = Array.from(nodeIdToRecordId.values());
  return { taskRunId: taskRun.id, nodeIds };
}

/**
 * Return Node table ids that are runnable: status pending and all dependsOn nodes completed.
 */
export async function getRunnableNodeIds(
  prisma: PrismaClient,
  taskRunId: string
): Promise<string[]> {
  const nodes = await prisma.node.findMany({
    where: { taskRunId, status: "pending" },
  });
  const completedNodeIds = new Set(
    (
      await prisma.node.findMany({
        where: { taskRunId, status: "completed" },
        select: { nodeId: true },
      })
    ).map((n) => n.nodeId)
  );

  const runnable: string[] = [];
  for (const node of nodes) {
    const deps = (node.dependsOn as string[] | null) ?? [];
    const allSatisfied = deps.every((id) => completedNodeIds.has(id));
    if (allSatisfied) runnable.push(node.id);
  }
  return runnable;
}

/**
 * Mark run (and task) as failed when no runnable nodes remain and no verify node has succeeded.
 * Used after a node failure when fallback was not activated.
 */
export async function maybeFailRunIfNoProgress(
  prisma: PrismaClient,
  taskId: string,
  taskRunId: string
): Promise<void> {
  const [pending, running, verifyNodes] = await Promise.all([
    prisma.node.count({ where: { taskRunId, status: "pending" } }),
    prisma.node.count({ where: { taskRunId, status: "running" } }),
    prisma.node.findMany({
      where: { taskRunId, type: "verify", status: "completed" },
      select: { outputParams: true },
    }),
  ]);
  if (pending > 0 || running > 0) return;
  const hasVerified =
    verifyNodes.length === 0 ||
    verifyNodes.some(
      (n) =>
        n.outputParams &&
        typeof n.outputParams === "object" &&
        (n.outputParams as { verified?: boolean }).verified === true
    );
  if (!hasVerified) {
    await finalizeRun(prisma, taskRunId, "failed", "No runnable nodes; no verification achieved", {
      errorMessage: "No runnable nodes; no verification achieved",
      taskStatus: "Failed",
    });
  }
}
