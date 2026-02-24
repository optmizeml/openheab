/**
 * Get Operational Profile for use in engine.
 * Returns profile or defaults. Used by execution-policy, proof rules, prompts.
 */

import { createClient } from '@/lib/supabase/server'
import { DEFAULT_PROFILE, type OperationalProfile } from './operational-profile'

export async function getOperationalProfile(userId: string): Promise<OperationalProfile> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('operational_profiles')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (!data) return DEFAULT_PROFILE

    return {
      ...DEFAULT_PROFILE,
      ...data,
      working_hours: (data.working_hours as any) || DEFAULT_PROFILE.working_hours,
      approval_policy: (data.approval_policy as any) || DEFAULT_PROFILE.approval_policy,
      top_context: (data.top_context as any) || DEFAULT_PROFILE.top_context,
      priorities_ranked: (data.priorities_ranked as string[]) || DEFAULT_PROFILE.priorities_ranked,
    }
  } catch {
    return DEFAULT_PROFILE
  }
}
