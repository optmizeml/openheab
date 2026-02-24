/**
 * PROTOCOL / STANDARDIZATION ENGINE - CRON Job
 * 
 * Runs periodically to check protocol compliance
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkProtocolCompliance } from '@/lib/protocol/compliance-checker'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify CRON secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createClient()
  const results: Record<string, any> = {}

  try {
    // Get all active protocol enrollments
    const { data: enrollments } = await supabase
      .from('organization_protocol_enrollments')
      .select('organization_id, protocol_spec_id')
      .eq('status', 'active')
      .limit(100)

    if (!enrollments || enrollments.length === 0) {
      return NextResponse.json({ success: true, message: 'No active enrollments' })
    }

    for (const enrollment of enrollments) {
      try {
        await checkProtocolCompliance(enrollment.organization_id, enrollment.protocol_spec_id)
        results[enrollment.organization_id] = { success: true }
      } catch (error) {
        results[enrollment.organization_id] = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: enrollments.length,
      results,
    })
  } catch (error) {
    console.error('Protocol Compliance CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
