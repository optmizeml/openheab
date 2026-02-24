import type { TaskGraphDef } from "../graph/schemas";

export type GoalType =
  | "RESEARCH"
  | "FORM"
  | "COMMUNICATION"
  | "SCHEDULING"
  | "COMMERCE"
  | "SUPPORT"
  | "CONTENT"
  | "FINANCE_OPS"
  | "LEAD_GEN"
  | "AUTH_LOGIN";

export interface CompilerContext {
  userId: string;
  orgId?: string;
  region?: string;
  /** Default currency for budget extraction (GBP/USD/EUR). */
  regionCurrency?: "GBP" | "USD" | "EUR";
  policyProfile?: {
    maxSpendPerTask?: number;
    maxEmailsPerDay?: number;
    approvedDomains?: string[];
    autoApproveLowRisk?: boolean;
  };
  connections?: { provider: string; status: string }[];
  browserAvailable?: boolean;
}

export interface ClassifierResult {
  goalType: GoalType;
  domains: string[];
  requiresBrowser: boolean;
  requiresGoogle: boolean;
}

export interface IntentCompilerInput {
  intent: string;
  ctx: CompilerContext;
}

export interface IntentCompilerOutput {
  graph: TaskGraphDef;
  goalType: GoalType;
  domains: string[];
  /** Extracted intent parameters (brand, domain, urgency, etc.). */
  params?: { goalType: GoalType; domainHint?: string; brandHint?: string; accountEmailHint?: string; [k: string]: unknown };
}
