import { z } from "zod";
import type { ToolDef } from "../tools/types";
import type { ToolContext } from "../tools/types";
import { getTool } from "../tools/registry";

export const TIMEOUT = "TIMEOUT";

const waitUntilInput = z.object({
  verifyTool: z.string(),
  verifyInput: z.record(z.unknown()),
  pollEverySec: z.number().optional().default(5),
  timeoutSec: z.number().optional().default(120),
});
export const waitUntilTool: ToolDef = {
  name: "wait.until",
  description: "Poll a verify tool until verified or timeout; on timeout throws TIMEOUT for ask_user",
  inputSchema: waitUntilInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof waitUntilInput>;
    const tool = getTool(input.verifyTool);
    if (!tool) {
      return {
        output: { verified: false, attempts: 0, reason: `Unknown verify tool: ${input.verifyTool}` },
        evidence: [{ type: "log", uri: "wait.until", metadata: { error: "unknown_tool" } }],
      };
    }
    const pollMs = (input.pollEverySec ?? 5) * 1000;
    const timeoutMs = (input.timeoutSec ?? 120) * 1000;
    const start = Date.now();
    let attempts = 0;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    while (Date.now() - start < timeoutMs) {
      attempts += 1;
      const result = await tool.execute(ctx, input.verifyInput);
      const out = result?.output as { verified?: boolean; reason?: string } | undefined;
      if (out?.verified) {
        return {
          output: { verified: true, attempts, reason: out.reason ?? "Verified" },
          evidence: [
            { type: "log", uri: "wait.until", metadata: { verified: true, attempts } },
            ...(result.evidence ?? []),
          ],
        };
      }
      if (Date.now() - start + pollMs > timeoutMs) break;
      await sleep(pollMs);
    }

    const err = new Error(`wait.until timed out after ${attempts} attempts (${input.verifyTool})`) as Error & { code?: string };
    err.code = TIMEOUT;
    throw err;
  },
};
