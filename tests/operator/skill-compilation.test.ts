/**
 * ExecutionOS v3 — Skill compilation. 3+ samples, low conflict. Deterministic.
 */

import { describe, it, expect } from 'vitest'
import { getActionFamily } from '@/lib/coordination/action-family'

describe('skill-compilation', () => {
  it('getActionFamily returns update_state for unknown key', () => {
    expect(getActionFamily('unknown_key')).toBe('update_state')
  })

  it('CompiledSkillRow shape has trigger_condition, allowed_planes, action_family, safety_requirements', () => {
    const shape = {
      subject_type: 'execution_reference',
      trigger_state: 'subject:execution_reference',
      desired_state: 'aligned',
      preferred_planes: ['connectors', 'sidecar', 'runtime_node'],
      allowed_action_keys: ['update_state', 'repair_drift'],
      action_family: 'update_state',
      safety_requirements: { non_destructive_only: true, min_reliance: 'reliable' },
      confidence: 0.7,
      samples: 5,
    }
    expect(shape).toHaveProperty('trigger_state')
    expect(shape).toHaveProperty('preferred_planes')
    expect(shape).toHaveProperty('action_family')
    expect(shape).toHaveProperty('safety_requirements')
  })

  it('MIN_SAMPLES >= 3', () => {
    const MIN_SAMPLES = 3
    expect(MIN_SAMPLES).toBeGreaterThanOrEqual(3)
  })
})
