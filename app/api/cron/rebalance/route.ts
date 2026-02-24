import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { OrchestratorAgent } from '@/lib/agents/orchestrator-agent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

// This endpoint should be called every few hours to rebalance the day
export async function POST(request: Request) {
  try {
    // Check for cron secret
    const authHeader = request.headers.get('authorization')
    const cronSecret = process.env.CRON_SECRET

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createServiceClient()
    const today = new Date()

    // Get all users with active daily plans today
    const todayStr = today.toISOString().split('T')[0]
    const { data: plans } = await supabase
      .from('daily_plans')
      .select('user_id, *')
      .eq('plan_date', todayStr)
      .eq('status', 'active')

    if (!plans) {
      return NextResponse.json({ rebalanced: 0 })
    }

    let rebalanced = 0

    for (const plan of plans) {
      try {
        // Get identity profile
        const { data: profile } = await supabase
          .from('identity_profiles')
          .select('*')
          .eq('user_id', plan.user_id)
          .single()

        if (!profile) continue

        const orchestratorAgent = new OrchestratorAgent({
          userId: plan.user_id,
          identity: profile as any,
        })

        await orchestratorAgent.rebalanceDay(today)
        rebalanced++
      } catch (error: any) {
        console.error(`Error rebalancing for user ${plan.user_id}:`, error)
      }
    }

    return NextResponse.json({ rebalanced })
  } catch (error: any) {
    console.error('Rebalance cron error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
