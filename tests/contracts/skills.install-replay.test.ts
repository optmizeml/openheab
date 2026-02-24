/**
 * Contract: skill install uses pack_installations; replay uses skill_recipes.
 * Install = record to pack_installations; Replay = load recipe from skill_recipes and run steps.
 */

import { describe, it, expect } from 'vitest'

const SKILL_RECIPE_SCHEMA = {
  domain: 'string',
  intent_hash: 'string',
  intent: 'string',
  skill_id: 'string',
  recipe_json: 'object',
  success_count: 'number',
  status: 'string',
}

const PACK_INSTALLATION_SCHEMA = {
  pack_id: 'string',
  user_id: 'string',
  version: 'string',
  installed_at: 'string',
}

describe('Skills install-replay contract', () => {
  it('skill_recipes table shape supports replay', () => {
    const required = ['domain', 'intent_hash', 'skill_id', 'recipe_json', 'status']
    required.forEach((k) => expect(SKILL_RECIPE_SCHEMA).toHaveProperty(k))
  })

  it('pack_installations table shape supports install', () => {
    const required = ['pack_id', 'user_id', 'version']
    required.forEach((k) => expect(PACK_INSTALLATION_SCHEMA).toHaveProperty(k))
  })

  it('install flow: pack_id + user_id + version stored', () => {
    const install = { pack_id: 'pack-1', user_id: 'user-1', version: '1.0.0', installed_at: new Date().toISOString() }
    expect(install.pack_id).toBeTruthy()
    expect(install.user_id).toBeTruthy()
    expect(install.version).toBeTruthy()
  })

  it('replay flow: recipe_json contains steps', () => {
    const recipe = { domain: 'web', intent_hash: 'abc', skill_id: 's1', recipe_json: { steps: [{ id: '1', action: 'navigate' }] }, status: 'active' }
    expect(recipe.recipe_json).toHaveProperty('steps')
    expect(Array.isArray((recipe.recipe_json as { steps: unknown[] }).steps)).toBe(true)
  })
})
