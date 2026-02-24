/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Test Connection
 * POST /api/connectors/[provider]/test  Body: { orgId } or { organizationId }
 * Read-only API: Slack auth.test, Jira GET /myself, Zendesk GET /api/v2/users/me.json
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { createClient } from '@/lib/supabase/server'
import { getConnectorClient } from '@/lib/execution-connectors/registry'
import { recordConnectorEvent } from '@/lib/execution-connectors/events'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

function redactErrorCode(err: string | undefined): string | undefined {
  if (!err) return undefined
  return err.length > 64 ? err.slice(0, 32) + '…' : err.replace(/token|secret|password/gi, '[REDACTED]')
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ system: string }> }
) {
  try {
    const { system } = await params
    const provider = system.toLowerCase()
    const body = await request.json().catch(() => ({}))
    const organizationId = body.organizationId ?? body.orgId

    if (!organizationId) {
      return errorResponse('Organization ID required (body: orgId or organizationId)', 400)
    }

    await requireOrgMembership(organizationId)

    const supabase = await createClient()
    const { data: connection } = await supabase
      .from('org_connections')
      .select('id, system_name, status')
      .eq('organization_id', organizationId)
      .eq('system_name', provider)
      .single()

    if (!connection) {
      return errorResponse('Connection not found', 404)
    }

    const connId = connection.id
    const client = await getConnectorClient(connId)
    if (!client) {
      await recordConnectorEvent(connId, 'test_fail', { reason: 'no_client', error_code: 'NO_CLIENT' })
      await supabase
        .from('org_connections')
        .update({ status: 'error', last_error_code: 'NO_CLIENT', updated_at: new Date().toISOString() })
        .eq('id', connId)
      return errorResponse('Failed to get connector client', 500)
    }

    // System-specific read-only tests
    let testResult: { ok: boolean; details?: any; error?: string } = { ok: false }
    let lastHealthError: string | undefined
    if (provider === 'google') {
      const googleClient = client as any
      if (typeof googleClient.listLabels === 'function') {
        const labelsResult = await googleClient.listLabels()
        testResult = { ok: labelsResult.labels && labelsResult.labels.length >= 0, details: { labels: labelsResult.labels?.length || 0 } }
      } else {
        const health = await client.healthCheck()
        lastHealthError = health.error
        testResult = { ok: health.healthy, details: { healthy: health.healthy }, error: health.error }
      }
    } else if (provider === 'stripe') {
      const stripeClient = client as any
      if (typeof stripeClient.listInvoices === 'function') {
        const invoicesResult = await stripeClient.listInvoices(5)
        testResult = { ok: invoicesResult.invoices && invoicesResult.invoices.length >= 0, details: { invoices: invoicesResult.invoices?.length || 0 } }
      } else {
        const health = await client.healthCheck()
        lastHealthError = health.error
        testResult = { ok: health.healthy, details: { healthy: health.healthy }, error: health.error }
      }
    } else {
      const health = await client.healthCheck()
      lastHealthError = health.error
      testResult = { ok: health.healthy, details: { healthy: health.healthy }, error: health.error }
    }

    if (testResult.ok) {
      await recordConnectorEvent(connId, 'test_ok', {})
      await supabase
        .from('org_connections')
        .update({
          last_test_at: new Date().toISOString(),
          last_error_code: null,
          status: 'active',
          updated_at: new Date().toISOString(),
        })
        .eq('id', connId)
      return NextResponse.json({ ok: true, details: { ...testResult.details, provider } })
    }

    const errorCode = redactErrorCode(lastHealthError ?? testResult.error) ?? 'TEST_FAIL'
    await recordConnectorEvent(connId, 'test_fail', { error_code: errorCode })
    await supabase
      .from('org_connections')
      .update({
        last_test_at: new Date().toISOString(),
        last_error_code: errorCode,
        status: 'needs_reauth',
        updated_at: new Date().toISOString(),
      })
      .eq('id', connId)

    return NextResponse.json({
      ok: false,
      details: { healthy: false, error_code: errorCode },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to test connection'
    if (msg === 'Unauthorized' || msg.includes('authorized')) {
      return errorResponse(msg, 401)
    }
    console.error('[Connectors] Test failed:', err)
    return errorResponse(msg, 500)
  }
}
