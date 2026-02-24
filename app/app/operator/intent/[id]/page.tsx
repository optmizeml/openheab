/**
 * ExecutionOS v3.1 — Intent page. Title, state, stability %, last action, single interruption button.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { createServiceClient } from '@/lib/supabase/service'
import { computeIntentState } from '@/lib/operator/operator-state'

export const dynamic = 'force-dynamic'

export default async function IntentPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: intentId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle()
  const orgId = (member as { organization_id?: string } | null)?.organization_id
  if (!orgId) notFound()

  const service = createServiceClient()
  const { data: intent } = await service
    .from('intents')
    .select('id, organization_id, subject_hash, subject_type, subject_fingerprint, active, authority_granted, intent_type')
    .eq('id', intentId)
    .eq('organization_id', orgId)
    .single()

  if (!intent) notFound()

  const intentRow = intent as {
    id: string
    organization_id: string
    subject_hash: string
    subject_type: string
    subject_fingerprint: string
    active: boolean
    authority_granted: boolean
  }

  let lastFeedSummary: string | null = null
  const { data: lastFeed } = await service
    .from('execution_feed_events')
    .select('human_summary')
    .eq('organization_id', orgId)
    .eq('subject_type', intentRow.subject_type)
    .eq('subject_fingerprint', intentRow.subject_fingerprint)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (lastFeed?.human_summary) lastFeedSummary = lastFeed.human_summary as string

  const { count: interruptionsCount } = await service
    .from('execution_feed_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', orgId)
    .eq('subject_type', intentRow.subject_type)
    .eq('subject_fingerprint', intentRow.subject_fingerprint)
    .eq('status', 'blocked')
    .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())

  const status = await computeIntentState(service, intentRow, {
    lastFeedSummary,
    interruptionsCount: interruptionsCount ?? 0,
  })

  const title = `${intentRow.subject_type} — ${status.state}`

  return (
    <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
      <p className="text-sm text-slate-500 mb-2">
        <Link href="/app/operator">Operator</Link>
      </p>
      <h1 className="text-lg font-medium text-slate-900 mb-4">{title}</h1>
      <dl className="space-y-2 text-sm text-slate-700 mb-6">
        <div>
          <dt className="text-slate-500">State</dt>
          <dd>{status.state}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Stability</dt>
          <dd>{Math.round((status.stability_score ?? 0) * 100)}%</dd>
        </div>
        {status.last_action && (
          <div>
            <dt className="text-slate-500">Last action</dt>
            <dd>{status.last_action}</dd>
          </div>
        )}
      </dl>
      {((status.state as string) === 'waiting_user' || (status.state as string) === 'waiting_external' || status.interruptions_count > 0) && (
        <Link
          href="/app/approvals"
          className="block w-full py-3 px-4 bg-slate-900 text-white text-center rounded text-sm"
        >
          Resolve interruption
        </Link>
      )}
    </main>
  )
}
