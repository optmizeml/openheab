/**
 * Outcome catalog: business product modules (revenue recovery, lead conversion, etc.).
 * Browser-first; no user API keys. Each module defines intents, verification, and policy hints.
 */
export interface OutcomeModule {
  id: string;
  name: string;
  description: string;
  exampleIntents: string[];
  goalTypes: string[];
  verificationHints: string[];
  defaultPolicy: {
    evidenceLevel: "minimal" | "standard" | "full";
    approvals: boolean;
  };
}

export const OUTCOME_MODULES: OutcomeModule[] = [
  {
    id: "revenue_recovery",
    name: "Revenue Recovery",
    description: "Chase payments, recover overdue invoices, and confirm cancellations/refunds.",
    exampleIntents: [
      "Chase overdue invoice for Acme Corp",
      "Recover unpaid invoices from last month",
      "Confirm refund status for order #123",
    ],
    goalTypes: ["FINANCE_OPS", "COMMERCE"],
    verificationHints: ["invoice downloaded", "payment confirmed", "refund status"],
    defaultPolicy: { evidenceLevel: "full", approvals: true },
  },
  {
    id: "lead_conversion",
    name: "Lead Conversion",
    description: "Follow up on leads, book meetings from replies, and enrich prospects.",
    exampleIntents: [
      "Book meetings from email replies this week",
      "Follow up on leads from the form",
      "Enrich leads and send first outreach",
    ],
    goalTypes: ["LEAD_GEN", "COMMUNICATION", "SCHEDULING"],
    verificationHints: ["meeting booked", "reply sent", "lead updated"],
    defaultPolicy: { evidenceLevel: "standard", approvals: true },
  },
  {
    id: "ops_handling",
    name: "Ops Handling",
    description: "Handle support tickets, process orders, and manage routine ops.",
    exampleIntents: [
      "Check support inbox and respond to open tickets",
      "Process pending orders and update status",
      "Sync inventory and update listings",
    ],
    goalTypes: ["SUPPORT", "COMMERCE", "COMMUNICATION"],
    verificationHints: ["ticket replied", "order updated", "listing synced"],
    defaultPolicy: { evidenceLevel: "standard", approvals: false },
  },
  {
    id: "customer_success",
    name: "Customer Success",
    description: "Onboard customers, check health, and drive adoption.",
    exampleIntents: [
      "Send onboarding checklist to new signups",
      "Check in with at-risk accounts",
      "Collect feedback from last quarter",
    ],
    goalTypes: ["COMMUNICATION", "SUPPORT"],
    verificationHints: ["email sent", "response received", "feedback logged"],
    defaultPolicy: { evidenceLevel: "standard", approvals: false },
  },
  {
    id: "scheduling",
    name: "Scheduling",
    description: "Book and manage meetings, sync calendars, and send invites.",
    exampleIntents: [
      "Book meetings from calendar link replies",
      "Reschedule this week's calls",
      "Send meeting invites for next sprint",
    ],
    goalTypes: ["SCHEDULING", "COMMUNICATION"],
    verificationHints: ["event created", "invite sent", "calendar synced"],
    defaultPolicy: { evidenceLevel: "standard", approvals: true },
  },
  {
    id: "fulfillment",
    name: "Fulfillment",
    description: "Download invoices, export reports, and complete routine paperwork.",
    exampleIntents: [
      "Download all invoices for Q1",
      "Export monthly report and send to finance",
      "Submit expense forms for approval",
    ],
    goalTypes: ["FINANCE_OPS", "CONTENT", "FORM"],
    verificationHints: ["file downloaded", "report sent", "form submitted"],
    defaultPolicy: { evidenceLevel: "full", approvals: true },
  },
];

export function getOutcomeById(id: string): OutcomeModule | undefined {
  return OUTCOME_MODULES.find((m) => m.id === id);
}
