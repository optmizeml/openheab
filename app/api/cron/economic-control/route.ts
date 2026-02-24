/**
 * ECONOMIC CONTROL ENGINE - CRON Job
 * 
 * Runs daily to:
 * 1. Generate state snapshots
 * 2. Generate forecasts
 * 3. Update objective values
 * 4. Generate adjustment plans
 * 5. Execute plans (if authorized)
 * 6. Process stability loop
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateStateSnapshot } from '@/lib/economic/state-snapshot'
import { generateTrajectoryForecast } from '@/lib/economic/trajectory-forecast'
import { updateObjectiveCurrentValues } from '@/lib/economic/control-objectives'
import { generateAdjustmentPlan, executeAdjustmentPlan } from '@/lib/economic/adjustment-engine'
import { processStabilityLoop } from '@/lib/economic/stability-loop'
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
        // PHASE 1: Generate daily state snapshot
        await generateStateSnapshot(organizationId)
        
        // PHASE 2: Generate trajectory forecasts
        await generateTrajectoryForecast(organizationId, '7d')
        await generateTrajectoryForecast(organizationId, '30d')
        await generateTrajectoryForecast(organizationId, '90d')
        
        // PHASE 3: Update objective current values
        await updateObjectiveCurrentValues(organizationId)
        
        // PHASE 4: Generate adjustment plan if needed
        const plan = await generateAdjustmentPlan(organizationId)
        if (plan) {
          // Execute plan if authorized
          await executeAdjustmentPlan(plan.id)
        }
        
        // PHASE 6: Process stability loop
        await processStabilityLoop(organizationId)
        
        results[organizationId] = { success: true, planGenerated: !!plan }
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
    console.error('Economic Control CRON failed:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
