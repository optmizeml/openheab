/**
 * Trust: Recovery History
 * Log showing how the system recovered when blocked.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { respond, buildState } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 50)

  const supabase = await createClient()

  const { data: reports } = await supabase
    .from('recovery_reports')
    .select('id, run_id, report, created_at')
    .eq('user_id', String(userId))
    .order('created_at', { ascending: false })
    .limit(limit)

  return respond(
    buildState({
      subject: { type: 'recovery_history', fingerprint: userId },
      state: 'list',
      proof: {
        chain_proof: {
          reports: (reports || []).map(r => ({
            id: r.id,
            runId: r.run_id,
            report: r.report,
            createdAt: r.created_at,
          })),
        },
      },
    })
  )
}
