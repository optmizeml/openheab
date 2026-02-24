import { z } from "zod";

export const stepPlanTypeSchema = z.enum([
  "gmail_search",
  "gmail_send",
  "calendar_create",
  "verify",
]);

export const stepPlanSchema = z.object({
  id: z.string(),
  type: stepPlanTypeSchema,
  title: z.string(),
  input: z.record(z.unknown()).default({}),
  costCredits: z.number().min(0).default(0),
});

export const verificationCheckSchema = z.object({
  description: z.string(),
  type: z.enum(["event_created", "email_sent", "no_positive_replies"]).optional(),
});

export const planRiskSchema = z.object({
  score: z.number().min(0).max(100),
  reasons: z.array(z.string()),
  requiresApproval: z.boolean(),
});

export const planSchema = z.object({
  objective: z.string(),
  requiredConnections: z.array(z.literal("google")),
  steps: z.array(stepPlanSchema),
  verification: z.array(verificationCheckSchema),
  risk: planRiskSchema,
});

export type StepPlan = z.infer<typeof stepPlanSchema>;
export type Plan = z.infer<typeof planSchema>;
export type PlanRisk = z.infer<typeof planRiskSchema>;
