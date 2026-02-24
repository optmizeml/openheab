/**
 * Outcome Presets: wrappers around responsibilities for different modes.
 */
export type PrimaryMode = "money_guardian" | "inbox_operator" | "life_admin";

export interface OutcomePreset {
  id: string;
  name: string;
  intent: string;
  description: string;
  scheduleType: "interval" | "until_resolved" | "manual";
  intervalSec?: number;
}

export const MONEY_GUARDIAN_PRESETS: OutcomePreset[] = [
  {
    id: "cancel_unused_subscriptions",
    name: "Cancel unused subscriptions",
    intent: "Cancel unused subscriptions",
    description: "Automatically cancel subscriptions you're not using",
    scheduleType: "interval",
    intervalSec: 7 * 24 * 60 * 60, // weekly
  },
  {
    id: "watch_duplicate_charges",
    name: "Watch duplicate charges",
    intent: "Watch for duplicate charges",
    description: "Monitor for duplicate or suspicious charges",
    scheduleType: "interval",
    intervalSec: 24 * 60 * 60, // daily
  },
  {
    id: "recover_failed_refunds",
    name: "Recover failed refunds",
    intent: "Recover failed refunds",
    description: "Track refund requests until completed",
    scheduleType: "until_resolved",
  },
  {
    id: "download_invoices_monthly",
    name: "Download invoices monthly",
    intent: "Download invoices monthly",
    description: "Automatically download invoices every month",
    scheduleType: "interval",
    intervalSec: 30 * 24 * 60 * 60, // monthly
  },
];

export const INBOX_OPERATOR_PRESETS: OutcomePreset[] = [
  {
    id: "book_meetings_from_replies",
    name: "Book meetings from replies",
    intent: "Book meetings from email replies",
    description: "Automatically schedule meetings from email responses",
    scheduleType: "interval",
    intervalSec: 60 * 60, // hourly
  },
  {
    id: "follow_up_leads",
    name: "Follow up leads",
    intent: "Follow up on leads",
    description: "Track and follow up on lead emails",
    scheduleType: "interval",
    intervalSec: 24 * 60 * 60, // daily
  },
  {
    id: "organize_support_emails",
    name: "Organize support emails",
    intent: "Organize support emails",
    description: "Categorize and prioritize support requests",
    scheduleType: "interval",
    intervalSec: 60 * 60, // hourly
  },
];

export const LIFE_ADMIN_PRESETS: OutcomePreset[] = [
  {
    id: "handle_account_issues",
    name: "Handle account issues",
    intent: "Handle account issues",
    description: "Resolve account problems automatically",
    scheduleType: "until_resolved",
  },
  {
    id: "track_deliveries",
    name: "Track deliveries",
    intent: "Track delivery status",
    description: "Monitor delivery status until received",
    scheduleType: "until_resolved",
  },
  {
    id: "manage_bookings",
    name: "Manage bookings",
    intent: "Manage bookings",
    description: "Handle booking confirmations and changes",
    scheduleType: "interval",
    intervalSec: 24 * 60 * 60, // daily
  },
];

export function getPresetsForMode(mode: PrimaryMode): OutcomePreset[] {
  switch (mode) {
    case "money_guardian":
      return MONEY_GUARDIAN_PRESETS;
    case "inbox_operator":
      return INBOX_OPERATOR_PRESETS;
    case "life_admin":
      return LIFE_ADMIN_PRESETS;
    default:
      return MONEY_GUARDIAN_PRESETS;
  }
}
