/**
 * Verification strategies: minimum distinct strategies required per outcome.
 * Spec: high-impact goals require 2 strategies; low-impact require 1.
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

export const HIGH_IMPACT_GOAL_TYPES = ["COMMERCE", "FINANCE_OPS", "SUPPORT"] as const;

/** Goal types that require 2 distinct verification strategies. */
const REQUIRED_TWO = new Set<string>(["COMMERCE", "FINANCE_OPS", "SUPPORT"]);

/** Infer goal type from task intent for verification requirement. */
export function inferGoalTypeFromIntent(intent: string | null): string {
  if (!intent || typeof intent !== "string") return "OTHER";
  const lower = intent.toLowerCase();
  if (/\bcancel\b|\bsubscription\b|\brefund\b|\bcheckout\b|\bpayment\b/.test(lower)) return "COMMERCE";
  if (/\binvoice\b|\bdownload\b|\btransaction\b|\bpayment\b/.test(lower)) return "FINANCE_OPS";
  if (/\bticket\b|\bsupport\b|\bcontact\b/.test(lower)) return "SUPPORT";
  return "OTHER";
}

export function getRequiredStrategyCount(goalType: string): number {
  return REQUIRED_TWO.has(goalType) ? 2 : 1;
}

/** A verify node contributes a strategy if type is verify and outputParams.verified === true. Strategy key = tool + hash(criteria). */
export function strategyKey(toolName: string, inputParams: unknown): string {
  const stable = JSON.stringify(inputParams ?? {});
  const hash = createHash("sha256").update(stable).digest("hex").slice(0, 12);
  return `${toolName}:${hash}`;
}

export interface VerifyNodeRow {
  type: string;
  tool?: string;
  toolName?: string;
  inputParams: unknown;
  outputParams: unknown;
}

/** Count distinct passing strategies from verify nodes. Nodes must have type starting with "verify" or tool starting with "verify." and outputParams.verified === true. */
export function countPassingStrategies(nodes: VerifyNodeRow[]): number {
  const keys = new Set<string>();
  for (const n of nodes) {
    const tool = String(n.tool ?? n.toolName ?? "");
    const isVerify = n.type?.startsWith("verify") === true || tool.startsWith("verify.");
    const verified =
      n.outputParams &&
      typeof n.outputParams === "object" &&
      (n.outputParams as { verified?: boolean }).verified === true;
    if (isVerify && verified) {
      keys.add(strategyKey(tool, n.inputParams));
    }
  }
  return keys.size;
}

/** Load task intent and return required strategy count. */
export async function getRequiredStrategiesForTask(
  prisma: PrismaClient,
  taskId: string
): Promise<number> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { intent: true },
  });
  const goalType = inferGoalTypeFromIntent(task?.intent ?? null);
  return getRequiredStrategyCount(goalType);
}
