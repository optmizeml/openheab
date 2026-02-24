import { describe, it, expect, vi } from "vitest";
import {
  countPassingStrategies,
  getRequiredStrategyCount,
  inferGoalTypeFromIntent,
  strategyKey,
  type VerifyNodeRow,
} from "./strategies";

describe("verification strategies", () => {
  it("infers COMMERCE for cancel/subscription intent", () => {
    expect(inferGoalTypeFromIntent("Cancel my Netflix subscription")).toBe("COMMERCE");
    expect(getRequiredStrategyCount("COMMERCE")).toBe(2);
  });

  it("infers FINANCE_OPS for invoice intent", () => {
    expect(inferGoalTypeFromIntent("Download invoice for Q1")).toBe("FINANCE_OPS");
    expect(getRequiredStrategyCount("FINANCE_OPS")).toBe(2);
  });

  it("infers OTHER for generic intent", () => {
    expect(inferGoalTypeFromIntent("Research competitors")).toBe("OTHER");
    expect(getRequiredStrategyCount("OTHER")).toBe(1);
  });

  it("strategy key is stable for same tool+input", () => {
    expect(strategyKey("verify.page_contains", { expected: "Done" })).toBe(
      strategyKey("verify.page_contains", { expected: "Done" })
    );
    expect(strategyKey("verify.page_contains", { expected: "Other" })).not.toBe(
      strategyKey("verify.page_contains", { expected: "Done" })
    );
  });

  it("countPassingStrategies counts distinct strategies only", () => {
    const nodes: VerifyNodeRow[] = [
      {
        type: "verify",
        tool: "verify.page_contains",
        inputParams: { expected: "A" },
        outputParams: { verified: true },
      },
      {
        type: "verify",
        tool: "verify.url_matches",
        inputParams: { includes: "success" },
        outputParams: { verified: true },
      },
    ];
    expect(countPassingStrategies(nodes)).toBe(2);
  });

  it("duplicate same verify does not count twice", () => {
    const nodes: VerifyNodeRow[] = [
      {
        type: "verify",
        tool: "verify.page_contains",
        inputParams: { expected: "Done" },
        outputParams: { verified: true },
      },
      {
        type: "verify",
        tool: "verify.page_contains",
        inputParams: { expected: "Done" },
        outputParams: { verified: true },
      },
    ];
    expect(countPassingStrategies(nodes)).toBe(1);
  });

  it("unverified nodes do not count", () => {
    const nodes: VerifyNodeRow[] = [
      {
        type: "verify",
        tool: "verify.page_contains",
        inputParams: {},
        outputParams: { verified: false },
      },
    ];
    expect(countPassingStrategies(nodes)).toBe(0);
  });

  it("getRequiredStrategiesForTask returns 2 for commerce intent", async () => {
    const { getRequiredStrategiesForTask } = await import("./strategies");
    const prisma = {
      task: {
        findUnique: vi.fn().mockResolvedValue({ intent: "Cancel my subscription" }),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const required = await getRequiredStrategiesForTask(prisma, "task-1");
    expect(required).toBe(2);
  });
});
