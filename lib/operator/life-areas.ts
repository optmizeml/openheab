/**
 * ExecutionOS v3.3 — Life areas. Work | Personal | Finance | Support. Deterministic mapping.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type LifeAreaType = 'work' | 'personal' | 'finance' | 'support' | 'custom'

const SUBJECT_TYPE_TO_AREA: Record<string, LifeAreaType> = {
  billing_profile: 'finance',
  ticket: 'support',
  support: 'support',
  repo: 'work',
  deploy: 'work',
  execution_reference: 'work',
}

/**
 * Map subject_type to life area. Fallback work.
 */
export function subjectTypeToAreaType(subjectType: string): LifeAreaType {
  const lower = subjectType.toLowerCase()
  for (const [key, area] of Object.entries(SUBJECT_TYPE_TO_AREA)) {
    if (lower.includes(key)) return area
  }
  return 'work'
}

/**
 * Get or create life_area for org by area_type. Returns life_area id.
 */
export async function getOrCreateLifeAreaForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  areaType: LifeAreaType
): Promise<string | null> {
  const names: Record<LifeAreaType, string> = {
    work: 'Work',
    personal: 'Personal',
    finance: 'Finance',
    support: 'Support',
    custom: 'Custom',
  }
  const { data: existing } = await supabase
    .from('life_areas')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('area_type', areaType)
    .maybeSingle()

  if (existing) return (existing as { id: string }).id

  const { data: inserted, error } = await supabase
    .from('life_areas')
    .insert({
      organization_id: organizationId,
      name: names[areaType],
      area_type: areaType,
    })
    .select('id')
    .single()

  if (error) return null
  return (inserted as { id: string }).id
}

/**
 * Assign intent to life area by subject_type. Idempotent.
 */
export async function assignIntentToLifeArea(
  supabase: SupabaseClient,
  intentId: string,
  organizationId: string,
  subjectType: string
): Promise<void> {
  const areaType = subjectTypeToAreaType(subjectType)
  const lifeAreaId = await getOrCreateLifeAreaForOrg(supabase, organizationId, areaType)
  if (!lifeAreaId) return

  await supabase
    .from('intent_life_area')
    .upsert({ intent_id: intentId, life_area_id: lifeAreaId }, { onConflict: 'intent_id' })
}
