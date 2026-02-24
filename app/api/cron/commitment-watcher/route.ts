/**
 * COMMITMENT OWNERSHIP ENGINE - CRON Job
 * 
 * Runs periodically to:
 * 1. Detect new commitments
 * 2. Evaluate existing commitments
 * 3. Follow up on overdue commitments
 * 4. Update trust states
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { detectCommitments } from '@/lib/commitment/commitment-detection'
import { processAllCommitments, evaluateCommitments } from '@/lib/commitment/continuity-watcher'
import { followUpOnCommitments } from '@/lib/commitment/vendor-accountability'
import { updateTrustState } from '@/lib/commitment/trust-state'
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
        // PHASE 2: Detect new commitments
        await detectCommitments(organizationId)
        
        // PHASE 3: Evaluate commitments
        await evaluateCommitments(organizationId)
        
        // PHASE 4: Follow up on overdue commitments
        await followUpOnCommitments(organizationId)
        
        // PHASE 7: Update trust state
        await updateTrustState(organizationId)
        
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
    console.error('Commitment Watcher CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
