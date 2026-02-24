import { z } from "zod";
import type { ToolDef } from "./types";

/**
 * No-op tool for nodes that only act as gates or placeholders.
 */
export const noopTool: ToolDef = {
  name: "noop",
  description: "No operation; use for verify/wait/summarize placeholders",
  inputSchema: z.record(z.unknown()).default({}),
  execute: async () => ({ output: { ok: true } }),
};
