/**
 * Tests for Economic Layer.
 */
import { describe, it, expect, vi } from "vitest";
import { RunUsageAccumulator } from "./accumulator";
import { estimateOutcomeValue } from "./valueEstimator";
import { flushUsageEvents, calculateExecutionCost } from "./flush";
import { canStartRun, canCreateResponsibility, canCreateMonitor } from "./planEnforcement";

describe("RunUsageAccumulator", () => {
  it("records events", () => {
    const acc = new RunUsageAccumulator();
    acc.record({ type: "browser_actions", quantity: 1, unit: "count" });
    expect(acc.getEvents()).toHaveLength(1);
  });

  it("increments counters", () => {
    const acc = new RunUsageAccumulator();
    acc.increment("browser_actions", 1);
    acc.increment("browser_actions", 2);
    const events = acc.getEvents();
    expect(events[0].quantity).toBe(3);
  });

  it("records execution time", () => {
    const acc = new RunUsageAccumulator();
    acc.recordExecutionTime(5000);
    const events = acc.getEvents();
    expect(events[0].type).toBe("execution_time_ms");
    expect(events[0].quantity).toBe(5000);
  });

  it("clears after flush", () => {
    const acc = new RunUsageAccumulator();
    acc.record({ type: "browser_actions", quantity: 1, unit: "count" });
    acc.clear();
    expect(acc.getEvents()).toHaveLength(0);
  });
});

describe("Value Estimator", () => {
  it("estimates cancel subscription value", () => {
    const estimate = estimateOutcomeValue("Cancel Netflix subscription", "Cancelled $15.99/month", null);
    expect(estimate).not.toBeNull();
    expect(estimate?.type).toBe("cancel_subscription");
    expect(estimate?.estimatedValue).toBe(15.99);
  });

  it("uses default for cancel subscription without amount", () => {
    const estimate = estimateOutcomeValue("Cancel subscription", "Cancelled", null);
    expect(estimate).not.toBeNull();
    expect(estimate?.estimatedValue).toBe(10);
    expect(estimate?.confidence).toBe(0.5);
  });

  it("estimates recovered payment", () => {
    const estimate = estimateOutcomeValue("Recover payment", "Recovered $500.00", null);
    expect(estimate).not.toBeNull();
    expect(estimate?.type).toBe("recovered_payment");
    expect(estimate?.estimatedValue).toBe(500);
  });

  it("estimates meeting booked", () => {
    const estimate = estimateOutcomeValue("Book meeting", "Meeting scheduled", null);
    expect(estimate).not.toBeNull();
    expect(estimate?.type).toBe("meeting_booked");
    expect(estimate?.estimatedValue).toBe(50);
  });

  it("returns null for unknown intent", () => {
    const estimate = estimateOutcomeValue("Random task", "Done", null);
    expect(estimate).toBeNull();
  });
});

describe("Plan Enforcement", () => {
  it("allows run when no plan assigned", async () => {
    const prisma = {
      userPlan: { findUnique: vi.fn().mockResolvedValue(null) },
      usageEvent: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { quantity: 0 } }),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const result = await canStartRun(prisma, "user-1");
    expect(result.allowed).toBe(true);
  });

  it("blocks run when execution budget exceeded", async () => {
    const prisma = {
      userPlan: {
        findUnique: vi.fn().mockResolvedValue({
          planId: "plan-1",
          usageWindowStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
          usageWindowEnd: new Date(Date.now() + 24 * 60 * 60 * 1000),
          plan: {
            executionBudget: 2 * 60 * 60 * 1000, // 2 hours limit
            monitorLimit: 3,
            maxResponsibilities: 5,
            maxDomains: 5,
          },
        }),
      },
      usageEvent: {
        aggregate: vi.fn().mockResolvedValue({
          _sum: { quantity: 3 * 60 * 60 * 1000 }, // 3 hours used
        }),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const result = await canStartRun(prisma, "user-1");
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("Usage limit");
  });
});

describe("Execution Cost", () => {
  it("calculates cost from usage events", async () => {
    const acc = new RunUsageAccumulator();
    acc.recordExecutionTime(5000);
    acc.increment("browser_actions", 3);
    acc.increment("verifications_run", 2);

    const prisma = {
      executionCost: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    } as unknown as import("@prisma/client").PrismaClient;

    await calculateExecutionCost(prisma, "run-1", acc, 5000, 0);
    expect(prisma.executionCost.upsert).toHaveBeenCalled();
    const call = (prisma.executionCost.upsert as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.create.totalCostUnits).toBe(5000 + 3 * 5 + 2 * 2); // 5000 + 15 + 4 = 5019
  });
});
