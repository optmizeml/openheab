/**
 * ExecutionOS V5 — Zod schema for command proposals. Invalid -> requires_input.
 */

import { z } from 'zod'
import { GOAL_MAX_LEN, NOTES_MAX } from './proposal-types'

const SubjectProposalSchema = z.object({
  type: z.string().max(64),
  fingerprint: z.string().max(512).optional(),
})

const ReferenceProposalSchema = z.object({
  reference: z.string().regex(/^executionos:\/\//).max(256),
})

const SubjectOrRefSchema = z.union([
  SubjectProposalSchema,
  ReferenceProposalSchema,
])

const ActionStepProposalSchema = z.object({
  actionKey: z.string().max(128),
  plane_hint: z.enum(['connectors', 'sidecar', 'runtime_node', 'browser']),
  payload: z.record(z.unknown()),
  nonDestructiveOnly: z.boolean(),
  requiresUser: z.boolean(),
})

export const CommandProposalSchema = z.object({
  goal: z.string().max(GOAL_MAX_LEN),
  subject: z.union([SubjectProposalSchema, ReferenceProposalSchema]).nullable(),
  systems: z.array(z.string().max(32)).max(10),
  risk_level: z.enum(['low', 'medium', 'high']),
  approval_mode: z.enum(['auto', 'confirm_once', 'always_confirm']),
  steps: z.array(ActionStepProposalSchema).max(20),
  notes: z.array(z.string().max(200)).max(NOTES_MAX),
})

export type CommandProposalParsed = z.infer<typeof CommandProposalSchema>

export function validateProposal(parsed: unknown): { success: true; data: CommandProposalParsed } | { success: false; error: z.ZodError } {
  const result = CommandProposalSchema.safeParse(parsed)
  if (result.success) return { success: true, data: result.data }
  return { success: false, error: result.error }
}
