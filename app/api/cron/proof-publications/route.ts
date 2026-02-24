/**
 * PROOF PUBLICATIONS DISPATCHER — Cron Job
 * 
 * Processes proof_publications directly with status machine and self-healing.
 * Handles both planned (no delivery_id) and queued (with delivery_id) publications.
 */

import { createClient } from '@/lib/supabase/server'
import { enqueueDelivery, recordDeliveryOutcome } from '@/lib/deliveries/queue'
import { getAdapter } from '@/lib/proof-propagation/adapters/registry'
import { markPublicationOutcome } from '@/lib/proof-propagation/engine'
import { incrementProtocolMetric } from '@/lib/invariants/metrics'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

const MAX_ATTEMPTS = 12
const BASE_DELAY_MS = 1000

function nextRetryAt(attempt: number): string {
  const delay = BASE_DELAY_MS * Math.pow(2, attempt)
  const cap = 30 * 60 * 1000 // 30 minutes
  const jitter = Math.random() * 1000
  const delayMs = Math.min(delay, cap) + jitter
  return new Date(Date.now() + delayMs).toISOString()
}

export async function GET(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const supabase = await createClient()
  let processed = 0
  let succeeded = 0
  let failed = 0
  let skipped = 0
  let enqueued = 0

  // Get publications that need processing: planned, queued, or failed (with next_retry_at <= now)
  const now = new Date().toISOString()
  const { data: publications } = await supabase
    .from('proof_publications')
    .select('*')
    .in('status', ['planned', 'queued', 'failed'])
    .or(`next_retry_at.is.null,next_retry_at.lte.${now}`)
    .limit(50)
    .order('created_at', { ascending: true })

  if (!publications || publications.length === 0) {
    return new Response(
      JSON.stringify({ processed: 0, succeeded: 0, failed: 0, skipped: 0, enqueued: 0 }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  }

  for (const pub of publications) {
    processed++

    try {
      // Lock row (optimistic locking via status check)
      const { data: lockedPub } = await supabase
        .from('proof_publications')
        .select('*')
        .eq('id', pub.id)
        .eq('status', pub.status) // Only update if status unchanged
        .single()

      if (!lockedPub || lockedPub.status !== pub.status) {
        // Row was updated by another process, skip
        continue
      }

      // Phase 1: If planned and no delivery_id, enqueue delivery
      if (pub.status === 'planned' && !pub.delivery_id) {
        try {
          // Reconstruct payload from publication record
          const detailJson = (pub.detail_json || {}) as Record<string, unknown>
          const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
          const verifyUrl = `${baseUrl}/verify/event/${pub.execution_event_id}`

          const payload = {
            type: 'executionos.proof.reference',
            execution_event_id: pub.execution_event_id,
            verify_url: verifyUrl,
            idempotency_key: pub.idempotency_key,
            organizationId: pub.organization_id,
            subject: {
              type: 'proof_publication',
              fingerprint: pub.idempotency_key,
            },
            data: {
              system_name: pub.system_name,
              target_type: pub.target_type,
              target_fingerprint: pub.target_fingerprint,
              publication_type: pub.publication_type,
              template_key: detailJson.template_key || 'default_publication',
              rendered_body: detailJson.rendered_body || '',
              closure_block: detailJson.closure_block,
            },
            _ppe_intent: {
              systemName: pub.system_name,
              targetType: pub.target_type,
              targetFingerprint: pub.target_fingerprint,
              publicationType: pub.publication_type,
              renderedBody: detailJson.rendered_body || '',
              executionEventId: pub.execution_event_id,
              verifyUrl,
              templateKey: detailJson.template_key || 'default_publication',
            },
            occurredAt: new Date().toISOString(),
          }

          const deliverySecret = process.env.EXECUTIONOS_DELIVERY_SECRET || process.env.EXECUTIONOS_LEDGER_SIGNING_SECRET
          const deliveryId = await enqueueDelivery({
            organizationId: pub.organization_id,
            destinationType: 'webhook',
            destinationUrl: `ppe://${pub.system_name}/${pub.target_type}/${pub.target_fingerprint}`,
            payload,
            idempotencyKey: pub.idempotency_key,
            secret: deliverySecret || undefined,
          })

          // Update publication to queued with delivery_id
          await supabase
            .from('proof_publications')
            .update({
              status: 'queued',
              delivery_id: deliveryId,
              updated_at: new Date().toISOString(),
            })
            .eq('id', pub.id)

          enqueued++
          continue
        } catch (error: unknown) {
          const errMsg = error instanceof Error ? error.message : 'enqueue_failed'
          await supabase
            .from('proof_publications')
            .update({
              last_error: errMsg,
              attempts: (pub.attempts || 0) + 1,
              next_retry_at: nextRetryAt(pub.attempts || 0),
              updated_at: new Date().toISOString(),
            })
            .eq('id', pub.id)
          continue
        }
      }

      // Phase 2: If queued (or failed with delivery_id), process via adapter
      if (pub.status === 'queued' || (pub.status === 'failed' && pub.delivery_id)) {
        // Check if delivery exists and is still pending
        if (pub.delivery_id) {
          const { data: delivery } = await supabase
            .from('deliveries')
            .select('status')
            .eq('id', pub.delivery_id)
            .single()

          if (delivery && (delivery.status === 'sent' || delivery.status === 'completed')) {
            // Delivery already processed, mark publication as sent
            await supabase
              .from('proof_publications')
              .update({
                status: 'sent',
                sent_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              })
              .eq('id', pub.id)
            succeeded++
            continue
          }
        }

        // Process via adapter
        const adapter = getAdapter(pub.system_name)
        if (!adapter) {
          await markPublicationOutcome(pub.idempotency_key, 'failed', `No adapter for system: ${pub.system_name}`)
          failed++
          continue
        }

        if (!adapter.supports(pub.target_type)) {
          await markPublicationOutcome(pub.idempotency_key, 'failed', `Adapter does not support target type: ${pub.target_type}`)
          failed++
          continue
        }

        // Get target config
        const isDefault = (pub.detail_json as any)?.template_key === 'default_publication'
        let target: { config_ref?: string | null } | null = null

        if (isDefault) {
          const { data: connection } = await supabase
            .from('org_connections')
            .select('id, metadata')
            .eq('organization_id', pub.organization_id)
            .eq('system_name', pub.system_name)
            .eq('status', 'active')
            .limit(1)
            .maybeSingle()

          if (!connection) {
            await markPublicationOutcome(pub.idempotency_key, 'failed', 'Connection not found or inactive')
            failed++
            continue
          }
          target = { config_ref: connection.id }
        } else {
          const { data: proofTarget } = await supabase
            .from('proof_targets')
            .select('*')
            .eq('organization_id', pub.organization_id)
            .eq('system_name', pub.system_name)
            .eq('target_type', pub.target_type)
            .eq('target_fingerprint', pub.target_fingerprint)
            .eq('enabled', true)
            .limit(1)
            .maybeSingle()

          if (!proofTarget) {
            await markPublicationOutcome(pub.idempotency_key, 'failed', 'Target not found or disabled')
            failed++
            continue
          }
          target = proofTarget
        }

        // Get execution event for finality/reliance
        const { data: execEvent } = await supabase
          .from('execution_events')
          .select('finality_level, reliance_level, state, canonical')
          .eq('execution_event_id', pub.execution_event_id)
          .limit(1)
          .maybeSingle()

        const detailJson = (pub.detail_json || {}) as Record<string, unknown>
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
        const verifyUrl = `${baseUrl}/verify/event/${pub.execution_event_id}`

        // Publish via adapter (with reference injection)
        const closureBlock = detailJson.closure_block as string | undefined
        const { wrapAdapterWithReferenceInjection } = await import('@/lib/reference/adapter-wrapper')
        const result = await wrapAdapterWithReferenceInjection(
          adapter,
          {
            organizationId: pub.organization_id,
            target: {
              type: pub.target_type,
              fingerprint: pub.target_fingerprint,
              configRef: target?.config_ref || undefined,
            },
            publication: {
              type: pub.publication_type as 'comment' | 'field_update' | 'attachment' | 'message',
              renderedBody: closureBlock || (detailJson.rendered_body as string) || '',
              executionEventId: pub.execution_event_id,
              verifyUrl,
            },
            payload: {
              idempotency_key: pub.idempotency_key,
              data: {
                closure_block: closureBlock,
              },
              finality: execEvent?.finality_level || 'firm',
              reliance: execEvent?.reliance_level || 'advisory',
            },
          },
          {
            organizationId: pub.organization_id,
            connectionId: target?.config_ref || null,
            executionEventId: pub.execution_event_id,
            finality: execEvent?.finality_level || 'firm',
            state: execEvent?.state || 'unknown',
            canonical: execEvent?.canonical || false,
            reliance: execEvent?.reliance_level || 'advisory',
            verifyUrl,
            receiptHash: detailJson.receipt_hash as string | undefined,
          }
        )

        // Record outcome
        if (result.status === 'sent') {
          await markPublicationOutcome(
            pub.idempotency_key,
            'sent',
            undefined,
            result.externalReceiptId
          )
          if (pub.delivery_id) {
            await recordDeliveryOutcome(pub.delivery_id, true)
          }
          // Record sent metric
          const isDefault = (pub.detail_json as any)?.template_key === 'default_publication'
          if (isDefault) {
            await incrementProtocolMetric({
              metricName: 'default_publications_sent_7d',
              organizationId: pub.organization_id,
              externalSystem: pub.system_name,
            })
          }
          succeeded++
        } else if (result.status === 'skipped_idempotent') {
          await markPublicationOutcome(
            pub.idempotency_key,
            'skipped_idempotent',
            undefined,
            result.externalReceiptId
          )
          if (pub.delivery_id) {
            await recordDeliveryOutcome(pub.delivery_id, true)
          }
          skipped++
        } else {
          // Failed: retry with backoff or mark as failed after max attempts
          const attempts = (pub.attempts || 0) + 1
          if (attempts >= MAX_ATTEMPTS) {
            await markPublicationOutcome(pub.idempotency_key, 'failed', result.error)
            // Record failed metric
            const isDefault = (pub.detail_json as any)?.template_key === 'default_publication'
            if (isDefault) {
              await incrementProtocolMetric({
                metricName: 'default_publications_failed_7d',
                organizationId: pub.organization_id,
                externalSystem: pub.system_name,
              })
            }
            failed++
          } else {
            await supabase
              .from('proof_publications')
              .update({
                status: 'failed',
                attempts,
                next_retry_at: nextRetryAt(attempts),
                last_error: result.error,
                updated_at: new Date().toISOString(),
              })
              .eq('id', pub.id)
            failed++
          }
        }
      }
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error'
      const attempts = (pub.attempts || 0) + 1
      if (attempts >= MAX_ATTEMPTS) {
        await markPublicationOutcome(pub.idempotency_key, 'failed', errMsg)
        failed++
      } else {
        await supabase
          .from('proof_publications')
          .update({
            status: 'failed',
            attempts,
            next_retry_at: nextRetryAt(attempts),
            last_error: errMsg,
            updated_at: new Date().toISOString(),
          })
          .eq('id', pub.id)
        failed++
      }
    }
  }

  return new Response(
    JSON.stringify({
      processed,
      succeeded,
      failed,
      skipped,
      enqueued,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  )
}
