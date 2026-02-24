/**
 * INITIATIVE ENGINE - CRON Job
 * 
 * Runs periodically to:
 * 1. Detect obligation candidates
 * 2. Process actionability
 * 3. Execute safe candidates silently
 * 4. Check unfinished outcomes
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { detectObligationCandidates } from '@/lib/initiative/obligation-detection'
import { processPendingCandidates } from '@/lib/initiative/actionability-filter'
import { processSilentExecutions } from '@/lib/initiative/silent-execution'
import { checkUnfinishedOutcomes } from '@/lib/initiative/follow-up-tracker'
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
    // Get all active users
    const { data: users } = await supabase
      .from('users')
      .select('id')
      .eq('status', 'active')
      .limit(100) // Process in batches

    if (!users || users.length === 0) {
      return NextResponse.json({ success: true, message: 'No active users' })
    }

    for (const user of users) {
      const userId = user.id
      
      try {
        // PHASE 1: Detect candidates
        const candidates = await detectObligationCandidates(userId)
        results[userId] = { candidatesDetected: candidates.length }
        
        // PHASE 2: Process actionability
        await processPendingCandidates(userId)
        
        // PHASE 3: Execute safe candidates silently
        await processSilentExecutions(userId)
        
        // PHASE 4: Check unfinished outcomes
        await checkUnfinishedOutcomes(userId)
        
        results[userId].success = true
      } catch (error) {
        results[userId] = {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        }
      }
    }

    return NextResponse.json({
      success: true,
      processed: users.length,
      results,
    })
  } catch (error) {
    console.error('Initiative Engine CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
