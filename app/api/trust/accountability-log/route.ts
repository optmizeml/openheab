/**
 * TRUST INFRASTRUCTURE LAYER - Accountability Log API
 * 
 * PHASE 5: Get immutable timeline of all changes
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { respond, buildState, respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const supabase = await createClient()
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '50')

    const { data, error } = await supabase
      .from('accountability_log')
      .select(`
        *,
        action_records (
          id,
          action_description,
          domain,
          action_type,
          reversible,
          reversal_method,
          confidence_level,
          performed_at
        )
      `)
      .eq('user_id', userId)
      .order('logged_at', { ascending: false })
      .limit(limit)

    if (error) {
      throw new Error(error.message)
    }

    return respond(
      buildState({
        subject: { type: 'accountability_log', fingerprint: userId },
        state: 'list',
        proof: { chain_proof: { log: data || [], count: data?.length || 0 } },
      })
    )
  } catch (error: any) {
    console.error('Error fetching accountability log:', error)
    return respondError(error.message || 'Internal server error', 500)
  }
}
