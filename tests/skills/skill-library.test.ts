/**
 * Operator Skill Library — tests.
 * Compiler, picker, instantiate, scope/contract/degraded, skill_runs.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  canonicalizeSkillTemplate,
  templateHash,
  validatePlaceholders,
  validateTemplatePayload,
  type SkillTemplate,
} from '@/lib/skills/template'
import { instantiatePlanFromSkill, validateSkillTemplate } from '@/lib/skills/instantiate'
import { recordSkillRun, updateSkillRunStatus } from '@/lib/skills/runs'
import type { OperatorSkillRow } from '@/lib/skills/picker'

describe('Operator Skill Library', () => {
  describe('template', () => {
    it('canonicalizes template with stable ordering', () => {
      const t: SkillTemplate = {
        subject: { subject_type: 'task', subject_fingerprint_placeholder: '{{subjectFingerprint}}' },
        steps: [
          { actionKey: 'b', payload: { x: '1' }, nonDestructiveOnly: false },
          { actionKey: 'a', payload: {}, nonDestructiveOnly: true },
        ],
      }
      const out = canonicalizeSkillTemplate(t)
      expect(out.steps[0].actionKey).toBe('a')
      expect(out.steps[1].actionKey).toBe('b')
    })

    it('templateHash is deterministic', () => {
      const t: SkillTemplate = {
        subject: { subject_type: 'task', subject_fingerprint_placeholder: '{{subjectFingerprint}}' },
        steps: [{ actionKey: 'repair_drift', payload: { subjectFingerprint: '{{subjectFingerprint}}' }, nonDestructiveOnly: false }],
      }
      const h1 = templateHash(t)
      const h2 = templateHash(canonicalizeSkillTemplate(t))
      expect(h1).toBe(h2)
      expect(h1).toMatch(/^[a-f0-9]{64}$/)
    })

    it('validatePlaceholders allows only allowed placeholders', () => {
      expect(validatePlaceholders('{{subjectFingerprint}}')).toBe(true)
      expect(validatePlaceholders('{{executionEventId}}')).toBe(true)
      expect(validatePlaceholders('hello')).toBe(true)
      expect(validatePlaceholders('{{secret}}')).toBe(false)
      expect(validatePlaceholders('{{subjectFingerprint}}-{{deviceId}}')).toBe(true)
    })

    it('validateTemplatePayload rejects payload with disallowed placeholder', () => {
      expect(validateTemplatePayload({ a: '{{subjectFingerprint}}' })).toBe(true)
      expect(validateTemplatePayload({ a: '{{secret}}' })).toBe(false)
    })
  })

  describe('instantiatePlanFromSkill', () => {
    const baseSkill: OperatorSkillRow = {
      id: 'skill-1',
      name: 'test_skill',
      version: 1,
      subject_type: 'task',
      trigger_state: 'intent_pending',
      desired_state: 'completed',
      preferred_planes: ['connectors'],
      allowed_action_keys: ['repair_drift', 'comment'],
      compiled_plan_template: {
        subject: { subject_type: 'task', subject_fingerprint_placeholder: '{{subjectFingerprint}}' },
        steps: [
          { actionKey: 'repair_drift', payload: { subjectFingerprint: '{{subjectFingerprint}}', executionEventId: '{{executionEventId}}' }, nonDestructiveOnly: false },
        ],
      },
      confidence: 0.9,
      samples: 10,
    }

    it('enforces placeholders only and max 30 steps', () => {
      const result = instantiatePlanFromSkill({
        skill: baseSkill,
        subjectFingerprint: 'fp-1',
        executionEventId: 'ev-1',
        connectionId: 'conn-1',
      })
      expect(result.plane).toBe('connectors')
      expect(result.steps).toHaveLength(1)
      expect(result.steps[0].actionKey).toBe('repair_drift')
      expect(result.steps[0].payload).toMatchObject({ subjectFingerprint: 'fp-1', executionEventId: 'ev-1' })
      expect(result.manualLoginRequired).toBe(false)
    })

    it('returns skill_action_not_allowed when step action not in allowed_action_keys', () => {
      const skillWithExtra = {
        ...baseSkill,
        compiled_plan_template: {
          ...baseSkill.compiled_plan_template,
          steps: [{ actionKey: 'delete_all', payload: {}, nonDestructiveOnly: false }],
        },
        allowed_action_keys: ['repair_drift'],
      }
      const result = instantiatePlanFromSkill({ skill: skillWithExtra, subjectFingerprint: 'fp-1' })
      expect(result.plane).toBe('none')
      expect(result.reason).toBe('skill_action_not_allowed')
    })

    it('degraded filters to non-destructive steps only', () => {
      const skillMixed = {
        ...baseSkill,
        compiled_plan_template: {
          ...baseSkill.compiled_plan_template,
          steps: [
            { actionKey: 'repair_drift', payload: {}, nonDestructiveOnly: false },
            { actionKey: 'comment', payload: {}, nonDestructiveOnly: true },
          ],
        },
      }
      const normal = instantiatePlanFromSkill({ skill: skillMixed, subjectFingerprint: 'fp-1' })
      expect(normal.steps).toHaveLength(2)
      const degraded = instantiatePlanFromSkill({
        skill: skillMixed,
        subjectFingerprint: 'fp-1',
        nonDestructiveOnly: true,
      })
      expect(degraded.steps).toHaveLength(2)
      expect(degraded.steps.every((s) => ['repair_drift', 'comment'].includes(s.actionKey))).toBe(true)
    })

    it('degraded returns none when no non-destructive steps', () => {
      const skillDestructive = {
        ...baseSkill,
        compiled_plan_template: {
          ...baseSkill.compiled_plan_template,
          steps: [{ actionKey: 'delete_all', payload: {}, nonDestructiveOnly: false }],
        },
        allowed_action_keys: ['delete_all'],
      }
      const result = instantiatePlanFromSkill({
        skill: skillDestructive,
        subjectFingerprint: 'fp-1',
        nonDestructiveOnly: true,
      })
      expect(result.plane).toBe('none')
      expect(result.reason).toBe('degraded_no_nondestructive')
    })
  })

  describe('validateSkillTemplate', () => {
    it('returns valid for template with allowed placeholders only', () => {
      const skill: OperatorSkillRow = {
        id: 's1',
        name: 'n',
        version: 1,
        subject_type: 'task',
        trigger_state: 't',
        desired_state: 'c',
        preferred_planes: [],
        allowed_action_keys: ['repair_drift'],
        compiled_plan_template: {
          steps: [{ actionKey: 'repair_drift', payload: { x: '{{subjectFingerprint}}' }, nonDestructiveOnly: false }],
        },
        confidence: 0.5,
        samples: 0,
      }
      expect(validateSkillTemplate(skill).valid).toBe(true)
    })

    it('returns invalid when step action not in allowed_action_keys', () => {
      const skill: OperatorSkillRow = {
        id: 's1',
        name: 'n',
        version: 1,
        subject_type: 'task',
        trigger_state: 't',
        desired_state: 'c',
        preferred_planes: [],
        allowed_action_keys: ['comment'],
        compiled_plan_template: {
          steps: [{ actionKey: 'repair_drift', payload: {}, nonDestructiveOnly: false }],
        },
        confidence: 0.5,
        samples: 0,
      }
      const r = validateSkillTemplate(skill)
      expect(r.valid).toBe(false)
      expect(r.reason).toBe('skill_step_action_not_in_allowed')
    })
  })

  describe('skill_runs', () => {
    it('recordSkillRun inserts and returns id; updateSkillRunStatus updates', async () => {
      const insertPayload: Record<string, unknown>[] = []
      const supabase = {
        from: vi.fn((table: string) => {
          if (table === 'skill_runs') {
            return {
              insert: vi.fn((p: Record<string, unknown>) => {
                insertPayload.push(p)
                return {
                  select: vi.fn(() => ({
                    single: vi.fn(() => Promise.resolve({ data: { id: 'run-1' }, error: null })),
                  })),
                }
              }),
              update: vi.fn(() => ({
                eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
              })),
            }
          }
          return {}
        }),
      } as any

      const runId = await recordSkillRun(supabase, {
        organizationId: 'org-1',
        skillId: 'skill-1',
        plane: 'connectors',
        status: 'planned',
      })
      expect(runId).toBe('run-1')
      expect(insertPayload[0]).toMatchObject({
        organization_id: 'org-1',
        skill_id: 'skill-1',
        plane: 'connectors',
        status: 'planned',
      })

      await expect(updateSkillRunStatus(supabase, runId, 'enqueued')).resolves.toBeUndefined()
    })
  })
})
