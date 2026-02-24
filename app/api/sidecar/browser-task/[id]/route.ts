/**
 * ExecutionOS V5 — Browser task status. Device auth. No PII.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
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
    const service = createServiceClient()
    const { data: row } = await service
      .from('browser_tasks')
      .select('id, status, step_limit, target_system, action_family')
      .eq('id', taskId)
      .eq('organization_id', payload.orgId)
      .eq('device_id', payload.deviceId)
      .maybeSingle()

    if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const r = row as { id: string; status: string; step_limit: number; target_system: string; action_family: string }
    return NextResponse.json({
      task_id: r.id,
      status: r.status,
      step_limit: r.step_limit,
      target_system: r.target_system,
      action_family: r.action_family,
    })
  } catch (e) {
    console.error('[BrowserTaskStatus]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
