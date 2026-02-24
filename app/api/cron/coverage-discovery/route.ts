/**
 * AUTONOMOUS COVERAGE EXPANSION - Discovery Cron Job
 * 
 * PHASE 2: Runs discovery jobs on schedule
 * Discovers new surfaces without requiring API integrations
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { discoverFromBrowserSession, discoverFromEmail } from '@/lib/coverage/discovery'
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
      browserDiscovery: 0,
      emailDiscovery: 0,
      errors: [] as string[],
    }

    // Get all active users
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('id')
      .limit(100) // Process in batches

    if (usersError) {
      throw new Error(`Failed to fetch users: ${usersError.message}`)
    }

    if (!users || users.length === 0) {
      return NextResponse.json({
        message: 'No users to process',
        results,
      })
    }

    // A) Browser-based discovery
    // Find recently connected domains (from browser_sessions or connect_sessions)
    // For each user, check their recent connections and infer related surfaces
    for (const user of users) {
      try {
        // Check for recent browser sessions or connections
        // This is a simplified version - in production, query actual session storage
        const suggestions = await discoverFromBrowserSession(user.id, 'example.com')
        results.browserDiscovery += suggestions.length
      } catch (error: any) {
        results.errors.push(`Browser discovery for user ${user.id}: ${error.message}`)
      }

      // B) Email-based discovery
      try {
        const suggestions = await discoverFromEmail(user.id)
        results.emailDiscovery += suggestions.length
      } catch (error: any) {
        results.errors.push(`Email discovery for user ${user.id}: ${error.message}`)
      }
    }

    return NextResponse.json({
      message: 'Coverage discovery completed',
      results,
      processed: users.length,
    })
  } catch (error: any) {
    console.error('Error in coverage discovery cron:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
