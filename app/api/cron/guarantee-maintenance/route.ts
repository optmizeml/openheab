/**
 * GUARANTEE SYSTEM - Maintenance CRON Job
 * 
 * Runs periodically to maintain all guarantees
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { maintainAllGuarantees } from '@/lib/guarantee/maintenance-engine'
import { compileGuaranteesFromBehavior, storeGuaranteeSuggestions } from '@/lib/guarantee/guarantee-compiler'
import { checkTrustTransition } from '@/lib/guarantee/trust-transition'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify CRON secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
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
        // PHASE 3: Maintain all guarantees
        await maintainAllGuarantees(userId, supabase)
        
        // PHASE 2: Compile new guarantee suggestions
        const suggestions = await compileGuaranteesFromBehavior(userId)
        if (suggestions.length > 0) {
          await storeGuaranteeSuggestions(userId, suggestions)
        }
        
        // PHASE 6: Check trust transition
        await checkTrustTransition(userId)
        
        results[userId] = { success: true }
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
    console.error('Guarantee Maintenance CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
