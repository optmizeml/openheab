/**
 * PUBLIC RECEIPT — Minimal receipt verification page (SSR, no auth, no tracking).
 * Renders factual state/finality/reliance and verify link.
 */

import { notFound } from 'next/navigation'
import { getPublicReceiptPayload } from '@/lib/public-receipt'
import { createServiceClient } from '@/lib/supabase/service'
import { computeCompatibilityContract } from '@/lib/compatibility/compute'
import { headers } from 'next/headers'

export const dynamic = 'force-dynamic'
export const revalidate = 0

interface PageProps {
  params: Promise<{ receiptHash: string }>
}

export default async function PublicReceiptPage({ params }: PageProps) {
  const { receiptHash } = await params
  const data = await getPublicReceiptPayload(decodeURIComponent(receiptHash ?? ''))
  if (!data.found) notFound()
  const state = (data.state ?? {}) as { state?: string; finality?: string; canonical?: boolean | null; reliance?: string }
  const base = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const verifyUrl = data.verify_event_url
    ? (data.verify_event_url.startsWith('http') ? data.verify_event_url : `${base}${data.verify_event_url}`)
    : (data.execution_event_id ? `${base}/verify/event/${data.execution_event_id}` : null)

  // Get compatibility contract if execution_event_id available
  let compatibilityContract: {
    behavior_mode: string
    authority: string
    consistency: number
    valid_for_seconds: number
  } | null = null
  if (data.execution_event_id) {
    try {
      const supabase = createServiceClient()
      const { data: event } = await supabase
        .from('execution_events')
        .select('organization_id')
        .eq('execution_event_id', data.execution_event_id)
        .maybeSingle()

      if (event?.organization_id) {
        const contract = await computeCompatibilityContract(supabase, event.organization_id)
        compatibilityContract = {
          behavior_mode: contract.behavior_mode,
          authority: contract.behavior_mode === 'delegate' || contract.behavior_mode === 'rely' ? 'authoritative' : 'advisory',
          consistency: Math.round(contract.guarantees.temporal_stability * 10000) / 100,
          valid_for_seconds: contract.validity_window_seconds,
        }
      }
    } catch {
      // best-effort
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <h1 className="text-2xl font-semibold text-slate-900">Receipt verification</h1>

        {/* Reference Block */}
        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-4">Reference</h2>
          <div className="border border-slate-200 rounded p-4 bg-gray-50 font-mono text-sm">
            <div className="select-all space-y-1">
              <div><strong>REFERENCE</strong></div>
              {data.execution_event_id && <div>Event: {data.execution_event_id}</div>}
              {state.state && <div>State: {state.state}</div>}
              {state.finality && <div>Finality: {state.finality}</div>}
              <div>Canonical: {state.canonical == null ? '—' : state.canonical ? 'Yes' : 'No'}</div>
              {state.reliance && <div>Reliance: {state.reliance}</div>}
              {verifyUrl && <div>Verify: {verifyUrl}</div>}
              {receiptHash && <div>Hash: {receiptHash}</div>}
            </div>
          </div>
        </section>

        {/* Compatibility Contract Snapshot */}
        {compatibilityContract && (
          <section>
            <h2 className="text-lg font-medium text-slate-800 mb-4">Compatibility contract snapshot</h2>
            <div className="border border-slate-200 rounded p-4 bg-gray-50 font-mono text-sm">
              <div className="select-all space-y-1">
                <div>Behavior: {compatibilityContract.behavior_mode}</div>
                <div>Authority: {compatibilityContract.authority}</div>
                <div>Consistency: {compatibilityContract.consistency}%</div>
                <div>Valid-For: {compatibilityContract.valid_for_seconds}s</div>
              </div>
            </div>
          </section>
        )}

        {/* Receipt Details */}
        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-4">Receipt details</h2>
          <dl className="space-y-2 text-sm border border-slate-200 rounded p-4 bg-white">
            <div>
              <dt className="text-slate-500">Finality</dt>
              <dd className="text-slate-900">{state.finality ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Canonical</dt>
              <dd className="text-slate-900">{state.canonical == null ? '—' : state.canonical ? 'Yes' : 'No'}</dd>
            </div>
            {state.reliance != null && (
              <div>
                <dt className="text-slate-500">Reliance</dt>
                <dd className="text-slate-900">{state.reliance}</dd>
              </div>
            )}
            {data.signature_valid != null && (
              <div>
                <dt className="text-slate-500">Signature</dt>
                <dd className="text-slate-900">{data.signature_valid ? 'Valid' : 'Invalid'}</dd>
              </div>
            )}
          </dl>
          {verifyUrl && (
            <p className="mt-4">
              <a href={verifyUrl} className="text-sky-600 underline">
                Verify event
              </a>
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
