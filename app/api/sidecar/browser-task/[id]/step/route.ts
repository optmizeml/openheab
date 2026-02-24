/**
 * ExecutionOS V5 — Browser task step progress. Device reports progress.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = request.headers.get('authorization')
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const payload = await verifyDeviceToken(authHeader)
    if (!payload?.orgId || !payload?.deviceId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: taskId } = await params
    const body = await request.json().catch(() => ({})) as { status?: string }
    const status = body.status === 'needs_user_action' || body.status === 'completed' || body.status === 'failed' ? body.status : null

    const service = createServiceClient()
    const { data: task } = await service
      .from('browser_tasks')
      .select('id, status, step_limit')
      .eq('id', taskId)
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()

    if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const now = new Date().toISOString()
    if (status) {
      await service
        .from('browser_tasks')
        .update({ status, updated_at: now })
        .eq('id', taskId)
    }

    const response: { ok: boolean; status: string; resume_url?: string; handoff_code?: string } = {
      ok: true,
      status: status ?? (task as { status: string }).status,
    }

    // V5.1: On manual login required, return resume_url and handoff_code
    if (status === 'needs_user_action') {
      const code = crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
      const base = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executionos.com'
      await service.from('operator_handoff_codes').insert({
        code,
        organization_id: payload.orgId,
        redirect_url: `/app/operator/resume?task=${taskId}`,
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      })
      response.resume_url = `${base}/app/operator/resume?code=${code}`
      response.handoff_code = code
    }

    return NextResponse.json(response)
  } catch (e) {
    console.error('[BrowserTaskStep]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
