/**
 * ExecutionOS V5 — Create browser task. Device auth. Step limit and idempotency.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { BROWSER_STEP_LIMIT_MAX, isDomainAllowedForSystem } from '@/lib/sidecar/browser-domain-allowlist'
import { isValidSelector } from '@/lib/sidecar/browser-selector-registry'
import { handleLayoutDrift, isDomainTemplateDisabled } from '@/lib/v11/chaos-guard'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const BROWSER_TASK_TIMEOUT_MS = 40000 // V8: 40s hard cap

export async function POST(request: NextRequest) {
  const timeoutController = new AbortController()
  const timeoutId = setTimeout(() => timeoutController.abort(), BROWSER_TASK_TIMEOUT_MS)
  
  try {
    const authHeader = request.headers.get('authorization')
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const payload = await verifyDeviceToken(authHeader)
    if (!payload?.orgId || !payload?.deviceId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as {
      subject_hash?: string
      target_system?: string
      action_family?: string
      step_limit?: number
      idempotency_key?: string
      required_scopes?: string[]
      selector?: string // V6: selector must be in registry
    }
    const subject_hash = typeof body.subject_hash === 'string' ? body.subject_hash.slice(0, 128) : ''
    const target_system = typeof body.target_system === 'string' ? body.target_system.slice(0, 64) : ''
    const action_family = typeof body.action_family === 'string' ? body.action_family.slice(0, 64) : ''
    const step_limit = typeof body.step_limit === 'number' && body.step_limit >= 1 && body.step_limit <= BROWSER_STEP_LIMIT_MAX ? body.step_limit : 10
    const idempotency_key = typeof body.idempotency_key === 'string' ? body.idempotency_key.slice(0, 256) : `browser:${Date.now()}`
    const required_scopes = Array.isArray(body.required_scopes) ? body.required_scopes.slice(0, 20) : []

    if (!subject_hash || !target_system || !action_family) {
      return NextResponse.json({ error: 'subject_hash, target_system, action_family required' }, { status: 400 })
    }
    if (!isDomainAllowedForSystem(target_system)) {
      return NextResponse.json({ error: 'target_system not allowed for browser tasks' }, { status: 400 })
    }
    
    // V11: Check if domain template is disabled (layout drift suppression)
    const service = createServiceClient()
    const domainDisabled = await isDomainTemplateDisabled(service, payload.orgId, target_system)
    if (domainDisabled) {
      return NextResponse.json(
        { error: 'Site layout changed. Update required.', error_code: 'LAYOUT_DRIFT' },
        { status: 403 }
      )
    }
    
    // V6: Validate selector is in registry (reject free-form CSS)
    if (body.selector) {
      const isValid = await isValidSelector(service, target_system, body.selector)
      if (!isValid) {
        return NextResponse.json({ error: 'Selector not in registry. Only predefined selectors allowed.' }, { status: 400 })
      }
    }
    
    // V11: Check layout drift and handle if needed
    const layoutDrift = await handleLayoutDrift(service, payload.orgId, target_system)
    if (layoutDrift.disabled) {
      return NextResponse.json(
        { error: layoutDrift.message || 'Site layout changed. Update required.', error_code: 'LAYOUT_DRIFT' },
        { status: 403 }
      )
    }
    
    // V5.1: Check if this is first use of target_system for this org (requires explicit approval)
    const { data: existing } = await service
      .from('browser_tasks')
      .select('id')
      .eq('organization_id', payload.orgId)
      .eq('target_system', target_system)
      .neq('status', 'failed')
      .limit(1)
      .maybeSingle()
    const isFirstUse = !existing
    if (isFirstUse) {
      // Check for pending approval for this target_system
      const { data: approval } = await service
        .from('operator_approvals')
        .select('id')
        .eq('organization_id', payload.orgId)
        .eq('approval_type', 'enable_scope')
        .eq('status', 'pending')
        .or(`explanation->>'target_system'.eq.${target_system}`)
        .limit(1)
        .maybeSingle()
      if (!approval) {
        return NextResponse.json(
          { error: 'First use requires approval', approval_required: true, target_system },
          { status: 403 }
        )
      }
    }

    const now = new Date().toISOString()
    const { data: row, error } = await service
      .from('browser_tasks')
      .insert({
        organization_id: payload.orgId,
        device_id: payload.deviceId,
        subject_hash,
        target_system,
        action_family,
        status: 'queued',
        step_limit,
        idempotency_key,
        required_scopes,
        updated_at: now,
      })
      .select('id, status')
      .single()

    if (error || !row) {
      return NextResponse.json({ error: 'Failed to create task' }, { status: 500 })
    }

    clearTimeout(timeoutId)
    return NextResponse.json({ task_id: (row as { id: string }).id, status: 'queued' })
  } catch (e) {
    clearTimeout(timeoutId)
    if (timeoutController.signal.aborted) {
      return NextResponse.json({ error: 'Request timed out. Please try again.', error_code: 'TIMEOUT' }, { status: 408 })
    }
    console.error('[BrowserTask]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
