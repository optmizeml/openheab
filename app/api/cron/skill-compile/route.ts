/**
 * Operator Skill Library — cron: compile skills from successful runs.
 * Run periodically (e.g. daily). Guardian must not be halted/unsafe.
 */

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import { compileSkillsFromRuns } from '@/lib/skills/compiler'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { mode } = await getSystemProtocolMode()
  if (mode === 'halted' || mode === 'unsafe') {
    return NextResponse.json({ ok: true, skipped: 'guardian', skillsCreated: 0, skillsUpdated: 0 })
  }

  const supabase = createServiceClient()
  const result = await compileSkillsFromRuns(supabase)

  return NextResponse.json({
    ok: true,
    skillsCreated: result.skillsCreated,
    skillsUpdated: result.skillsUpdated,
  })
}
