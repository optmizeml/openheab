export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logger } from '@/lib/logger'
import { createApiError, ErrorCodes } from '@/lib/api-error'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Memory API
 * Store and retrieve user memories
 */

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID()
  const context = { route: '/api/memory', requestId }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized memory save attempt', { ...context })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    const { text } = await request.json()

    if (!text || typeof text !== 'string') {
      return NextResponse.json(
        createApiError(ErrorCodes.VALIDATION_ERROR, 'Memory text is required', undefined, requestId, 400).toJSON(),
        { status: 400 }
      )
    }

    // Insert into user_memory table
    const { error: insertError } = await supabase
      .from('user_memory')
      .insert({
        user_id: user.id,
        text: text.trim(),
      })

    if (insertError) {
      logger.error('Failed to save memory', { ...context, error: insertError.message })
      return NextResponse.json(
        createApiError(ErrorCodes.INTERNAL_ERROR, `Failed to save memory: ${insertError.message}`, undefined, requestId, 500).toJSON(),
        { status: 500 }
      )
    }

    logger.info('Memory saved', { ...context, userId: user.id })
    return NextResponse.json({ ok: true, message: 'Memory saved', requestId })
  } catch (error: any) {
    logger.error('Error saving memory', { ...context, error: error.message })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to save memory', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  const requestId = crypto.randomUUID()
  const context = { route: '/api/memory', requestId }

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      logger.warn('Unauthorized memory fetch attempt', { ...context })
      return NextResponse.json(
        createApiError(ErrorCodes.UNAUTHORIZED, 'Unauthorized', undefined, requestId, 401).toJSON(),
        { status: 401 }
      )
    }

    // Try to fetch memories
    const { data: memories, error } = await supabase
      .from('user_memory')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) {
      // Table might not exist
      logger.debug('Memory table may not exist', { ...context, error: error.message })
      return NextResponse.json({ ok: true, memories: [], requestId })
    }

    return NextResponse.json({ ok: true, memories: memories || [], requestId })
  } catch (error: any) {
    logger.error('Error fetching memories', { ...context, error: error.message })
    return NextResponse.json(
      createApiError(ErrorCodes.INTERNAL_ERROR, error.message || 'Failed to fetch memories', undefined, requestId, 500).toJSON(),
      { status: 500 }
    )
  }
}
