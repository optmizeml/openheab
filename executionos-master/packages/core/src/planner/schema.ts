import { z } from "zod";

export const stepTypeSchema = z.enum([
  "research",
  "communicate",
  "transaction",
  "browse",
  "verify",
]);

export const planStepSchema = z.object({
  id: z.string().optional(),
  type: stepTypeSchema,
  description: z.string(),
  requiredCapability: z.string().optional(),
  params: z.record(z.unknown()).optional(),
});

export const planSchema = z.object({
  objective: z.string(),
  constraints: z.array(z.string()).optional(),
  requiredCapabilities: z.array(z.string()).optional(),
  steps: z.array(planStepSchema),
  verificationCriteria: z.string(),
  riskScore: z.number().min(0).max(100).optional(),
  requiredConfirmations: z.array(z.string()).optional(),
});

export type Plan = z.infer<typeof planSchema>;
export type PlanStep = z.infer<typeof planStepSchema>;
