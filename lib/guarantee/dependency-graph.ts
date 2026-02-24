/**
 * GUARANTEE SYSTEM - Dependency Graph
 * 
 * PHASE 7: Track dependencies and their health
 */

import { createClient } from '@/lib/supabase/server'

export type DependencyType = 'connection' | 'policy' | 'coverage' | 'responsibility'
export type DependencyStatus = 'healthy' | 'weak' | 'broken'

export interface DependencyHealth {
  overallStatus: DependencyStatus
  healthyCount: number
  weakCount: number
  brokenCount: number
  totalCount: number
}

/**
 * Check health of all dependencies for a guarantee
 */
export async function checkDependencies(guaranteeId: string): Promise<DependencyHealth> {
  const supabase = await createClient()

  const { data: dependencies } = await supabase
    .from('guarantee_dependencies')
    .select('*')
    .eq('guarantee_id', guaranteeId)

  if (!dependencies || dependencies.length === 0) {
    return {
      overallStatus: 'healthy',
      healthyCount: 0,
      weakCount: 0,
      brokenCount: 0,
      totalCount: 0,
    }
  }

  // Check each dependency
  const healthChecks = await Promise.all(
    dependencies.map(dep => checkDependencyHealth(dep))
  )

  // Update dependency statuses
  for (let i = 0; i < dependencies.length; i++) {
    const newStatus = healthChecks[i]
    if (newStatus !== dependencies[i].status) {
      await supabase
        .from('guarantee_dependencies')
        .update({
          status: newStatus,
          last_checked_at: new Date().toISOString(),
        })
        .eq('id', dependencies[i].id)
    }
  }

  // Calculate overall health
  const healthyCount = healthChecks.filter(s => s === 'healthy').length
  const weakCount = healthChecks.filter(s => s === 'weak').length
  const brokenCount = healthChecks.filter(s => s === 'broken').length

  let overallStatus: DependencyStatus = 'healthy'
  if (brokenCount > 0) {
    overallStatus = 'broken'
  } else if (weakCount > 0) {
    overallStatus = 'weak'
  }

  return {
    overallStatus,
    healthyCount,
    weakCount,
    brokenCount,
    totalCount: dependencies.length,
  }
}

/**
 * Check health of a single dependency
 */
async function checkDependencyHealth(dependency: any): Promise<DependencyStatus> {
  const supabase = await createClient()

  switch (dependency.dependency_type) {
    case 'connection':
      // Check if connector is still connected
      const { data: connector } = await supabase
        .from('connectors')
        .select('status')
        .eq('id', dependency.dependency_id)
        .single()

      if (!connector || connector.status !== 'connected') {
        return dependency.required ? 'broken' : 'weak'
      }
      return 'healthy'

    case 'policy':
      // Check if policy still exists and is active
      const { data: policy } = await supabase
        .from('user_policies')
        .select('id')
        .eq('id', dependency.dependency_id)
        .single()

      if (!policy) {
        return dependency.required ? 'broken' : 'weak'
      }
      return 'healthy'

    case 'coverage':
      // Check if coverage surface is still connected
      const { data: coverage } = await supabase
        .from('coverage_surfaces')
        .select('status')
        .eq('id', dependency.dependency_id)
        .single()

      if (!coverage || coverage.status !== 'connected') {
        return dependency.required ? 'broken' : 'weak'
      }
      return 'healthy'

    case 'responsibility':
      // Check if responsibility is still active
      const { data: responsibility } = await supabase
        .from('responsibilities')
        .select('state')
        .eq('id', dependency.dependency_id)
        .single()

      if (!responsibility || responsibility.state === 'failed') {
        return dependency.required ? 'broken' : 'weak'
      }
      if (responsibility.state === 'under_converting') {
        return 'weak'
      }
      return 'healthy'

    default:
      return 'weak'
  }
}

/**
 * Add a dependency to a guarantee
 */
export async function addDependency(
  guaranteeId: string,
  dependency: {
    type: DependencyType
    dependencyId: string
    required?: boolean
  }
): Promise<void> {
  const supabase = await createClient()

  // Check if dependency already exists
  const { data: existing } = await supabase
    .from('guarantee_dependencies')
    .select('id')
    .eq('guarantee_id', guaranteeId)
    .eq('dependency_type', dependency.type)
    .eq('dependency_id', dependency.dependencyId)
    .single()

  if (existing) {
    return // Already exists
  }

  // Check initial health
  const initialHealth = await checkDependencyHealth({
    dependency_type: dependency.type,
    dependency_id: dependency.dependencyId,
    required: dependency.required ?? true,
  })

  await supabase
    .from('guarantee_dependencies')
    .insert({
      guarantee_id: guaranteeId,
      dependency_type: dependency.type,
      dependency_id: dependency.dependencyId,
      required: dependency.required ?? true,
      status: initialHealth,
    })
}

/**
 * Remove a dependency
 */
export async function removeDependency(
  guaranteeId: string,
  dependencyType: DependencyType,
  dependencyId: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('guarantee_dependencies')
    .delete()
    .eq('guarantee_id', guaranteeId)
    .eq('dependency_type', dependencyType)
    .eq('dependency_id', dependencyId)
}

/**
 * Auto-discover dependencies for a guarantee
 */
export async function discoverDependencies(guaranteeId: string): Promise<void> {
  const supabase = await createClient()

  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('*')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  // Discover based on guarantee type and scope
  const userId = guarantee.user_id

  // Add connection dependencies
  const { data: connectors } = await supabase
    .from('connectors')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'connected')

  for (const connector of connectors || []) {
    await addDependency(guaranteeId, {
      type: 'connection',
      dependencyId: connector.id,
      required: false, // Connections are helpful but not always required
    })
  }

  // Add policy dependencies
  const { data: policies } = await supabase
    .from('user_policies')
    .select('id')
    .eq('user_id', userId)

  for (const policy of policies || []) {
    await addDependency(guaranteeId, {
      type: 'policy',
      dependencyId: policy.id,
      required: true, // Policies are required for guarantees
    })
  }

  // Add responsibility dependencies (guards that support this guarantee)
  const { data: responsibilities } = await supabase
    .from('responsibilities')
    .select('id')
    .eq('user_id', userId)
    .eq('state', 'stable')

  for (const responsibility of responsibilities || []) {
    await addDependency(guaranteeId, {
      type: 'responsibility',
      dependencyId: responsibility.id,
      required: false, // Responsibilities support but don't define guarantees
    })
  }
}
