/**
 * OPERATIONS INBOX LAYER - Email Ingestion Webhook
 */

import { NextRequest, NextResponse } from 'next/server'
import { ingestFromEmail } from '@/lib/inbox/ingestion'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const organizationId = params.id
    const body = await request.json()

    const { from, subject, body: emailBody, attachments } = body

    if (!from || !subject) {
      return NextResponse.json(
        { success: false, error: 'From and subject are required' },
        { status: 400 }
      )
    }

    // Verify webhook secret or org email channel
    // This would check against configured email channels

    const itemId = await ingestFromEmail(organizationId, {
      from,
      subject,
      body: emailBody || '',
      attachments,
    })

    return NextResponse.json({
      success: true,
      itemId,
    })
  } catch (error) {
    console.error('Failed to ingest email:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
