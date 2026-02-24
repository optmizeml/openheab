/**
 * OUTCOME OWNERSHIP MODE — Page
 * 
 * Primary user-facing experience showing owned outcomes.
 */

import { OwnedOutcomes } from '@/components/oom/owned-outcomes'

export default async function OutcomesPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: organizationId } = await params

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-6xl mx-auto py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">Owned Outcomes</h1>
          <p className="text-gray-600">
            ExecutionOS maintains permanent responsibility over these outcomes.
            Each outcome is backed by protocol truth and canonical proof.
          </p>
        </div>

        <OwnedOutcomes organizationId={organizationId} />
      </div>
    </div>
  )
}
