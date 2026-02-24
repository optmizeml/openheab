'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export function CounterpartyIntegrationsClient({
  organizationId,
  organizationName,
  deliveries,
}: {
  organizationId: string
  organizationName: string
  deliveries: Array<{
    id: string
    destination_type: string
    status: string
    attempts: number
    next_retry_at: string | null
    last_error: string | null
    created_at: string
  }>
}) {
  const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const preCheckSnippet = `const res = await fetch('${baseUrl}/api/authority/pre-check', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer YOUR_API_KEY' },
  body: JSON.stringify({
    external_system: 'xero',
    intended_action: 'pay',
    subject_type: 'invoice',
    subject_fingerprint: fingerprint,
    organization_id: '${organizationId}',
  }),
})
const { decision, reason_code } = await res.json()
if (decision !== 'allow') return { status: 202, body: { reason_code } })`

  const webhookVerifySnippet = `import { verifyExecutionOSWebhook } from '@executionos/counterparty'
const valid = verifyExecutionOSWebhook(
  Object.fromEntries(request.headers.entries()),
  await request.text(),
  process.env.WEBHOOK_SECRET
)
if (!valid.valid) return new Response('Invalid', { status: 401 })`

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Credentials</CardTitle>
          <p className="text-sm text-slate-500">Use existing API key from Integrations. Webhook secret: set in env (WEBHOOK_SECRET) and use when registering subscriptions.</p>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pre-check example</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="bg-slate-900 text-slate-100 p-4 rounded text-xs overflow-x-auto whitespace-pre-wrap">{preCheckSnippet}</pre>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => navigator.clipboard.writeText(preCheckSnippet)}
          >
            Copy
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Webhook verify example</CardTitle>
        </CardHeader>
        <CardContent>
          <pre className="bg-slate-900 text-slate-100 p-4 rounded text-xs overflow-x-auto whitespace-pre-wrap">{webhookVerifySnippet}</pre>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => navigator.clipboard.writeText(webhookVerifySnippet)}
          >
            Copy
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Last 10 deliveries</CardTitle>
          <p className="text-sm text-slate-500">Retries and errors for outbound webhooks / BTN broadcast.</p>
        </CardHeader>
        <CardContent>
          {deliveries.length === 0 ? (
            <p className="text-slate-500 text-sm">No deliveries yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {deliveries.map((d) => (
                <li key={d.id} className="flex justify-between items-start border-b pb-2">
                  <span>
                    <span className="font-medium">{d.destination_type}</span>
                    <span className={d.status === 'failed' ? ' text-red-600' : d.status === 'sent' ? ' text-green-600' : ''}> — {d.status}</span>
                    {d.attempts > 0 && <span> ({d.attempts} attempts)</span>}
                  </span>
                  <span className="text-slate-500">{new Date(d.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
