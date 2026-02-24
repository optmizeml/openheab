/**
 * ExecutionOS V5 — Agent planner. Proposal only. LLM here; output validated by schema.
 */

import { validateProposal } from './schema'
import type { CommandProposal } from './proposal-types'
import { GOAL_MAX_LEN, NOTES_MAX } from './proposal-types'

export type { CommandProposal }
import { matchesDevKeywords, DEV_WORKSPACE_SUBJECT_TYPE, DEV_WORKSPACE_SYSTEMS } from '@/lib/operator/dev-workspace-profile'

export interface InterpretContext {
  current_url?: string
  selected_text?: string
}

const ALLOWLIST_SYSTEMS = ['stripe', 'jira', 'slack', 'gmail', 'zendesk', 'github', 'cursor', 'browser', 'local_runtime']

/**
 * Deterministic fallback when LLM unavailable or proposal invalid. High risk, requires approval.
 */
function fallbackProposal(_text: string): CommandProposal {
  return {
    goal: 'Clarify what to do.',
    subject: null,
    systems: [],
    risk_level: 'high',
    approval_mode: 'always_confirm',
    steps: [],
    notes: [
      'Which system or reference should this apply to?',
      'What outcome do you want?',
    ].slice(0, NOTES_MAX),
  }
}

/**
 * Interpret command text into a structured proposal. Uses LLM when available; schema-validated.
 * If invalid -> treat as requires_input (fallback proposal with clarification questions).
 */
export async function interpretCommand(params: {
  text: string
  context?: InterpretContext
}): Promise<CommandProposal> {
  const { text, context } = params
  const trimmed = (text || '').trim()

  if (!trimmed) return fallbackProposal(trimmed)

  let parsed: unknown
  if (typeof process !== 'undefined' && process.env.OPENAI_API_KEY) {
    try {
      const { default: OpenAI } = await import('openai')
      const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
      const sys = `You are a strict command interpreter. Output ONLY valid JSON matching this shape (no markdown, no explanation):
{"goal":"string <= 80 chars","subject":null or {"type":"string","fingerprint":"string"} or {"reference":"executionos://ref/..."},"systems":["stripe","jira",...],"risk_level":"low|medium|high","approval_mode":"auto|confirm_once|always_confirm","steps":[{"actionKey":"string","plane_hint":"connectors|sidecar|runtime_node|browser","payload":{},"nonDestructiveOnly":true|false,"requiresUser":false}],"notes":["string"]}
Allowed systems: ${ALLOWLIST_SYSTEMS.join(', ')}.`
      const res = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: sys },
          { role: 'user', content: trimmed.slice(0, 500) },
        ],
        max_tokens: 800,
      })
      const content = res.choices[0]?.message?.content?.trim() ?? ''
      const jsonStr = content.replace(/^```json\s*|\s*```$/g, '')
      parsed = JSON.parse(jsonStr)
    } catch {
      parsed = null
    }
  } else {
    parsed = null
  }

  const validated = parsed != null ? validateProposal(parsed) : { success: false as const, error: null }
  if (validated.success) {
    const d = validated.data
    const systems = d.systems.filter((s) => ALLOWLIST_SYSTEMS.includes(s.toLowerCase()))
    let subject = d.subject
    let steps = d.steps.slice(0, 20)
    let approval_mode = d.approval_mode
    const isDevIntent = matchesDevKeywords(trimmed)
    if (isDevIntent && (!subject || (subject && 'type' in subject && subject.type !== DEV_WORKSPACE_SUBJECT_TYPE))) {
      subject = subject ?? { type: DEV_WORKSPACE_SUBJECT_TYPE, fingerprint: 'default' }
      if ('type' in subject) subject.type = DEV_WORKSPACE_SUBJECT_TYPE
      const devSystems = [...new Set([...systems, ...DEV_WORKSPACE_SYSTEMS])].filter((s) =>
        ALLOWLIST_SYSTEMS.includes(s.toLowerCase())
      )
      if (steps.length === 0) {
        steps = [
          { actionKey: 'run_tests', plane_hint: 'runtime_node', payload: {}, nonDestructiveOnly: true, requiresUser: false },
          { actionKey: 'create_pr', plane_hint: 'runtime_node', payload: {}, nonDestructiveOnly: true, requiresUser: false },
        ]
      } else {
        steps = steps.map((s) =>
          s.plane_hint === 'browser' ? { ...s, plane_hint: 'runtime_node' as const } : s
        )
      }
      if (approval_mode === 'auto') approval_mode = 'confirm_once'
      return {
        goal: d.goal.slice(0, GOAL_MAX_LEN),
        subject,
        systems: devSystems.length ? devSystems : [...DEV_WORKSPACE_SYSTEMS],
        risk_level: d.risk_level,
        approval_mode,
        steps,
        notes: d.notes.slice(0, NOTES_MAX),
      }
    }
    return {
      goal: d.goal.slice(0, GOAL_MAX_LEN),
      subject: d.subject,
      systems,
      risk_level: d.risk_level,
      approval_mode: d.approval_mode,
      steps: d.steps.slice(0, 20),
      notes: d.notes.slice(0, NOTES_MAX),
    }
  }

  return fallbackProposal(trimmed)
}
