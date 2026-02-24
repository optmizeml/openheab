/**
 * Contract: Connect complete / retry flows resume the SAME runId; no new TaskRun.
 */
import { describe, it, expect, vi } from "vitest";
import { createRunFromGraph } from "./graphOrchestrator";

describe("Same runId resume contract", () => {
  it("createRunFromGraph refuses to create new run when task has active blocked run", async () => {
    const prisma = {
      taskRun: {
        findFirst: vi.fn().mockResolvedValueOnce({ id: "existing-run-id" }),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    await expect(
      createRunFromGraph(prisma, "task-1", "graph-1")
    ).rejects.toThrow("Task has an active or blocked run");
  });

  it("createRunFromGraph allows new run when task has no active/blocked run", async () => {
    const taskRunCreate = vi.fn().mockResolvedValue({ id: "new-run-id" });
    const nodeCreate = vi.fn().mockResolvedValue({ id: "node-1" });
    const graphFindFirst = vi.fn().mockResolvedValue({
      id: "graph-1",
      taskId: "task-1",
      graphJson: {
        nodes: [{ id: "n1", type: "browse", tool: "browse.navigate", dependsOn: [] }],
        edges: [],
      },
    });
    const prisma = {
      taskRun: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: taskRunCreate,
      },
      taskGraph: { findFirst: graphFindFirst },
      node: { create: nodeCreate },
    } as unknown as import("@prisma/client").PrismaClient;
    const result = await createRunFromGraph(prisma, "task-1", "graph-1");
    expect(result.taskRunId).toBe("new-run-id");
    expect(taskRunCreate).toHaveBeenCalled();
  });

  it("createRunFromGraph with newRunAllowed creates run even when blocked run exists", async () => {
    const taskRunCreate = vi.fn().mockResolvedValue({ id: "new-run-id" });
    const graphFindFirst = vi.fn().mockResolvedValue({
      id: "graph-1",
      taskId: "task-1",
      graphJson: {
        nodes: [{ id: "n1", type: "browse", tool: "browse.navigate", dependsOn: [] }],
        edges: [],
      },
    });
    const prisma = {
      taskRun: {
        findFirst: vi.fn().mockResolvedValue({ id: "blocked-run" }),
        create: taskRunCreate,
      },
      taskGraph: { findFirst: graphFindFirst },
      node: { create: vi.fn().mockResolvedValue({ id: "node-1" }) },
    } as unknown as import("@prisma/client").PrismaClient;
    const result = await createRunFromGraph(prisma, "task-1", "graph-1", { newRunAllowed: true });
    expect(result.taskRunId).toBe("new-run-id");
  });
});
