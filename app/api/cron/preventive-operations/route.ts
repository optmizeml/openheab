/**
 * PREVENTIVE OPERATIONS BRAIN - CRON Job
 * 
 * Runs periodically to detect signals, predict events, and intervene
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { detectSignalsAndPredict } from '@/lib/preventive/signal-detection'
import { processPredictedEvents } from '@/lib/preventive/intervention-engine'
import { processFeedbackLoop } from '@/lib/preventive/feedback-loop'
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
    // Get all active organizations
    const { data: organizations } = await supabase
      .from('organizations')
      .select('id')
      .limit(100) // Process in batches

    if (!organizations || organizations.length === 0) {
      return NextResponse.json({ success: true, message: 'No organizations' })
    }

    for (const org of organizations) {
      const organizationId = org.id
      
      try {
        // PHASE 2: Detect signals and predict events
        await detectSignalsAndPredict(organizationId)
        
        // PHASE 3: Process predicted events and intervene
        await processPredictedEvents(organizationId)
        
        // PHASE 7: Process feedback loop
        await processFeedbackLoop(organizationId)
        
        results[organizationId] = { success: true }
      } catch (error) {
        results[organizationId] = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: organizations.length,
      results,
    })
  } catch (error) {
    console.error('Preventive Operations CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
