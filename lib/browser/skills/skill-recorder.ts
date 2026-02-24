/**
 * SKILL_RECORDER: when a browser flow succeeds, store a replayable "skill recipe"
 * keyed by domain + intent. Persists to Supabase when client provided; in-memory fallback.
 */

import { createHash } from 'crypto'
import type { SkillId } from './types'
import type { SupabaseClient } from '@supabase/supabase-js'

export interface SkillRecipe {
  id: string
  domain: string
  intent: string
  skillId: SkillId
  steps: SkillRecipeStep[]
  createdAt: string
  proofAnchors: { type: string; value: string }[]
}

export interface SkillRecipeStep {
  type: 'navigate' | 'click' | 'fill' | 'submit' | 'wait'
  selector?: string
  value?: string
  url?: string
}

const inMemoryRecipes: SkillRecipe[] = []

export function intentToHash(intent: string): string {
  return createHash('sha256').update(intent).digest('hex').slice(0, 32)
}

/**
 * Record a successful skill run. Writes to DB when supabase + userId provided; always keeps in-memory.
 */
export async function recordSkillRecipe(
  domain: string,
  intent: string,
  skillId: SkillId,
  steps: SkillRecipeStep[],
  proofAnchors: { type: string; value: string }[],
  options?: { supabase?: SupabaseClient; userId?: string }
): Promise<SkillRecipe> {
  const recipe: SkillRecipe = {
    id: `recipe_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    domain,
    intent,
    skillId,
    steps,
    createdAt: new Date().toISOString(),
    proofAnchors,
  }
  inMemoryRecipes.push(recipe)

  if (options?.supabase && options?.userId) {
    const intentHash = intentToHash(intent)
    const recipeJson = { steps, proofAnchors, skillId, createdAt: recipe.createdAt }
    const now = new Date().toISOString()
    const { data: existing } = await options.supabase
      .from('skill_recipes')
      .select('id, success_count')
      .eq('user_id', options.userId)
      .eq('domain', domain)
      .eq('intent_hash', intentHash)
      .maybeSingle()

    if (existing) {
      await options.supabase
        .from('skill_recipes')
        .update({
          recipe_json: recipeJson,
          success_count: (existing.success_count ?? 1) + 1,
          last_success_at: now,
          status: 'active',
          updated_at: now,
        })
        .eq('id', existing.id)
    } else {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
      const { count } = await options.supabase
        .from('skill_recipes')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', options.userId)
        .gte('last_success_at', oneHourAgo)
      if ((count ?? 0) >= 60) {
        // Per-user quota: 60 new recipes per hour; skip DB write, keep in-memory
      } else {
      await options.supabase.from('skill_recipes').insert({
        user_id: options.userId,
        domain,
        intent_hash: intentHash,
        intent,
        skill_id: skillId,
        recipe_json: recipeJson,
        success_count: 1,
        last_success_at: now,
        status: 'active',
        updated_at: now,
      })
    }
    }
  }

  return recipe
}

/**
 * Find a replayable recipe by domain + intent. Reads from DB first when supabase + userId provided; fallback in-memory.
 */
export async function findRecipeByDomainAndIntent(
  domain: string,
  intent: string,
  options?: { supabase?: SupabaseClient; userId?: string }
): Promise<SkillRecipe | undefined> {
  if (options?.supabase && options?.userId) {
    const intentHash = intentToHash(intent)
    const { data: row, error } = await options.supabase
      .from('skill_recipes')
      .select('recipe_json, intent, skill_id, created_at')
      .eq('user_id', options.userId)
      .eq('domain', domain)
      .eq('intent_hash', intentHash)
      .eq('status', 'active')
      .order('last_success_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!error && row?.recipe_json) {
      const r = row.recipe_json as { steps: SkillRecipeStep[]; proofAnchors: { type: string; value: string }[]; skillId: SkillId; createdAt: string }
      return {
        id: `db_${intentHash}`,
        domain,
        intent: row.intent ?? intent,
        skillId: (row.skill_id as SkillId) ?? r.skillId,
        steps: r.steps ?? [],
        createdAt: r.createdAt ?? row.created_at,
        proofAnchors: r.proofAnchors ?? [],
      }
    }
  }

  return inMemoryRecipes.find((r) => r.domain === domain && r.intent === intent)
}

export const skillRecorder = {
  record: recordSkillRecipe,
  find: findRecipeByDomainAndIntent,
  intentToHash,
}
