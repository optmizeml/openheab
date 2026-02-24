/**
 * Profile Bootstrap
 * Returns profile (or defaults) + quick personalization suggestions.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { DEFAULT_PROFILE } from '@/lib/profile/operational-profile'
import type { OperationalProfile } from '@/lib/profile/operational-profile'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()
  const { data } = await supabase
    .from('operational_profiles')
    .select('*')
    .eq('user_id', userId)
    .single()

  const profile: OperationalProfile = data
    ? {
        ...DEFAULT_PROFILE,
        ...data,
        working_hours: (data.working_hours as any) || DEFAULT_PROFILE.working_hours,
        approval_policy: (data.approval_policy as any) || DEFAULT_PROFILE.approval_policy,
        top_context: (data.top_context as any) || DEFAULT_PROFILE.top_context,
        priorities_ranked: (data.priorities_ranked as string[]) || DEFAULT_PROFILE.priorities_ranked,
      }
    : DEFAULT_PROFILE

  const suggestions: string[] = []
  if (!profile.top_context?.role) suggestions.push('Add your role (student, founder, employee, creator)')
  if (!(profile.top_context?.primary_goals?.length ?? 0)) suggestions.push('Add 1–2 primary goals')
  if (!(profile.top_context?.common_tools?.length ?? 0)) suggestions.push('Add common tools (Gmail, Calendar, Notion, etc.)')

  return NextResponse.json({
    profile,
    suggestions: suggestions.slice(0, 3),
  })
}
