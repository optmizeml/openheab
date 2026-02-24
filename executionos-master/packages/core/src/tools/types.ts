import type { z } from "zod";

/**
 * Context passed to every tool execution.
 */
export interface ToolContext {
  prisma: import("@prisma/client").PrismaClient;
  userId: string;
  taskId: string;
  runId: string;
  nodeId: string; // Node table id (cuid) for ToolCall / Evidence
  /** For safe rerun: same node+tool+key => reuse completed output. Optional for read-only tools. */
  idempotencyKey?: string;
  /** Policy for this user (e.g. evidence level). */
  policy?: { evidenceLevel: "minimal" | "standard" | "full" };
}

/**
 * Evidence hook: tools can request storing evidence.
 */
export interface EvidenceSpec {
  type: string;
  uri: string;
  metadata?: Record<string, unknown>;
  hash?: string;
}

/**
 * Tool definition: name, Zod input/output, execute function.
 */
export interface ToolDef<TInput = unknown, TOutput = unknown> {
  name: string;
  description?: string;
  inputSchema: z.ZodType<TInput>;
  outputSchema?: z.ZodType<TOutput>;
  execute: (
    ctx: ToolContext,
    input: TInput
  ) => Promise<{ output: TOutput; evidence?: EvidenceSpec[] }>;
}

export type ToolDefAny = ToolDef<unknown, unknown>;
