export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Get Goals API
 * Supports filtering by status
 */
export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID()
  const context = { route: '/api/goals', requestId }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized goals fetch attempt', { ...context })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')

    let query = supabase
      .from('goals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)

    if (status) {
      const statuses = status.split(',')
      query = query.in('status', statuses)
    }

    const { data: goals, error } = await query

    if (error) {
      logger.error('Failed to fetch goals', { ...context, error: error.message })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, `Failed to fetch goals: ${error.message}`, undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    return NextResponse.json({ ok: true, goals: goals || [], requestId })
  } catch (error: any) {
    logger.error('Error fetching goals', { ...context, error: error.message })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to fetch goals', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
