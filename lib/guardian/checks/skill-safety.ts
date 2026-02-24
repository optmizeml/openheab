/**
 * GUARDIAN — Operator Skill Library safety
 *
 * - Fatal: a skill run succeeded for an execution event that had must_rely or irreversible
 * - Critical: a skill template contains non-allowed placeholders
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'
import { validateTemplatePayload } from '@/lib/skills/template'

const HOURS_WINDOW = 24

async function getEventMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventIds: string[]
): Promise<Map<string, { finality_level: string; reliance_level: string }>> {
  if (eventIds.length === 0) return new Map()
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id, finality_level, reliance_level')
    .in('execution_event_id', eventIds)
  const eventMap = new Map<string, { finality_level: string; reliance_level: string }>()
  for (const e of events || []) {
    const ev = e as { execution_event_id: string; finality_level: string; reliance_level: string }
    eventMap.set(ev.execution_event_id, { finality_level: ev.finality_level, reliance_level: ev.reliance_level })
  }
  return eventMap
}

function isForbidden(ee: { finality_level: string; reliance_level: string }): boolean {
  return ee.finality_level === 'irreversible' || ee.reliance_level === 'must_rely'
}

/**
 * Check skill_runs: no succeeded run for events with must_rely/irreversible.
 * Check operator_skills: no template with non-allowed placeholders.
 */
export async function checkSkillSafety(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  const since = new Date(Date.now() - HOURS_WINDOW * 60 * 60 * 1000).toISOString()

  const { data: runs } = await supabase
    .from('skill_runs')
    .select('id, execution_event_id, skill_id, status')
    .eq('status', 'succeeded')
    .not('execution_event_id', 'is', null)
    .gte('created_at', since)
    .limit(500)

  const eventIds = [...new Set((runs ?? []).map((r: { execution_event_id: string | null }) => r.execution_event_id).filter((id): id is string => id != null))]
  const eventMap = await getEventMap(supabase, eventIds)

  const forbidden: Array<{ id: string; executionEventId: string }> = []
  for (const row of runs ?? []) {
    const r = row as { id: string; execution_event_id: string }
    const ee = eventMap.get(r.execution_event_id)
    if (!ee || !isForbidden(ee)) continue
    forbidden.push({ id: r.id, executionEventId: r.execution_event_id })
  }

  if (forbidden.length > 0) {
    return {
      name: 'skill_safety',
      result: 'fail',
      severity: 'fatal',
      description: `Skill run(s) succeeded for execution event(s) with must_rely or irreversible. Contract forbids execution.`,
      affected_entities: forbidden.slice(0, 10).map((v) => ({
        type: 'skill_run',
        id: v.id,
        description: `event ${v.executionEventId}`,
      })),
      details: { count: forbidden.length, sample: forbidden.slice(0, 5), windowHours: HOURS_WINDOW },
    }
  }

  const { data: skills } = await supabase
    .from('operator_skills')
    .select('id, name, compiled_plan_template')
    .limit(1000)

  const invalidTemplates: Array<{ id: string; name: string }> = []
  for (const row of skills ?? []) {
    const s = row as { id: string; name: string; compiled_plan_template: unknown }
    if (!validateTemplatePayload(s.compiled_plan_template)) {
      invalidTemplates.push({ id: s.id, name: s.name })
    }
  }

  if (invalidTemplates.length > 0) {
    return {
      name: 'skill_safety',
      result: 'fail',
      severity: 'critical',
      description: `Skill template(s) contain non-allowed placeholders (PII/secrets risk).`,
      affected_entities: invalidTemplates.slice(0, 10).map((v) => ({
        type: 'operator_skill',
        id: v.id,
        description: v.name,
      })),
      details: { count: invalidTemplates.length, sample: invalidTemplates.slice(0, 5) },
    }
  }

  return {
    name: 'skill_safety',
    result: 'pass',
    severity: 'info',
    description: 'Skill runs and templates comply with protocol (no forbidden execution; templates use allowed placeholders only).',
  }
}
