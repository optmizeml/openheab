import { createServiceClient } from '@/lib/supabase/service'
import { PublicGallery } from '@/components/executeos/public-gallery'

/**
 * Public gallery of shared goals
 * No authentication required
 */
export default async function GalleryPage({
  searchParams,
}: {
  searchParams?: { type?: string }
}) {
  const supabase = createServiceClient()
  const goalType = searchParams?.type

  // Build query
  let query = supabase
    .from('goals')
    .select('*')
    .eq('public', true)
    .in('status', ['completed', 'running'])
    .order('created_at', { ascending: false })
    .limit(50)

  if (goalType && ['GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'].includes(goalType)) {
    query = query.eq('type', goalType)
  }

  const { data: goals } = await query

  // Get metrics for each goal
  const goalIds = (goals || []).map(g => g.id)
  const { data: allMetrics } = goalIds.length > 0
    ? await supabase
        .from('outcome_metrics')
        .select('*')
        .in('goal_id', goalIds)
    : { data: [] }

  // Group metrics by goal_id
  const metricsByGoal: Record<string, any[]> = {}
  for (const metric of allMetrics || []) {
    if (!metricsByGoal[metric.goal_id]) {
      metricsByGoal[metric.goal_id] = []
    }
    metricsByGoal[metric.goal_id].push(metric)
  }

  return (
    <PublicGallery
      goals={goals || []}
      metricsByGoal={metricsByGoal}
      selectedType={goalType}
    />
  )
}
