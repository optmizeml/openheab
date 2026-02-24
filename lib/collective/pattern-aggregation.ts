/**
 * COLLECTIVE INTELLIGENCE ENGINE - Pattern Aggregation
 * 
 * PHASE 2: Aggregate signals into global patterns
 */

import { createClient } from '@/lib/supabase/server'
import { getMatchingSignals } from './global-signal'
import type { GlobalSignal } from './global-signal'

export interface GlobalPattern {
  id: string
  patternId: string
  triggerConditions: Record<string, any>
  predictedOutcome: string
  probability: number // 0-1
  averageLeadTimeDays?: number
  reliabilityScore: number // 0-1
  occurrenceCount: number
  firstDetectedAt: Date
  lastUpdatedAt: Date
}

/**
 * Aggregate signals into patterns
 */
export async function aggregatePatterns(): Promise<void> {
  const supabase = await createClient()

  // Pattern 1: Renewal after refund failure
  await detectRenewalAfterRefundPattern()

  // Pattern 2: Invoice missing after vendor change
  await detectInvoiceMissingAfterVendorChangePattern()

  // Pattern 3: Subscription price increase after month 6
  await detectPriceIncreaseAfterMonth6Pattern()

  // Pattern 4: Payment retry after silence anomaly
  await detectPaymentRetryAfterSilencePattern()
}

/**
 * Detect pattern: Renewal after refund failure
 */
async function detectRenewalAfterRefundPattern(): Promise<void> {
  const supabase = await createClient()

  // Get refund signals
  const refundSignals = await getMatchingSignals({
    category: 'refund',
    minOccurrences: 5,
  })

  // Get renewal signals that occurred after refund signals
  const renewalSignals = await getMatchingSignals({
    category: 'renewal',
    minOccurrences: 5,
  })

  // Find correlations
  for (const refund of refundSignals) {
    for (const renewal of renewalSignals) {
      if (refund.vendorFingerprint === renewal.vendorFingerprint) {
        // Pattern detected: same vendor, refund followed by renewal
        const patternId = `renewal_after_refund_${refund.vendorFingerprint}`
        
        await upsertPattern(patternId, {
          triggerConditions: {
            category: 'refund',
            vendor_fingerprint: refund.vendorFingerprint,
            outcome: 'failed',
          },
          predictedOutcome: 'Renewal will occur after refund failure',
          probability: 0.7,
          averageLeadTimeDays: 30,
        })
      }
    }
  }
}

/**
 * Detect pattern: Invoice missing after vendor change
 */
async function detectInvoiceMissingAfterVendorChangePattern(): Promise<void> {
  const supabase = await createClient()

  // Get signals with vendor changes
  const vendorChangeSignals = await getMatchingSignals({
    signalType: 'vendor_pattern',
    minOccurrences: 3,
  })

  // Get silence anomalies (missing invoices)
  const silenceSignals = await getMatchingSignals({
    signalType: 'silence_anomaly',
    category: 'invoice',
    minOccurrences: 3,
  })

  // Find correlations
  for (const change of vendorChangeSignals) {
    for (const silence of silenceSignals) {
      if (change.vendorFingerprint === silence.vendorFingerprint) {
        const patternId = `invoice_missing_after_vendor_change_${change.vendorFingerprint}`
        
        await upsertPattern(patternId, {
          triggerConditions: {
            signal_type: 'vendor_pattern',
            vendor_fingerprint: change.vendorFingerprint,
            change_type: 'vendor_change',
          },
          predictedOutcome: 'Invoice will be missing after vendor change',
          probability: 0.6,
          averageLeadTimeDays: 14,
        })
      }
    }
  }
}

/**
 * Detect pattern: Price increase after month 6
 */
async function detectPriceIncreaseAfterMonth6Pattern(): Promise<void> {
  const supabase = await createClient()

  // Get price change signals
  const priceSignals = await getMatchingSignals({
    signalType: 'price_change',
    category: 'renewal',
    minOccurrences: 10,
  })

  // Check timing patterns
  for (const signal of priceSignals) {
    const timing = signal.timingPattern as any
    if (timing?.months_after_start === 6) {
      const patternId = `price_increase_month_6_${signal.vendorFingerprint}`
      
      await upsertPattern(patternId, {
        triggerConditions: {
          category: 'renewal',
          vendor_fingerprint: signal.vendorFingerprint,
          months_active: 6,
        },
        predictedOutcome: 'Price increase will occur after 6 months',
        probability: 0.8,
        averageLeadTimeDays: 180,
      })
    }
  }
}

