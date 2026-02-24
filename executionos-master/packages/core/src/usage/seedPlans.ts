/**
 * Seed default plans.
 */
import type { PrismaClient } from "@prisma/client";

export async function seedPlans(prisma: PrismaClient): Promise<void> {
  const plans = [
    {
      name: "Free",
      executionBudget: 2 * 60 * 60 * 1000, // 2 hours/month in ms
      monitorLimit: 3,
      maxResponsibilities: 5,
      maxDomains: 5,
      priorityTier: "standard",
    },
    {
      name: "Pro",
      executionBudget: 20 * 60 * 60 * 1000, // 20 hours/month in ms
      monitorLimit: 20,
      maxResponsibilities: 50,
      maxDomains: 20,
      priorityTier: "priority",
    },
    {
      name: "Business",
      executionBudget: 200 * 60 * 60 * 1000, // 200 hours/month in ms
      monitorLimit: null, // unlimited
      maxResponsibilities: null, // unlimited
      maxDomains: null, // unlimited
      priorityTier: "premium",
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { name: plan.name },
      create: plan,
      update: plan,
    });
  }
}
