import { describe, it, expect, vi } from "vitest";
import { finalizeRun } from "./finalizeRun";

vi.mock("../reliability/metrics", () => ({
  recordRunMetricsAndUpdateHealth: vi.fn().mockResolvedValue(undefined),
}));

function createMockPrisma() {
  const taskRunUpdate = vi.fn().mockResolvedValue({ count: 1 });
  const taskUpdate = vi.fn().mockResolvedValue({ count: 1 });
  const nodeUpdateMany = vi.fn().mockResolvedValue({ count: 0 });
  const nodeFindMany = vi.fn().mockResolvedValue([]);
  const taskFindUnique = vi.fn().mockResolvedValue(null);
  const monitorRunUpdate = vi.fn().mockResolvedValue({ count: 0 });
  const outcomeRunUpdate = vi.fn().mockResolvedValue({ count: 0 });
  const monitorFindUnique = vi.fn().mockResolvedValue(null);
  const monitorUpdate = vi.fn().mockResolvedValue({});
  const responsibilityRunFindFirst = vi.fn().mockResolvedValue(null);
  const responsibilityRunUpdateMany = vi.fn().mockResolvedValue({ count: 0 });
  const responsibilityFindUnique = vi.fn().mockResolvedValue(null);
  const responsibilityUpdate = vi.fn().mockResolvedValue({});

  const prisma = {
    taskRun: {
      findUnique: vi.fn().mockResolvedValue({ taskId: "task-1" }),
      updateMany: taskRunUpdate,
    },
    task: {
      updateMany: taskUpdate,
      findUnique: taskFindUnique,
    },
    node: {
      findMany: nodeFindMany,
      updateMany: nodeUpdateMany,
    },
    monitorRun: { updateMany: monitorRunUpdate },
    outcomeRun: { updateMany: outcomeRunUpdate },
    monitor: { findUnique: monitorFindUnique, update: monitorUpdate },
    responsibilityRun: {
      findFirst: responsibilityRunFindFirst,
      updateMany: responsibilityRunUpdateMany,
    },
    responsibility: {
      findUnique: responsibilityFindUnique,
      update: responsibilityUpdate,
    },
  };

  return {
    prisma: prisma as unknown as import("@prisma/client").PrismaClient,
    spies: {
      taskRunUpdate,
      taskUpdate,
      nodeUpdateMany,
      nodeFindMany,
      taskFindUnique,
      monitorRunUpdate,
      outcomeRunUpdate,
      monitorUpdate,
    },
  };
}

describe("finalizeRun", () => {
  it("sets TaskRun and Task to failed when result is failed", async () => {
    const { prisma, spies } = createMockPrisma();
    await finalizeRun(prisma, "run-1", "failed", "No progress", {
      errorMessage: "No runnable nodes",
      taskStatus: "Failed",
    });
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({
        result: "failed",
        errorMessage: "No runnable nodes",
      }),
    });
    expect(spies.taskUpdate).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: { status: "Failed", resultSummary: "No progress" },
    });
  });

  it("sets TaskRun and Task to blocked when result is blocked", async () => {
    const { prisma, spies } = createMockPrisma();
    await finalizeRun(prisma, "run-1", "blocked", "Solve captcha", {
      errorMessage: "Captcha required",
      taskStatus: "Blocked",
    });
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({ result: "blocked", errorMessage: "Captcha required" }),
    });
    expect(spies.taskUpdate).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: { status: "Blocked", resultSummary: "Solve captcha" },
    });
  });

  it("downgrades success to failed when no verify node has verified=true", async () => {
    const { prisma, spies } = createMockPrisma();
    (prisma.node.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { outputParams: { verified: false } },
    ]);
    await finalizeRun(prisma, "run-1", "success", "All done");
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({
        result: "failed",
        errorMessage: "No verified completion",
      }),
    });
    expect(spies.taskUpdate).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: { status: "Failed", resultSummary: "No verified completion" },
    });
  });

  it("allows success when a verify node has verified=true and strategy count meets required", async () => {
    const { prisma, spies } = createMockPrisma();
    (prisma.node.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { type: "verify", inputParams: { tool: "verify.page_contains" }, outputParams: { verified: true } },
    ]);
    await finalizeRun(prisma, "run-1", "success", "All done");
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({ result: "success" }),
    });
    expect(spies.taskUpdate).toHaveBeenCalledWith({
      where: { id: "task-1" },
      data: { status: "Completed", resultSummary: "All done" },
    });
  });

  it("marks pending nodes as skipped when result is cancelled", async () => {
    const { prisma, spies } = createMockPrisma();
    await finalizeRun(prisma, "run-1", "cancelled", "User cancelled", {
      errorMessage: "User denied",
      taskStatus: "Cancelled",
    });
    expect(spies.nodeUpdateMany).toHaveBeenCalledWith({
      where: { taskRunId: "run-1", status: "pending" },
      data: expect.objectContaining({ status: "skipped" }),
    });
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({ result: "cancelled" }),
    });
  });

  it("does not throw when run is not found", async () => {
    const { prisma } = createMockPrisma();
    (prisma.taskRun.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    await expect(finalizeRun(prisma, "run-missing", "failed", "Summary")).resolves.toBeUndefined();
  });

  it("downgrades to failed when COMMERCE intent has only one passing strategy", async () => {
    const { prisma, spies } = createMockPrisma();
    (prisma.node.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
      { type: "verify", inputParams: { tool: "verify.page_contains" }, outputParams: { verified: true } },
    ]);
    (prisma.task.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({ intent: "Cancel my subscription" });
    await finalizeRun(prisma, "run-1", "success", "Done");
    expect(spies.taskRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: expect.objectContaining({
        result: "failed",
        errorMessage: "Insufficient verification (1/2 strategies).",
      }),
    });
  });
});
