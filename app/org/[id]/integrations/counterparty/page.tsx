/**
 * COUNTERPARTY ADOPTION LAYER — Dev experience UI
 * API key, webhook secret, copy-paste snippets, last 10 deliveries, trust tier, response codes.
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { requireOrganizationPermission } from '@/lib/organizations/permissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CounterpartyIntegrationsClient } from '@/components/organizations/counterparty-integrations-client'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function CounterpartyIntegrationsPage({ params }: PageProps) {
  const { id: orgId } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/auth/login')
  try {
    await requireOrganizationPermission(user.id, orgId, 'canManageBilling')
  } catch {
    redirect('/app')
  }

  const { data: org } = await supabase
    .from('organizations')
    .select('name')
    .eq('id', orgId)
    .single()

  const { data: deliveries } = await supabase
    .from('deliveries')
    .select('id, destination_type, status, attempts, next_retry_at, last_error, created_at')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(10)

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900 mb-1">Counterparty integration</h1>
        <p className="text-slate-600 mb-6">
          Require ExecutionOS verification, subscribe to state changes, and optionally auto-accept. Integrate in under an hour.
        </p>

        <CounterpartyIntegrationsClient
          organizationId={orgId}
          organizationName={org?.name ?? 'Workspace'}
          deliveries={deliveries ?? []}
        />

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Response codes (EOV-*)</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>EOV-DENY</strong> — Verification denied; do not proceed.</li>
              <li><strong>EOV-REVIEW</strong> — Manual review required (202).</li>
              <li><strong>EOV-UNAVAILABLE</strong> — Authority check failed; use behaviorWithoutVerification.</li>
              <li><strong>EOV-INVALID_ATTESTATION</strong> — Attestation verification failed.</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
