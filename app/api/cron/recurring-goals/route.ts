export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { executeGoal } from '@/lib/executeos/engine'
import { processRecurringResponsibilities } from '@/lib/executeos/scheduler'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

/**
 * Cron job to execute recurring goals
 * Runs every minute to check for goals that need to be re-executed
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    // PHASE 3: Use enhanced scheduler that respects STOP ALL
    const result = await processRecurringResponsibilities({
      maxConcurrentPerUser: 3,
    })

    return NextResponse.json({
      message: 'Recurring responsibilities processed',
      processed: result.processed,
      skipped: result.skipped,
      errors: result.errors,
      results: result.results,
    })
  } catch (error: any) {
    console.error('Error in recurring goals cron:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * Calculate next run time based on recurrence
 */
function calculateNextRun(recurrence: string, from: Date): Date {
  const next = new Date(from)
  
  switch (recurrence) {
    case 'daily':
      next.setDate(next.getDate() + 1)
      break
    case 'weekly':
      next.setDate(next.getDate() + 7)
      break
    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      break
    case 'forever':
      // For forever, run again in 1 minute (continuous execution)
      next.setMinutes(next.getMinutes() + 1)
      break
    default:
      next.setDate(next.getDate() + 1)
  }
  
  return next
}
