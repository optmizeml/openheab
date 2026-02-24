/**
 * Public Brief Artifact (POS Brief — shareable without personal details)
 * /r/brief/[id]
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function BriefArtifactPage({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('public_artifacts')
    .select('id, type, payload_json, public_url')
    .eq('id', params.id)
    .eq('type', 'brief')
    .single()

  if (!data || !data.public_url) notFound()

  const p = (data.payload_json as Record<string, unknown>) || {}
  const content = (p.content as string) || ''

  return (
    <div className="min-h-screen bg-slate-50 p-6 flex flex-col items-center">
      <div className="w-full max-w-md bg-white rounded-lg border border-slate-200 shadow-sm p-6 prose prose-sm">
        <div className="whitespace-pre-wrap">{content}</div>
      </div>
      <footer className="mt-8 text-center">
        <Link href="/onboarding/simple" className="text-xs text-slate-500 hover:text-slate-700">
          Powered by ExecuteOS
        </Link>
      </footer>
    </div>
  )
}