/**
 * Detect pattern: Payment retry after silence anomaly
 */
async function detectPaymentRetryAfterSilencePattern(): Promise<void> {
  const supabase = await createClient()

  const silenceSignals = await getMatchingSignals({
    signalType: 'silence_anomaly',
    category: 'billing',
    minOccurrences: 5,
  })

  const retrySignals = await getMatchingSignals({
    signalType: 'payment_retry',
    minOccurrences: 5,
  })

  for (const silence of silenceSignals) {
    for (const retry of retrySignals) {
      if (silence.vendorFingerprint === retry.vendorFingerprint) {
        const patternId = `payment_retry_after_silence_${silence.vendorFingerprint}`
        
        await upsertPattern(patternId, {
          triggerConditions: {
            signal_type: 'silence_anomaly',
            category: 'billing',
            vendor_fingerprint: silence.vendorFingerprint,
          },
          predictedOutcome: 'Payment retry will occur after silence anomaly',
          probability: 0.65,
          averageLeadTimeDays: 7,
        })
      }
    }
  }
}

/**
 * Upsert pattern (create or update)
 */
async function upsertPattern(
  patternId: string,
  pattern: {
    triggerConditions: Record<string, any>
    predictedOutcome: string
    probability: number
    averageLeadTimeDays?: number
  }
): Promise<void> {
  const supabase = await createClient()

  const { data: existing } = await supabase
    .from('global_patterns')
    .select('occurrence_count, probability, average_lead_time_days')
    .eq('pattern_id', patternId)
    .single()

  if (existing) {
    // Update existing pattern
    const newProbability = (existing.probability + pattern.probability) / 2 // Average
    const newOccurrences = existing.occurrence_count + 1

    await supabase
      .from('global_patterns')
      .update({
        probability: newProbability,
        occurrence_count: newOccurrences,
        average_lead_time_days: pattern.averageLeadTimeDays || existing.average_lead_time_days,
        reliability_score: calculateReliabilityScore(newOccurrences, newProbability),
      })
      .eq('pattern_id', patternId)
  } else {
    // Create new pattern
    await supabase
      .from('global_patterns')
      .insert({
        pattern_id: patternId,
        trigger_conditions: pattern.triggerConditions,
        predicted_outcome: pattern.predictedOutcome,
        probability: pattern.probability,
        average_lead_time_days: pattern.averageLeadTimeDays,
        reliability_score: calculateReliabilityScore(1, pattern.probability),
        occurrence_count: 1,
      })
  }
}

/**
 * Calculate reliability score based on occurrences and probability
 */
function calculateReliabilityScore(occurrences: number, probability: number): number {
  // More occurrences + higher probability = higher reliability
  const occurrenceScore = Math.min(occurrences / 20, 1) // Normalize to 0-1
  const probabilityScore = probability
  return (occurrenceScore * 0.4 + probabilityScore * 0.6) // Weighted average
}

/**
 * Get patterns matching trigger conditions
 */
export async function getMatchingPatterns(
  triggerConditions: Record<string, any>
): Promise<GlobalPattern[]> {
  const supabase = await createClient()

  // Get all patterns and filter in memory (could be optimized with JSONB queries)
  const { data: patterns } = await supabase
    .from('global_patterns')
    .select('*')
    .gte('reliability_score', 0.6) // Only reliable patterns
    .order('reliability_score', { ascending: false })

  if (!patterns) {
    return []
  }

  // Filter patterns that match trigger conditions
  const matching = patterns.filter(pattern => {
    const conditions = pattern.trigger_conditions as Record<string, any>
    
    for (const [key, value] of Object.entries(triggerConditions)) {
      if (conditions[key] !== value) {
        return false
      }
    }
    
    return true
  })

  return matching.map(mapToGlobalPattern)
}

// Helper functions

function mapToGlobalPattern(row: any): GlobalPattern {
  return {
    id: row.id,
    patternId: row.pattern_id,
    triggerConditions: row.trigger_conditions || {},
    predictedOutcome: row.predicted_outcome,
    probability: parseFloat(row.probability),
    averageLeadTimeDays: row.average_lead_time_days,
    reliabilityScore: parseFloat(row.reliability_score),
    occurrenceCount: row.occurrence_count,
    firstDetectedAt: new Date(row.first_detected_at),
    lastUpdatedAt: new Date(row.last_updated_at),
  }
}
