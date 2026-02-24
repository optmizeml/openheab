/**
 * Value Estimators: simple heuristics to estimate outcome value.
 * Only called on verified success.
 */
import type { PrismaClient } from "@prisma/client";

export type OutcomeValueType =
  | "cancel_subscription"
  | "recovered_payment"
  | "invoice_download"
  | "meeting_booked"
  | "support_ticket";

export interface OutcomeValueEstimate {
  type: OutcomeValueType;
  estimatedValue: number;
  currency: string;
  confidence: number;
  metadata?: Record<string, unknown>;
}

/**
 * Estimate value from task intent and result summary.
 */
export function estimateOutcomeValue(
  intent: string | null,
  resultSummary: string | null,
  goalType: string | null
): OutcomeValueEstimate | null {
  if (!intent) return null;

  const lowerIntent = intent.toLowerCase();
  const lowerSummary = (resultSummary ?? "").toLowerCase();

  // Cancel subscription → $10 default (monthly cost saved)
  if (lowerIntent.includes("cancel") && lowerIntent.includes("subscription")) {
    const amountMatch = lowerSummary.match(/\$?(\d+(?:\.\d{2})?)/);
    const monthlyCost = amountMatch ? parseFloat(amountMatch[1]) : 10;
    return {
      type: "cancel_subscription",
      estimatedValue: monthlyCost,
      currency: "USD",
      confidence: amountMatch ? 0.8 : 0.5,
      metadata: { monthlyCost },
    };
  }

  // Recovered payment → amount from text/number if found
  if (lowerIntent.includes("recover") || lowerIntent.includes("payment") || lowerIntent.includes("invoice")) {
    const amountMatch = lowerSummary.match(/\$?(\d+(?:,\d{3})*(?:\.\d{2})?)/);
    if (amountMatch) {
      const amount = parseFloat(amountMatch[1].replace(/,/g, ""));
      return {
        type: "recovered_payment",
        estimatedValue: amount,
        currency: "USD",
        confidence: 0.7,
        metadata: { recoveredAmount: amount },
      };
    }
  }

  // Invoice download → accounting value (default $5)
  if (lowerIntent.includes("invoice") && lowerIntent.includes("download")) {
    return {
      type: "invoice_download",
      estimatedValue: 5,
      currency: "USD",
      confidence: 0.6,
      metadata: { accountingValue: 5 },
    };
  }

  // Meeting booked → lead value (default $50)
  if (lowerIntent.includes("meeting") || lowerIntent.includes("book")) {
    return {
      type: "meeting_booked",
      estimatedValue: 50,
      currency: "USD",
      confidence: 0.5,
      metadata: { leadValue: 50 },
    };
  }

  // Support ticket → time saved (default $20/hour * 0.5h = $10)
  if (lowerIntent.includes("support") || lowerIntent.includes("ticket")) {
    return {
      type: "support_ticket",
      estimatedValue: 10,
      currency: "USD",
      confidence: 0.5,
      metadata: { timeSavedHours: 0.5 },
    };
  }

  return null;
}

/**
 * Record outcome value in database (only on verified success).
 */
export async function recordOutcomeValue(
  prisma: PrismaClient,
  userId: string,
  taskId: string,
  estimate: OutcomeValueEstimate,
  responsibilityId?: string | null
): Promise<void> {
  await prisma.outcomeValue.create({
    data: {
      userId,
      taskId,
      responsibilityId: responsibilityId ?? null,
      type: estimate.type,
      estimatedValue: estimate.estimatedValue,
      currency: estimate.currency,
      confidence: estimate.confidence,
      metadata: estimate.metadata ?? null,
    },
  });
}
