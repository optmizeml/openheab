import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { OrchestratorAgent } from '@/lib/agents/orchestrator-agent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

// This endpoint should be called daily (e.g., via Vercel Cron or external cron service)
// To protect it, add a secret header check in production
export async function POST(request: Request) {
  try {
    // Check for cron secret (for security)
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]

    // Get all users with identity profiles
    const { data: profiles } = await supabase
      .from('identity_profiles')
      .select('user_id, *')

    if (!profiles) {
      return NextResponse.json({ generated: 0 })
    }

    let generated = 0

    for (const profile of profiles) {
      try {
        const orchestratorAgent = new OrchestratorAgent({
          userId: profile.user_id,
          identity: profile as any,
        })

        await orchestratorAgent.generateDailyPlan(today)
        generated++
      } catch (error: any) {
        console.error(`Error generating plan for user ${profile.user_id}:`, error)
      }
    }

    return NextResponse.json({ generated, date: todayStr })
  } catch (error: any) {
    console.error('Daily plan cron error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
