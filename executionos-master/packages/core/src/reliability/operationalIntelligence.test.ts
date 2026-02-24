/**
 * Tests for Operational Intelligence Layer.
 */
import { describe, it, expect, vi } from "vitest";
import {
  computeReliabilityTier,
  recomputeDomainReliability,
  getDomainReliabilityTier,
} from "./domainReliability";
import {
  getRetryDelayMultiplier,
  getAdjustedRequiredStrategies,
  getAdjustedMonitorInterval,
} from "./adaptivePolicy";
import {
  computeResponsibilityHealth,
} from "./responsibilityHealth";

describe("Domain Reliability", () => {
  it("computes good tier for high success rate and low captcha", () => {
    expect(computeReliabilityTier({ successRate24h: 0.95, captchaRate24h: 0.05 })).toBe("good");
  });

  it("computes degraded tier for medium success rate", () => {
    expect(computeReliabilityTier({ successRate24h: 0.75, captchaRate24h: 0.1 })).toBe("degraded");
  });

  it("computes unstable tier for low success rate", () => {
    expect(computeReliabilityTier({ successRate24h: 0.5, captchaRate24h: 0.2 })).toBe("unstable");
  });

  it("recomputes domain reliability from RunInsight", async () => {
    const prisma = {
      runInsight: {
        findMany: vi.fn().mockResolvedValue([
          { result: "success", blockedReason: null, repairAttempts: 0, durationMs: 1000 },
          { result: "success", blockedReason: null, repairAttempts: 0, durationMs: 2000 },
          { result: "blocked", blockedReason: "captcha", repairAttempts: 0, durationMs: null },
        ]),
      },
      domainReliability: {
        upsert: vi.fn().mockResolvedValue({}),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    await recomputeDomainReliability(prisma, "example.com");
    expect(prisma.runInsight.findMany).toHaveBeenCalled();
    expect(prisma.domainReliability.upsert).toHaveBeenCalled();
  });

  it("returns good tier by default when domain not found", async () => {
    const prisma = {
      domainReliability: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const tier = await getDomainReliabilityTier(prisma, "example.com");
    expect(tier).toBe("good");
  });
});

describe("Adaptive Policy", () => {
  it("returns 1x multiplier for good tier", () => {
    expect(getRetryDelayMultiplier("good")).toBe(1);
  });

  it("returns 2x multiplier for degraded tier", () => {
    expect(getRetryDelayMultiplier("degraded")).toBe(2);
  });

  it("returns 4x multiplier for unstable tier", () => {
    expect(getRetryDelayMultiplier("unstable")).toBe(4);
  });

  it("adds +1 verification strategy for unstable domains", () => {
    expect(getAdjustedRequiredStrategies("COMMERCE", "unstable")).toBe(3);
    expect(getAdjustedRequiredStrategies("COMMERCE", "good")).toBe(2);
    expect(getAdjustedRequiredStrategies("OTHER", "unstable")).toBe(2);
  });

  it("adjusts monitor interval by tier", () => {
    expect(getAdjustedMonitorInterval(3600, "good")).toBe(3600);
    expect(getAdjustedMonitorInterval(3600, "degraded")).toBe(7200);
    expect(getAdjustedMonitorInterval(3600, "unstable")).toBe(14400);
  });
});

describe("Responsibility Health", () => {
  it("returns healthy when last run is success", async () => {
    const prisma = {
      runInsight: {
        findMany: vi.fn().mockResolvedValue([
          { result: "success", blockedReason: null },
        ]),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const health = await computeResponsibilityHealth(prisma, "resp-1");
    expect(health).toBe("healthy");
  });

  it("returns needs_attention when 2+ blocked runs", async () => {
    const prisma = {
      runInsight: {
        findMany: vi.fn().mockResolvedValue([
          { result: "blocked", blockedReason: "captcha" },
          { result: "blocked", blockedReason: "login" },
        ]),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const health = await computeResponsibilityHealth(prisma, "resp-1");
    expect(health).toBe("needs_attention");
  });

  it("returns failing when 2+ failed runs without blocked", async () => {
    const prisma = {
      runInsight: {
        findMany: vi.fn().mockResolvedValue([
          { result: "failed", blockedReason: null },
          { result: "failed", blockedReason: null },
        ]),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const health = await computeResponsibilityHealth(prisma, "resp-1");
    expect(health).toBe("failing");
  });

  it("returns watching for single failure", async () => {
    const prisma = {
      runInsight: {
        findMany: vi.fn().mockResolvedValue([
          { result: "failed", blockedReason: null },
        ]),
      },
    } as unknown as import("@prisma/client").PrismaClient;
    const health = await computeResponsibilityHealth(prisma, "resp-1");
    expect(health).toBe("watching");
  });
});
