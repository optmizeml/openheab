/**
 * PHASE 4: Responsibility Importance Scoring
 * 
 * Calculates importance score for responsibilities based on:
 * - valueGenerated
 * - frequency
 * - dependencyCount
 */

import { createClient } from '@/lib/supabase/server'

export interface ResponsibilityImportance {
  responsibilityId: string
  valueGenerated: number
  frequency: number // Runs per week
  dependencyCount: number // How many other responsibilities depend on this
  importanceScore: number // 0-100
}

/**
 * Calculate importance score for a single responsibility
 */
export async function calculateResponsibilityImportance(
  responsibilityId: string,
  userId: string
): Promise<{ score: number }> {
  const supabase = await createClient()
  
  // Get the responsibility
  const { data: resp } = await supabase
    .from('responsibilities')
    .select('id, outcome, domain, cadence')
    .eq('id', responsibilityId)
    .eq('user_id', userId)
    .single()
  
  if (!resp) {
    return { score: 0 }
  }
  
  // Calculate value generated (from outcome_value) - try both table name formats
  let outcomes: any[] = []
  try {
    const result1 = await supabase.from('OutcomeValue').select('estimatedValue').eq('responsibilityId', resp.id)
    if (result1.data) outcomes = result1.data
  } catch {
    try {
      const result2 = await supabase.from('outcome_value').select('estimated_value').eq('responsibility_id', resp.id)
      if (result2.data) outcomes = result2.data
    } catch {
      // Table doesn't exist yet
    }
  }
  
  const valueGenerated = outcomes.reduce(
    (sum, o) => sum + (o.estimatedValue || o.estimated_value || 0),
    0
  )
  
  // Calculate frequency (runs per week)
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)
  
  const { count: runCount } = await supabase
    .from('execution_runs')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', weekAgo.toISOString())
  
  // Map cadence to frequency
  const cadenceFrequency: Record<string, number> = {
    'once': 0.1,
    'daily': 7,
    'weekly': 1,
    'monthly': 0.25,
    'forever': 7,
  }
  
  const frequency = cadenceFrequency[resp.cadence || 'once'] || 0.1
  
  // Calculate dependency count
  const { count: dependencyCount } = await supabase
    .from('responsibilities')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('domain', resp.domain || '')
    .neq('id', resp.id)
  
  // Calculate importance score (weighted formula)
  const valueScore = Math.min(valueGenerated / 1000, 1) * 40
  const frequencyScore = Math.min(frequency / 7, 1) * 30
  const dependencyScore = Math.min((dependencyCount || 0) / 5, 1) * 30
  
  const score = valueScore + frequencyScore + dependencyScore
  
  return { score }
}

/**
 * Calculate importance scores for all user responsibilities
 */
export async function calculateAllResponsibilityImportance(
  userId: string
): Promise<ResponsibilityImportance[]> {
  const supabase = await createClient()
  
  // Get all active responsibilities
  const { data: responsibilities } = await supabase
    .from('responsibilities')
    .select('id, outcome, cadence, domain')
    .eq('user_id', userId)
    .in('state', ['stable', 'scaling', 'under_converting'])
  
  if (!responsibilities || responsibilities.length === 0) {
    return []
  }
  
  const importanceScores: ResponsibilityImportance[] = []
  
  for (const resp of responsibilities) {
    // Calculate value generated (from outcome_value) - try both table name formats
    let outcomes: any[] = []
    try {
      const result1 = await supabase.from('OutcomeValue').select('estimatedValue').eq('responsibilityId', resp.id)
      if (result1.data) outcomes = result1.data
    } catch {
      try {
        const result2 = await supabase.from('outcome_value').select('estimated_value').eq('responsibility_id', resp.id)
        if (result2.data) outcomes = result2.data
      } catch {
        // Table doesn't exist yet
      }
    }
    
    const valueGenerated = outcomes.reduce(
      (sum, o) => sum + (o.estimatedValue || o.estimated_value || 0),
      0
    )
    
    // Calculate frequency (runs per week)
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 7)
    
    const { count: runCount } = await supabase
      .from('execution_runs')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', weekAgo.toISOString())
    
    // Map cadence to frequency
    const cadenceFrequency: Record<string, number> = {
      'once': 0.1, // Very low frequency
      'daily': 7,
      'weekly': 1,
      'monthly': 0.25,
      'forever': 7, // Continuous monitoring
    }
    
    const frequency = cadenceFrequency[resp.cadence || 'once'] || 0.1
    
    // Calculate dependency count (responsibilities that share same domain/goal)
    const { count: dependencyCount } = await supabase
      .from('responsibilities')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('domain', resp.domain || '')
      .neq('id', resp.id)
    
    // Calculate importance score (weighted formula)
    // Value: 40%, Frequency: 30%, Dependencies: 30%
    const valueScore = Math.min(valueGenerated / 1000, 1) * 40 // Normalize to $1000 max
    const frequencyScore = Math.min(frequency / 7, 1) * 30 // Normalize to daily max
    const dependencyScore = Math.min((dependencyCount || 0) / 5, 1) * 30 // Normalize to 5 deps max
    
    const importanceScore = valueScore + frequencyScore + dependencyScore
    
    importanceScores.push({
      responsibilityId: resp.id,
      valueGenerated,
      frequency,
      dependencyCount: dependencyCount || 0,
      importanceScore: Math.round(importanceScore),
    })
  }
  
  // Sort by importance (highest first)
  return importanceScores.sort((a, b) => b.importanceScore - a.importanceScore)
}

/**
 * Get responsibilities to pause when limits are hit (lowest importance first)
 */
export async function getResponsibilitiesToPause(
  userId: string,
  count: number
): Promise<string[]> {
  const importanceScores = await calculateAllResponsibilityImportance(userId)
  
  // Return IDs of lowest importance responsibilities
  return importanceScores
    .slice(-count)
    .map(r => r.responsibilityId)
}
