/**
 * PERMANENT OWNERSHIP LAYER - Obligation Checks Cron
 * 
 * Checks approaching obligations and updates forgetting index
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkApproachingObligations } from '@/lib/ownership/anticipation-engine'
import { checkForAutomaticCategories } from '@/lib/ownership/forgetting-index'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = await createClient()
    const results = {
      obligationsChecked: 0,
      automaticCategories: [] as string[],
      errors: [] as string[],
    }

    // Get all active users
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id')
      .limit(100)

    if (usersError) {
      throw new Error(`Failed to fetch users: ${usersError.message}`)
    }

    if (!users || users.length === 0) {
      return NextResponse.json({
        message: 'No users to process',
        results,
      })
    }

    // Check approaching obligations and forgetting index for each user
    for (const user of users) {
      try {
        await checkApproachingObligations(user.id)
        results.obligationsChecked++

        const automatic = await checkForAutomaticCategories(user.id)
        results.automaticCategories.push(...automatic)
      } catch (error: any) {
        results.errors.push(`User ${user.id}: ${error.message}`)
      }
    }

    return NextResponse.json({
      message: 'Obligation checks completed',
      results,
      processed: users.length,
    })
  } catch (error: any) {
    console.error('Error in obligation checks cron:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
