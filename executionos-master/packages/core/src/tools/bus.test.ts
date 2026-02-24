import { describe, it, expect, vi } from "vitest";
import { executeTool } from "./bus";

vi.mock("./registry", () => ({
  getTool: vi.fn(() => ({
    name: "noop",
    inputSchema: { safeParse: (x: unknown) => ({ success: true, data: x }) },
    execute: vi.fn().mockResolvedValue({ output: {} }),
  })),
}));

describe("executeTool idempotency", () => {
  it("returns stored output without re-running when idempotencyKey matches completed ToolCall", async () => {
    const create = vi.fn();
    const findFirst = vi.fn().mockResolvedValue({
      id: "toolcall-existing",
      outputRedactedJson: { ok: true, cached: true },
    });
    const prisma = {
      toolCall: {
        findFirst,
        create,
        update: vi.fn().mockResolvedValue({}),
      },
      evidence: { create: vi.fn().mockResolvedValue({}) },
    };

    const ctx = {
      prisma: prisma as unknown as import("@prisma/client").PrismaClient,
      userId: "u1",
      taskId: "t1",
      runId: "r1",
      nodeId: "n1",
      idempotencyKey: "key-abc",
    };

    const result = await executeTool(ctx, "noop", {});

    expect(result).toEqual({
      output: { ok: true, cached: true },
      evidence: [],
      toolCallId: "toolcall-existing",
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: {
        nodeId: "n1",
        toolName: "noop",
        idempotencyKey: "key-abc",
        status: "completed",
      },
      select: { id: true, outputRedactedJson: true },
    });
    expect(create).not.toHaveBeenCalled();
  });
});
