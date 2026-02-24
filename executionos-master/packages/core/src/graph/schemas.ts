import { z } from "zod";

/**
 * DAG node types for the Universal Execution Platform.
 */
export const nodeTypeSchema = z.enum([
  "research",
  "browse",
  "extract",
  "communicate",
  "transact",
  "verify",
  "wait",
  "human_approval",
  "confirm_commit",
  "ask_user",
  "summarize",
]);

export type NodeType = z.infer<typeof nodeTypeSchema>;

export const graphNodeSchema = z.object({
  id: z.string(),
  type: nodeTypeSchema,
  title: z.string().optional(),
  dependsOn: z.array(z.string()).optional().default([]),
  input: z.record(z.unknown()).optional().default({}),
  tool: z.string().optional(),
  toolInput: z.record(z.unknown()).optional().default({}),
  /** When this node fails with SELECTOR_MISSING/UNKNOWN_LAYOUT/NAVIGATION_FAILED, activate these node IDs. */
  onFailure: z.array(z.string()).optional(),
  /** This node is part of a fallback branch for the given node ID; when this node completes, the primary is marked completed. */
  fallbackOf: z.string().optional(),
});

export const taskGraphSchema = z.object({
  nodes: z.array(graphNodeSchema),
  edges: z
    .array(z.object({ from: z.string(), to: z.string() }))
    .optional()
    .default([]),
});

export type GraphNode = z.infer<typeof graphNodeSchema>;
export type TaskGraphDef = z.infer<typeof taskGraphSchema>;
