/**
 * PHASE 1: Learning Models
 * 
 * System analyzes ActivationStats hourly and creates insights
 */

import { createClient } from '@/lib/supabase/server'
import { getLatestActivationStats, getHesitationPoints } from '@/lib/analytics/funnel'

export type InsightType = 'dropoff' | 'hesitation' | 'slow_value' | 'confusion'
export type InsightLocation = 'connect' | 'risk' | 'guard_activation' | 'payment'

export interface BehaviorInsight {
  id: string
  insightType: InsightType
  location: InsightLocation
  confidence: number
  affectedPercent: number
  createdAt: string
  resolvedAt?: string
  metadata?: Record<string, unknown>
}

/**
 * Analyze activation stats and create insights
 */
export async function analyzeAndCreateInsights(): Promise<BehaviorInsight[]> {
  const supabase = await createClient()
  
  // Check if system is frozen
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('system_frozen')
    .eq('id', 'main')
    .single()
  
  if (control?.system_frozen) {
    return [] // System frozen, don't create insights
  }
  
  const insights: BehaviorInsight[] = []
  const stats = await getLatestActivationStats()
  const hesitationPoints = await getHesitationPoints()
  
  // Rule 1: IF step conversion < 65% → create dropoff insight
  for (const step of stats) {
    if (step.conversionRate < 65 && step.usersEntered > 10) {
      const location = mapStepToLocation(step.step)
      if (location) {
        insights.push({
          id: `insight_${Date.now()}_${step.step}`,
          insightType: 'dropoff',
          location,
          confidence: 0.8,
          affectedPercent: 100 - step.conversionRate,
          createdAt: new Date().toISOString(),
          metadata: {
            step: step.step,
            conversionRate: step.conversionRate,
            usersEntered: step.usersEntered,
          },
        })
      }
    }
  }
  
  // Rule 2: IF median timeToValue > 120s → create slow_value insight
  const { data: metrics } = await supabase
    .from('activation_metrics')
    .select('seconds_to_value')
    .not('seconds_to_value', 'is', null)
  
  const timesToValue = (metrics || [])
    .map(m => m.seconds_to_value)
    .filter((t): t is number => t !== null && t !== undefined)
    .sort((a, b) => a - b)
  
  if (timesToValue.length > 0) {
    const median = timesToValue[Math.floor(timesToValue.length / 2)]
    if (median > 120) {
      insights.push({
        id: `insight_${Date.now()}_slow_value`,
        insightType: 'slow_value',
        location: 'guard_activation',
        confidence: 0.7,
        affectedPercent: Math.min((median - 120) / 120 * 100, 100),
        createdAt: new Date().toISOString(),
        metadata: {
          medianTimeToValue: median,
        },
      })
    }
  }
  
  // Rule 3: IF faq_opened > 30% before connect → confusion insight
  const faqHesitation = hesitationPoints.find(h => h.event === 'faq_opened')
  if (faqHesitation && faqHesitation.percentage > 30) {
    insights.push({
      id: `insight_${Date.now()}_confusion`,
      insightType: 'confusion',
      location: 'connect',
      confidence: 0.75,
      affectedPercent: faqHesitation.percentage,
      createdAt: new Date().toISOString(),
      metadata: {
        faqOpenedPercent: faqHesitation.percentage,
      },
    })
  }
  
  // Rule 4: IF users return to pricing 2+ times → hesitation insight
  const pricingHesitation = hesitationPoints.find(h => h.event === 'pricing_viewed_multiple_times')
  if (pricingHesitation && pricingHesitation.count > 0) {
    insights.push({
      id: `insight_${Date.now()}_hesitation`,
      insightType: 'hesitation',
      location: 'payment',
      confidence: 0.65,
      affectedPercent: pricingHesitation.percentage,
      createdAt: new Date().toISOString(),
      metadata: {
        pricingViewsMultiple: pricingHesitation.count,
      },
    })
  }
  
  // Save insights
  if (insights.length > 0) {
    await supabase
      .from('behavior_insights')
      .insert(insights.map(i => ({
        insight_type: i.insightType,
        location: i.location,
        confidence: i.confidence,
        affected_percent: i.affectedPercent,
        metadata: i.metadata || {},
      })))
  }
  
  return insights
}

/**
 * Map funnel step to location
 */
function mapStepToLocation(step: string): InsightLocation | null {
  const mapping: Record<string, InsightLocation> = {
    'connect_clicked': 'connect',
    'account_connected': 'connect',
    'risk_signals_seen': 'risk',
    'first_guard_created': 'guard_activation',
    'continue_clicked': 'payment',
    'payment_started': 'payment',
  }
  
  return mapping[step] || null
}

/**
 * Get unresolved insights
 */
export async function getUnresolvedInsights(): Promise<BehaviorInsight[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('behavior_insights')
    .select('*')
    .is('resolved_at', null)
    .order('created_at', { ascending: false })
  
  if (error) {
    console.error('Failed to fetch insights:', error)
    return []
  }
  
  return (data || []).map((i: any) => ({
    id: i.id,
    insightType: i.insight_type as InsightType,
    location: i.location as InsightLocation,
    confidence: parseFloat(i.confidence),
    affectedPercent: parseFloat(i.affected_percent),
    createdAt: i.created_at,
    resolvedAt: i.resolved_at || undefined,
    metadata: i.metadata || {},
  }))
}
