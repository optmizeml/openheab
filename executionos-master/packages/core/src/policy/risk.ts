import type { Plan, StepPlan } from "../plan/planSchemas";

export interface RiskAssessment {
  requiresApproval: boolean;
  reasons: string[];
  score: number;
}

const GMAIL_SEND_RISK = 30;
const CALENDAR_WITH_ATTENDEES_RISK = 40;
const RECIPIENTS_GT_ONE_RISK = 50;

/**
 * Assess plan risk. Used to decide if we need an ApprovalRequest before running risky steps.
 */
export function assessPlanRisk(plan: Plan): RiskAssessment {
  let score = plan.risk.score;
  const reasons: string[] = [...plan.risk.reasons];

  for (const step of plan.steps) {
    if (step.type === "gmail_send") {
      score += GMAIL_SEND_RISK;
      reasons.push("gmail_send requires approval when recipients > 1 or unknown");
    }
    if (step.type === "calendar_create") {
      const input = step.input as { attendees?: string[] };
      if (input?.attendees && input.attendees.length > 0) {
        score += CALENDAR_WITH_ATTENDEES_RISK;
        reasons.push("calendar_create with external attendees requires approval");
      }
    }
  }

  const requiresApproval = plan.risk.requiresApproval || score >= 50;
  if (requiresApproval && !reasons.some((r) => r.includes("approval"))) {
    reasons.push("Risk score above threshold");
  }

  return { requiresApproval, reasons, score: Math.min(100, score) };
}

/**
 * Whether a specific step requires approval before execution.
 */
export function stepRequiresApproval(
  step: StepPlan,
  context: { recipientCount?: number; hasExternalAttendees?: boolean }
): boolean {
  if (step.type === "gmail_send") {
    return (context.recipientCount ?? 0) > 1;
  }
  if (step.type === "calendar_create") {
    return context.hasExternalAttendees === true;
  }
  return false;
}
