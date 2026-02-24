/**
 * Public Before/After Artifact
 * /r/before-after/[id]
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function BeforeAfterArtifactPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('public_artifacts')
    .select('id, type, payload_json, public_url')
    .eq('id', params.id)
    .eq('type', 'before_after')
    .single()

  if (!data || !data.public_url) notFound()

  const p = (data.payload_json as Record<string, unknown>) || {}
  const inputSummary = (p.input_summary as string) || ''
  const outputPreview = (p.output_preview as string) || ''

  return (
    <div className="min-h-screen bg-slate-50 p-6 flex flex-col items-center">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-4">
        {inputSummary && (
          <div>
            <h2 className="text-sm font-medium text-slate-500 mb-2">Input</h2>
            <p className="text-slate-700 text-sm">{inputSummary}</p>
          </div>
        )}
        {outputPreview && (
          <div>
            <h2 className="text-sm font-medium text-slate-500 mb-2">Output</h2>
            <p className="text-slate-700 text-sm">{outputPreview}</p>
          </div>
        )}
        <p className="text-xs text-slate-500">Handled by ExecuteOS</p>
      </div>
      <footer className="mt-8 text-center">
        <Link href="/onboarding/simple" className="text-xs text-slate-500 hover:text-slate-700">
          Powered by ExecuteOS
        </Link>
      </footer>
    </div>
  )
}
