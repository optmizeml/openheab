/**
 * V13.5 — Template code is deterministic; different definition => different code.
 */

import { describe, it, expect } from 'vitest'
import {
  templateCodeFromDefinition,
  compileTemplateFromRoutine,
  type TemplateDefinition,
} from '@/lib/v13_5/routine-template-engine'

describe('V13.5 template code determinism', () => {
  const baseDef: TemplateDefinition = {
    template_code: 'aaaaaaaaaa',
    template_type: 'inbox_clean',
    schedule: 'DAILY@09:00',
    timezone: 'UTC',
    category: 'email',
    approval_mode: 'confirm_once',
    required_system_category: 'email',
    title: 'Clean inbox',
    summary: 'Check and triage unread mail on a schedule.',
    why: "I'll keep your inbox under control.",
  }

  it('same definition produces same code', () => {
    const a = templateCodeFromDefinition(baseDef)
    const b = templateCodeFromDefinition(baseDef)
    expect(a).toBe(b)
    expect(typeof a).toBe('string')
    expect(a.length).toBe(10)
    expect(/^[a-f0-9]+$/.test(a)).toBe(true)
  })

  it('different schedule produces different code', () => {
    const a = templateCodeFromDefinition({ ...baseDef, schedule: 'DAILY@09:00' })
    const b = templateCodeFromDefinition({ ...baseDef, schedule: 'DAILY@17:00' })
    expect(a).not.toBe(b)
  })

  it('different template_type produces different code', () => {
    const a = templateCodeFromDefinition(baseDef)
    const b = templateCodeFromDefinition({ ...baseDef, template_type: 'billing_alignment' })
    expect(a).not.toBe(b)
  })

  it('different category produces different code', () => {
    const a = templateCodeFromDefinition(baseDef)
    const b = templateCodeFromDefinition({ ...baseDef, category: 'billing' })
    expect(a).not.toBe(b)
  })

  it('compileTemplateFromRoutine yields stable definition with template_code (no subject_fingerprint)', () => {
    const routineRow = {
      id: 'r1',
      routine_type: 'inbox_clean',
      schedule: 'DAILY@09:00',
      timezone: 'UTC',
      approval_mode: 'confirm_once',
    }
    const def = compileTemplateFromRoutine(routineRow)
    expect(def).not.toHaveProperty('subject_fingerprint')
    expect(def).not.toHaveProperty('subject_hash')
    expect(def.template_code).toBeDefined()
    expect(typeof def.template_code).toBe('string')
    expect(def.template_type).toBe('inbox_clean')
    expect(def.schedule).toBe('DAILY@09:00')
    expect(def.category).toBe('email')
    expect(def.approval_mode).toBe('confirm_once')
  })

  it('always_confirm routine yields always_confirm template', () => {
    const def = compileTemplateFromRoutine({
      id: 'r1',
      routine_type: 'inbox_clean',
      schedule: 'DAILY@09:00',
      timezone: 'UTC',
      approval_mode: 'always_confirm',
    })
    expect(def.approval_mode).toBe('always_confirm')
  })
})
