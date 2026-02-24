import type { PrismaClient } from "@prisma/client";
import type { ToolContext, EvidenceSpec } from "./types";
import { getTool } from "./registry";
import { logger } from "../logger";
import { saveEvidenceBlob } from "../evidence/storage";
import { redactMetadata, type EvidenceLevel } from "../evidence/redaction";

export interface ToolBusExecuteResult {
  output: unknown;
  evidence: EvidenceSpec[];
  toolCallId: string;
}

/**
 * Execute a tool by name: create ToolCall row, run tool, persist output and evidence.
 * If idempotencyKey is set and a completed ToolCall exists for same nodeId+toolName+idempotencyKey,
 * returns stored output without re-running (safe rerun).
 */
export async function executeTool(
  ctx: ToolContext,
  toolName: string,
  input: unknown
): Promise<ToolBusExecuteResult> {
  const tool = getTool(toolName);
  if (!tool) {
    throw new Error(`Unknown tool: ${toolName}`);
  }

  const parsed = tool.inputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid tool input for ${toolName}: ${parsed.error.message}`);
  }

  if (ctx.idempotencyKey) {
    const existing = await ctx.prisma.toolCall.findFirst({
      where: {
        nodeId: ctx.nodeId,
        toolName,
        idempotencyKey: ctx.idempotencyKey,
        status: "completed",
      },
      select: { id: true, outputRedactedJson: true },
    });
    if (existing?.outputRedactedJson != null) {
      return {
        output: existing.outputRedactedJson as unknown,
        evidence: [],
        toolCallId: existing.id,
      };
    }
  }

  const toolCall = await ctx.prisma.toolCall.create({
    data: {
      nodeId: ctx.nodeId,
      toolName,
      idempotencyKey: ctx.idempotencyKey ?? null,
      inputRedactedJson: redactForToolCall(input) as object,
      status: "running",
    },
  });

  const evidence: EvidenceSpec[] = [];

  try {
    const result = await tool.execute(ctx, parsed.data);
    const output = result.output ?? {};
    const outEvidence = result.evidence ?? [];

    await ctx.prisma.toolCall.update({
      where: { id: toolCall.id },
      data: {
        outputRedactedJson: redactForToolCall(output) as object,
        status: "completed",
        endedAt: new Date(),
      },
    });

    const evidenceLevel: EvidenceLevel = ctx.policy?.evidenceLevel ?? "standard";

    for (const e of outEvidence) {
      let uri = e.uri;
      let hash = e.hash ?? null;
      let metadata = (e.metadata ?? {}) as Record<string, unknown>;
      if (e.type === "page_snapshot") {
        if (metadata.screenshotBase64 && typeof metadata.screenshotBase64 === "string") {
          try {
            const { uri: blobUri, sha256 } = await saveEvidenceBlob("page_snapshot", metadata.screenshotBase64, "png");
            uri = blobUri;
            hash = sha256;
          } catch (err) {
            logger.warn({ err }, "Failed to save page_snapshot blob; storing inline");
          }
        }
        const { screenshotBase64: _, ...rest } = metadata;
        metadata = redactMetadata(rest, evidenceLevel) as Record<string, unknown>;
      }
      evidence.push({ ...e, uri, hash: hash ?? undefined, metadata });
      await ctx.prisma.evidence.create({
        data: {
          nodeId: ctx.nodeId,
          type: e.type,
          uri,
          hash,
          metadata: metadata as object,
        },
      });
    }

    return { output, evidence, toolCallId: toolCall.id };
  } catch (err) {
    logger.error({ err, toolName, nodeId: ctx.nodeId }, "Tool execution failed");
    await ctx.prisma.toolCall.update({
      where: { id: toolCall.id },
      data: {
        status: "failed",
        endedAt: new Date(),
        outputRedactedJson: redactForToolCall({ error: err instanceof Error ? err.message : "Unknown error" }) as object,
      },
    });
    throw err;
  }
}

const SECRET_KEY_PATTERNS = /password|token|access_token|refresh_token|secret|api_key|apikey|auth|cookie|session|sid|jwt|authorization/i;

/** Redact for ToolCall storage: replace secret-like keys with [REDACTED], drop domSample, recurse. */
function redactForToolCall(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k.toLowerCase() === "domsample") continue;
    if (SECRET_KEY_PATTERNS.test(k)) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date)) {
      out[k] = redactForToolCall(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
