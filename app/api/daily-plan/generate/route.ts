export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { OrchestratorAgent } from '@/lib/agents/orchestrator-agent'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Get identity profile
    const { data: profile } = await supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Identity profile not found' }, { status: 400 })
    }

    const orchestratorAgent = new OrchestratorAgent({
      userId: user.id,
      identity: profile,
    })

    // Generate today's plan
    const today = new Date()
    const plan = await orchestratorAgent.generateDailyPlan(today)

    return NextResponse.json({ plan })
  } catch (error: any) {
    console.error('Daily plan generation error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
