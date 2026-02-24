/**
 * COLLECTIVE INTELLIGENCE ENGINE - CRON Job
 * 
 * Runs periodically to:
 * 1. Aggregate signals into patterns
 * 2. Generate early warnings
 * 3. Process confidence learning
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { aggregatePatterns } from '@/lib/collective/pattern-aggregation'
import { generateEarlyWarnings } from '@/lib/collective/early-warning'
import { processConfidenceLearning } from '@/lib/collective/confidence-learning'
import { contributeSignal } from '@/lib/collective/global-signal'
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
    // PHASE 2: Aggregate patterns from signals
    await aggregatePatterns()

    // Get all organizations
    const { data: organizations } = await supabase
      .from('organizations')
      .select('id')
      .limit(100)

    if (!organizations || organizations.length === 0) {
      return NextResponse.json({ success: true, message: 'No organizations' })
    }

    for (const org of organizations) {
      const organizationId = org.id
      
      try {
        // Contribute signals (anonymized)
        await contributeOrganizationSignals(organizationId)
        
        // PHASE 3: Generate early warnings
        await generateEarlyWarnings(organizationId)
        
        // PHASE 5: Process confidence learning
        await processConfidenceLearning()
        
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
    console.error('Collective Intelligence CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

/**
 * Contribute organization signals to global intelligence (anonymized)
 */
async function contributeOrganizationSignals(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get recent operation items (categories only)
  const { data: operations } = await supabase
    .from('operation_items')
    .select('category, domain, created_at')
    .eq('organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .limit(50)

  for (const op of operations || []) {
    if (op.domain) {
      await contributeSignal({
        signalType: 'historical_operation_item',
        category: op.category as any,
        domain: op.domain,
        impactLevel: 'medium',
        confidence: 0.7,
      })
    }
  }

  // Get predicted events (anonymized)
  const { data: predictedEvents } = await supabase
    .from('predicted_events')
    .select('category, source_signals')
    .eq('organization_id', organizationId)
    .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString())
    .limit(20)

  for (const event of predictedEvents || []) {
    const signals = event.source_signals as string[] || []
    const domainSignal = signals.find(s => s.includes('domain:'))
    const domain = domainSignal?.split(':')[1]

    if (domain) {
      await contributeSignal({
        signalType: 'vendor_pattern',
        category: event.category as any,
        domain,
        impactLevel: 'medium',
        confidence: 0.6,
      })
    }
  }
}
