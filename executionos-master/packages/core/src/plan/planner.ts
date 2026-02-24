import { planSchema, type Plan, type StepPlan } from "./planSchemas";

const FLOW_B_KEYWORDS = [
  "book",
  "meeting",
  "meetings",
  "replies",
  "gmail",
  "email",
  "positive",
  "call",
  "calls",
  "schedule",
  "calendar",
];

function isFlowBIntent(intent: string): boolean {
  const lower = intent.toLowerCase();
  return FLOW_B_KEYWORDS.some((k) => lower.includes(k));
}

function createFlowBPlan(intent: string): Plan {
  const steps: StepPlan[] = [
    {
      id: "step-1-search",
      type: "gmail_search",
      title: "Search Gmail for recent replies",
      input: { query: "newer_than:7d", maxResults: 20 },
      costCredits: 1,
    },
    {
      id: "step-2-verify-positive",
      type: "verify",
      title: "Filter for positive intent replies",
      input: {
        keywords: ["yes", "sounds good", "interested", "book", "call", "when", "available", "let's", "sure"],
      },
      costCredits: 0,
    },
    {
      id: "step-3-calendar-or-email",
      type: "calendar_create",
      title: "Create calendar event or propose times",
      input: { fallbackToEmail: true },
      costCredits: 2,
    },
    {
      id: "step-4-verify-done",
      type: "verify",
      title: "Confirm event created or email sent",
      input: {},
      costCredits: 0,
    },
  ];

  return {
    objective: intent,
    requiredConnections: ["google"],
    steps,
    verification: [
      { description: "Event created or confirmation email sent", type: "event_created" },
      { description: "Or email sent proposing times", type: "email_sent" },
    ],
    risk: {
      score: 50,
      reasons: ["gmail_send and calendar_create may require approval for external recipients"],
      requiresApproval: true,
    },
  };
}

function createUnsupportedPlan(intent: string): Plan {
  return {
    objective: intent,
    requiredConnections: [],
    steps: [],
    verification: [],
    risk: { score: 0, reasons: ["unsupported in MVP"], requiresApproval: false },
  };
}

/**
 * Deterministic planner. Returns a Plan validated by Zod.
 * Flow B: "book meetings from replies" → gmail_search → verify → calendar_create / gmail_send → verify.
 */
export function createPlanFromIntent(intent: string): Plan {
  const trimmed = intent.trim();
  const plan = isFlowBIntent(trimmed) ? createFlowBPlan(trimmed) : createUnsupportedPlan(trimmed);
  return planSchema.parse(plan);
}
