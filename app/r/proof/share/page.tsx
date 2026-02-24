/**
 * Public Proof Share Page
 * 
 * Public shareable proof page with:
 * - What was done
 * - Proof (links/IDs/screenshots)
 * - Next steps
 * - Time saved estimate
 * - Share button
 * - Referral link
 */

import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { getRunProofs } from '@/lib/executeos/proofs/bundles'
import { ShareProofPage } from '@/components/executeos/share-proof-page'

export default async function PublicProofSharePage({
  params,
}: {
  params: { slug: string }
}) {
  const supabase = createServiceClient()

  // Get public proof page
  const { data: page, error } = await supabase
    .from('public_proof_pages')
    .select('*')
    .eq('public_slug', params.slug)
    .single()

  if (error || !page) {
    notFound()
  }

  // Get proofs for the run
  const proofs = page.run_id ? await getRunProofs(page.run_id) : []

  // Get run details
  const { data: run } = page.run_id
    ? await supabase
        .from('runs')
        .select('*')
        .eq('id', page.run_id)
        .single()
    : { data: null }

  // Get goal if available
  const { data: goal } = run?.goal_id
    ? await supabase
        .from('goals')
        .select('*')
        .eq('id', run.goal_id)
        .single()
    : { data: null }

  // Increment view count
  await supabase
    .from('public_proof_pages')
    .update({ view_count: (page.view_count || 0) + 1 })
    .eq('id', page.id)

  const { normalizeProofBundle } = await import('@/lib/executeos/proof/normalize')
  const normalized = normalizeProofBundle(page.proof_bundle)
  const proofBundle = normalized.proofAnchors.length > 0 ? { proofAnchors: normalized.proofAnchors } : undefined

  return (
    <ShareProofPage
      page={page}
      proofs={proofs}
      run={run}
      goal={goal}
      slug={params.slug}
      proofBundle={proofBundle}
    />
  )
}
