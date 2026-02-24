/**
 * ExecutionOS v2.2 — Developer usage (current org). Auth required.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOrganizationUsage } from '@/lib/monetization/usage-limits'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: org } = await supabase
      .from('organizations')
      .select('id')
      .limit(1)
      .maybeSingle()

    const organizationId = (org as { id?: string } | null)?.id
    if (!organizationId) {
      return NextResponse.json({ subjects_cleared: 0, weighted_volume: 0, drift_events: 0 }, { status: 200 })
    }

    const usage = await getOrganizationUsage(supabase, organizationId)
    return NextResponse.json(usage, { status: 200 })
  } catch {
    return NextResponse.json({ error: 'Usage unavailable' }, { status: 500 })
  }
}
