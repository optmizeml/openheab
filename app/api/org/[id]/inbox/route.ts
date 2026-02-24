/**
 * OPERATIONS INBOX LAYER - Inbox API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getOperationItems } from '@/lib/inbox/operation-item'
import { ingestManual } from '@/lib/inbox/ingestion'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    const searchParams = request.nextUrl.searchParams
    const status = searchParams.get('status') as any
    const category = searchParams.get('category') as any
    const handledBy = searchParams.get('handledBy') as any
    const assignedTo = searchParams.get('assignedTo') === 'me' ? userId : searchParams.get('assignedTo') || undefined

    const items = await getOperationItems(organizationId, {
      status,
      category,
      assignedToUserId: assignedTo,
      handledBy,
    })

    return NextResponse.json({
      success: true,
      items,
    })
  } catch (error) {
    console.error('Failed to get inbox items:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id
    const body = await request.json()

    const { summary, category, details, priority, dueAt } = body

    if (!summary) {
      return NextResponse.json(
        { success: false, error: 'Summary is required' },
        { status: 400 }
      )
    }

    const itemId = await ingestManual(organizationId, userId, {
      summary,
      category,
      details,
      priority,
      dueAt: dueAt ? new Date(dueAt) : undefined,
    })

    return NextResponse.json({
      success: true,
      itemId,
    })
  } catch (error) {
    console.error('Failed to create inbox item:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
