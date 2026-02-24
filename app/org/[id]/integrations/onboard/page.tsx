/**
 * MASS LAUNCH — Universal onboarding wizard (INTERNAL_UI)
 * Step 1: Connect cloud systems | Step 2: Pair browser | Step 3: Pair desktop runtime | Step 4: Verify
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function OnboardPage({ params }: PageProps) {
  const { id: organizationId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) notFound()

  const { data: orgMember } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle()
  if (!orgMember) notFound()

  const base = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const registerUrl = `${base}/api/sidecar/device/register`

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <h1 className="text-2xl font-semibold text-slate-900">Set up execution</h1>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Step 1: Connect cloud systems</h2>
          <p className="text-sm text-slate-600 mb-2">
            Connect Slack, Jira, Zendesk, Salesforce, or other providers. One-time OAuth or API key.
          </p>
          <Link
            href={`/org/${organizationId}/integrations/connectors`}
            className="inline-block rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            Open connectors
          </Link>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Step 2: Pair browser</h2>
          <p className="text-sm text-slate-600 mb-2">
            Install the Chrome extension, then use a pairing token to register this device.
          </p>
          <p className="text-xs text-slate-500 font-mono bg-slate-100 p-2 rounded break-all">
            Device register: POST {registerUrl}
          </p>
          <p className="text-sm text-slate-600 mt-2">
            Get a pairing token from the execution dashboard (or call POST /api/onboard/pairing-token with your org id). 
            Then POST to the URL above with pairing_token and deviceId (and optional device_label, max 32 chars).
          </p>
          <Link
            href={`/org/${organizationId}/integrations/execution`}
            className="inline-block rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 mt-2"
          >
            Execution dashboard
          </Link>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Step 3: Pair desktop runtime</h2>
          <p className="text-sm text-slate-600 mb-2">
            Run the runtime node locally. Paste the pairing token; it will call device/register with deviceId desktop:&#123;machineHash&#125;.
          </p>
          <pre className="text-xs text-slate-600 bg-slate-100 p-3 rounded overflow-x-auto">
            {`# Set token (runtime calls POST /api/sidecar/device/register with pairing_token)
# deviceId should be desktop:<hash> — hash machine id client-side, do not send raw identifiers.`}
          </pre>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-800 mb-2">Step 4: Verify</h2>
          <p className="text-sm text-slate-600">
            Check status on the execution dashboard: connected devices, last seen, pending finishes.
          </p>
          <Link
            href={`/org/${organizationId}/integrations/execution`}
            className="inline-block rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 mt-2"
          >
            Execution reliability
          </Link>
        </section>

        <p className="text-sm text-slate-500">
          <Link href={`/org/${organizationId}/integrations`} className="underline">Integrations</Link>
        </p>
      </div>
    </div>
  )
}
