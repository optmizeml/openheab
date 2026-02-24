/**
 * ORG EXPORTS — Audit and evidence export UI
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function ExportsPage({ params }: PageProps) {
  const { id: organizationId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    notFound()
  }

  // Check admin role
  const { data: member } = await supabase
    .from('organization_members')
    .select('role')
    .eq('organization_id', organizationId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!member || member.role !== 'admin') {
    notFound()
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'

  return (
    <div className="min-h-screen bg-white p-6">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-medium text-slate-900">Exports</h1>
          <Link
            href={`/org/${organizationId}/integrations/execution`}
            className="text-sm text-slate-600 underline"
          >
            Back
          </Link>
        </div>

        <section className="border-b border-slate-200 pb-6">
          <h2 className="text-sm font-medium text-slate-700 mb-4">Audit Log</h2>
          <p className="text-sm text-slate-600 mb-4">
            Export execution feed events and runs. Includes redacted summaries (no secrets).
          </p>
          <div className="flex gap-4">
            <a
              href={`${baseUrl}/api/org/${organizationId}/export/audit?format=json`}
              className="px-4 py-2 bg-slate-900 text-white rounded text-sm hover:bg-slate-800"
              download
            >
              Export JSON
            </a>
            <a
              href={`${baseUrl}/api/org/${organizationId}/export/audit?format=csv`}
              className="px-4 py-2 bg-slate-900 text-white rounded text-sm hover:bg-slate-800"
              download
            >
              Export CSV
            </a>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-medium text-slate-700 mb-4">Evidence Bundle</h2>
          <p className="text-sm text-slate-600 mb-4">
            Export verify JSON, receipt envelope, and reference block for a specific execution event.
          </p>
          <form
            action={`${baseUrl}/api/org/${organizationId}/export/evidence`}
            method="GET"
            className="space-y-4"
          >
            <div>
              <label className="block text-sm text-slate-700 mb-2">
                Execution Event ID
              </label>
              <input
                type="text"
                name="executionEventId"
                required
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
                placeholder="123e4567-e89b-12d3-a456-426614174000"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 text-white rounded text-sm hover:bg-slate-800"
            >
              Export Evidence
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
