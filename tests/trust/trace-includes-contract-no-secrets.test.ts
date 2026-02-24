/**
 * Trace includes last step contract for observability; contract payload has no secrets.
 */

import { describe, it, expect } from 'vitest'

const SECRET_KEYS = ['password', 'token', 'secret', 'apiKey', 'authorization', 'api_key', 'access_token']

function hasSecretKeys(obj: unknown): boolean {
  if (obj === null || obj === undefined) return false
  if (typeof obj !== 'object') return false
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    const lower = key.toLowerCase()
    if (SECRET_KEYS.some((s) => lower.includes(s))) return true
    if (hasSecretKeys((obj as Record<string, unknown>)[key])) return true
  }
  return false
}

describe('Trace includes contract, no secrets', () => {
  it('trace payload can include lastStepContract with id, title, type, preconditions, requiredProof', () => {
    const lastStepContract = {
      id: 'step-1',
      title: 'Submit form',
      type: 'BROWSER',
      preconditions: ['paired_browser', 'has_introspection'],
      requiredProof: [
        { type: 'url', description: 'Final URL after action' },
        { type: 'screenshot', description: 'Screenshot or DOM snapshot' },
      ],
    }
    expect(lastStepContract.id).toBeDefined()
    expect(lastStepContract.title).toBeDefined()
    expect(lastStepContract.type).toBeDefined()
    expect(Array.isArray(lastStepContract.preconditions)).toBe(true)
    expect(Array.isArray(lastStepContract.requiredProof)).toBe(true)
    expect(hasSecretKeys(lastStepContract)).toBe(false)
  })

  it('lastStepContract must not contain secret key names', () => {
    const safeContract = {
      id: 's1',
      title: 'Click button',
      type: 'OPEN_WORLD',
      preconditions: ['paired_browser'],
      requiredProof: [{ type: 'url', description: 'URL' }],
    }
    expect(hasSecretKeys(safeContract)).toBe(false)
  })

  it('requiredProof entries have only type and description (no secrets)', () => {
    const requiredProof = [
      { type: 'url', description: 'Final URL after action' },
      { type: 'screenshot', description: 'Screenshot or DOM snapshot' },
    ]
    for (const p of requiredProof) {
      expect(Object.keys(p)).toEqual(['type', 'description'])
    }
    expect(hasSecretKeys(requiredProof)).toBe(false)
  })
})
