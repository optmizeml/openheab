/**
 * Public Outcome Artifact (Receipt Card)
 * /r/outcome/[id] — shareable receipt
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function OutcomeArtifactPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('public_artifacts')
    .select('id, type, payload_json, public_url')
    .eq('id', params.id)
    .eq('type', 'receipt')
    .single()

  if (!data || !data.public_url) notFound()

  const p = (data.payload_json as Record<string, unknown>) || {}
  const headline = (p.headline as string) || 'Handled.'
  const bullets = (p.what_happened as string[]) || []
  const proofSummary = (p.proof_summary as string) || ''
  const nextStep = (p.next_step as string) || "You're all set."

  return (
    <div className="min-h-screen bg-slate-50 p-6 flex flex-col items-center">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-sm p-6">
        <h1 className="text-xl font-medium text-slate-900 mb-4">{headline}</h1>
        {bullets.length > 0 && (
          <ul className="list-disc list-inside text-slate-700 space-y-1 mb-4">
            {bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
        )}
        {proofSummary && (
          <p className="text-sm text-slate-600 mb-4">{proofSummary}</p>
        )}
        <p className="text-sm text-slate-500">{nextStep}</p>
      </div>
      <footer className="mt-8 text-center">
        <Link href="/onboarding/simple" className="text-xs text-slate-500 hover:text-slate-700">
          Powered by ExecuteOS
        </Link>
      </footer>
    </div>
  )
}
