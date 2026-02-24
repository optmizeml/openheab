/**
 * ATTESTATION & ENFORCEMENT LAYER - Webhook Subscriptions API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { createWebhookSubscription } from '@/lib/attestation/webhook-delivery'
import type { WebhookEventType } from '@/lib/attestation/webhook-delivery'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    const { data: subscriptions } = await supabase
      .from('webhook_subscriptions')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })

    return NextResponse.json({
      success: true,
      subscriptions: (subscriptions || []).map(s => ({
        id: s.id,
        webhookUrl: s.webhook_url,
        eventTypes: s.event_types || [],
        isActive: s.is_active,
        lastDeliveryAt: s.last_delivery_at,
        lastDeliveryStatus: s.last_delivery_status,
        failureCount: s.failure_count,
      })),
    })
  } catch (error) {
    console.error('Failed to get webhooks:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id
    const body = await request.json()

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member || !['owner', 'admin'].includes(member.role)) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    const subscription = await createWebhookSubscription(organizationId, {
      webhookUrl: body.webhookUrl,
      eventTypes: body.eventTypes as WebhookEventType[],
      subscriberOrganizationId: body.subscriberOrganizationId,
    })

    return NextResponse.json({
      success: true,
      subscription: {
        id: subscription.id,
        webhookUrl: subscription.webhookUrl,
        eventTypes: subscription.eventTypes,
        secret: subscription.secret, // Return secret only on creation
      },
    })
  } catch (error) {
    console.error('Failed to create webhook:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
