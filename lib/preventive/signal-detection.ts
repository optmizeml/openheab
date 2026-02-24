/**
 * PREVENTIVE OPERATIONS BRAIN - Signal Detection Engine
 * 
 * PHASE 2: Detect signals and generate PredictedEvents
 */

import { createClient } from '@/lib/supabase/server'
import { createPredictedEvent } from './predicted-event'
import type { PredictedEventCategory } from './predicted-event'

export type PredictiveSignalType = 
  | 'historical_operation_item'
  | 'guarantee_degradation'
  | 'billing_cycle'
  | 'vendor_pattern'
  | 'refund_history'
  | 'payment_retry'
  | 'trial_expiration'
  | 'silence_anomaly'
  | 'calendar_event'
  | 'obligation_candidate'

export interface PredictiveSignal {
  id: string
  organizationId: string
  signalType: PredictiveSignalType
  domain?: string
  category: PredictedEventCategory
  signalData: Record<string, any>
  riskScore: number // 0-1
  detectedAt: Date
}

/**
 * Detect signals and generate predicted events
 */
export async function detectSignalsAndPredict(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // COLLECTIVE INTELLIGENCE: Check for early warnings from global patterns
  try {
    const { getActiveEarlyWarnings, executePreemptiveStrategies } = await import('@/lib/collective/early-warning')
    const warnings = await getActiveEarlyWarnings(organizationId)
    
    // Execute preemptive strategies for active warnings
    for (const warning of warnings) {
      if (warning.status === 'active' && warning.expectedTime.getTime() - Date.now() < 7 * 24 * 60 * 60 * 1000) {
        // Warning is within 7 days, execute preemptive strategies
        await executePreemptiveStrategies(organizationId, warning)
      }
    }
  } catch (error) {
    console.warn('Failed to process early warnings:', error)
  }

  // Collect signals from various sources
  const signals: PredictiveSignal[] = []

  // Signal 1: Historical OperationItems patterns
  const historicalSignals = await detectHistoricalPatterns(organizationId)
  signals.push(...historicalSignals)

  // Signal 2: Guarantee degradation patterns
  const guaranteeSignals = await detectGuaranteeDegradation(organizationId)
  signals.push(...guaranteeSignals)

  // Signal 3: Billing cycles
  const billingSignals = await detectBillingCycles(organizationId)
  signals.push(...billingSignals)

  // Signal 4: Vendor behavior patterns
  const vendorSignals = await detectVendorPatterns(organizationId)
  signals.push(...vendorSignals)

  // Signal 5: Trial expirations
  const trialSignals = await detectTrialExpirations(organizationId)
  signals.push(...trialSignals)

  // Signal 6: Silence anomalies (missing expected invoices)
  const silenceSignals = await detectSilenceAnomalies(organizationId)
  signals.push(...silenceSignals)

  // Store signals
  for (const signal of signals) {
    await supabase
      .from('predictive_signals')
      .insert({
        organization_id: signal.organizationId,
        signal_type: signal.signalType,
        domain: signal.domain,
        category: signal.category,
        signal_data: signal.signalData,
        risk_score: signal.riskScore,
      })
  }

  // Aggregate signals by domain + category and generate predicted events
  const aggregated = aggregateSignals(signals)

  for (const aggregate of aggregated) {
    if (aggregate.confidence >= 0.6 && aggregate.riskScore >= 0.5) {
      await createPredictedEvent(organizationId, {
        category: aggregate.category,
        expectedOccurrenceAt: aggregate.expectedOccurrenceAt,
        expectedImpact: aggregate.expectedImpact,
        confidence: aggregate.confidence,
        preventionPossible: aggregate.preventionPossible,
        sourceSignals: aggregate.signalIds,
      })
    }
  }
}

/**
 * Detect historical operation item patterns
 */
async function detectHistoricalPatterns(organizationId: string): Promise<PredictiveSignal[]> {
  const supabase = await createClient()
  const signals: PredictiveSignal[] = []

  // Get historical items grouped by category and domain
  const { data: items } = await supabase
    .from('operation_items')
    .select('category, domain, created_at')
    .eq('organization_id', organizationId)
    .eq('status', 'resolved')
    .order('created_at', { ascending: false })
    .limit(100)

  // Group by category + domain and detect patterns
  const patterns = new Map<string, Array<{ date: Date }>>()

  for (const item of items || []) {
    const key = `${item.category}-${item.domain || 'all'}`
    if (!patterns.has(key)) {
      patterns.set(key, [])
    }
    patterns.get(key)!.push({ date: new Date(item.created_at) })
  }

  // Detect recurring patterns (e.g., monthly billing issues)
  for (const [key, occurrences] of patterns.entries()) {
    if (occurrences.length >= 3) {
      const [category, domain] = key.split('-')
      const avgDaysBetween = calculateAverageDaysBetween(occurrences.map(o => o.date))
      
      if (avgDaysBetween >= 25 && avgDaysBetween <= 35) {
        // Monthly pattern detected
        const lastOccurrence = occurrences[0].date
        const nextExpected = new Date(lastOccurrence)
        nextExpected.setDate(nextExpected.getDate() + avgDaysBetween)

        signals.push({
          id: `temp-${Date.now()}-${key}`,
          organizationId,
          signalType: 'historical_operation_item',
          domain: domain === 'all' ? undefined : domain,
          category: category as PredictedEventCategory,
          signalData: {
            pattern: 'monthly',
            occurrences: occurrences.length,
            avgDaysBetween,
            lastOccurrence: lastOccurrence.toISOString(),
          },
          riskScore: 0.7,
          detectedAt: new Date(),
        })
      }
    }
  }

  return signals
}

/**
 * Detect guarantee degradation patterns
 */
async function detectGuaranteeDegradation(organizationId: string): Promise<PredictiveSignal[]> {
  const supabase = await createClient()
  const signals: PredictiveSignal[] = []

  // Get guarantees that have degraded recently
  const { data: degradedGuarantees } = await supabase
    .from('guarantee_maintenance_log')
    .select('guarantee_id, occurred_at, guarantees!inner(type, organization_id)')
    .eq('guarantees.organization_id', organizationId)
    .eq('new_status', 'degraded')
    .order('occurred_at', { ascending: false })
    .limit(20)

  // Group by guarantee type and detect patterns
  const degradationPatterns = new Map<string, Date[]>()

  for (const log of degradedGuarantees || []) {
    const guaranteeType = (log.guarantees as any)?.type
    if (!degradationPatterns.has(guaranteeType)) {
      degradationPatterns.set(guaranteeType, [])
    }
    degradationPatterns.get(guaranteeType)!.push(new Date(log.occurred_at))
  }

  for (const [type, dates] of degradationPatterns.entries()) {
    if (dates.length >= 2) {
      const category = mapGuaranteeTypeToCategory(type)
      signals.push({
        id: `temp-${Date.now()}-${type}`,
        organizationId,
        signalType: 'guarantee_degradation',
        category: category as PredictedEventCategory,
        signalData: {
          guaranteeType: type,
          degradationCount: dates.length,
          lastDegradation: dates[0].toISOString(),
        },
        riskScore: 0.6,
        detectedAt: new Date(),
      })
    }
  }

  return signals
}

/**
 * Detect billing cycles
 */
async function detectBillingCycles(organizationId: string): Promise<PredictiveSignal[]> {
  const supabase = await createClient()
  const signals: PredictiveSignal[] = []

  // Get invoice-related action records
  const { data: invoices } = await supabase
    .from('action_records')
    .select('domain, performed_at, goals!inner(organization_id)')
    .eq('goals.organization_id', organizationId)
    .eq('action_type', 'download_invoice')
    .order('performed_at', { ascending: false })
    .limit(50)

  // Group by domain and detect cycles
  const cycles = new Map<string, Date[]>()

  for (const invoice of invoices || []) {
    const domain = invoice.domain || 'unknown'
    if (!cycles.has(domain)) {
      cycles.set(domain, [])
    }
    cycles.get(domain)!.push(new Date(invoice.performed_at))
  }

  for (const [domain, dates] of cycles.entries()) {
    if (dates.length >= 2) {
      const avgDays = calculateAverageDaysBetween(dates)
      if (avgDays >= 25 && avgDays <= 35) {
        // Monthly billing cycle
        const nextExpected = new Date(dates[0])
        nextExpected.setDate(nextExpected.getDate() + avgDays)

        signals.push({
          id: `temp-${Date.now()}-${domain}`,
          organizationId,
          signalType: 'billing_cycle',
          domain,
          category: 'invoice',
          signalData: {
            cycleDays: avgDays,
            lastInvoice: dates[0].toISOString(),
            nextExpected: nextExpected.toISOString(),
          },
          riskScore: 0.8,
          detectedAt: new Date(),
        })
      }
    }
  }

  return signals
}

/**
 * Detect vendor behavior patterns
 */
async function detectVendorPatterns(organizationId: string): Promise<PredictiveSignal[]> {
  // Placeholder - would analyze vendor-specific patterns
  return []
}

/**
 * Detect trial expirations
 */
async function detectTrialExpirations(organizationId: string): Promise<PredictiveSignal[]> {
  const supabase = await createClient()
  const signals: PredictiveSignal[] = []

  // Get obligation candidates for trial_ending
  const { data: trials } = await supabase
    .from('obligation_candidates')
    .select('domain, detected_at, metadata')
    .eq('organization_id', organizationId)
    .eq('type', 'trial_ending')
    .order('detected_at', { ascending: false })
    .limit(20)

  for (const trial of trials || []) {
    const metadata = trial.metadata as any
    const expirationDate = metadata?.expirationDate ? new Date(metadata.expirationDate) : null

    if (expirationDate && expirationDate > new Date()) {
      signals.push({
        id: `temp-${Date.now()}-${trial.domain}`,
        organizationId,
        signalType: 'trial_expiration',
        domain: trial.domain,
        category: 'renewal',
        signalData: {
          expirationDate: expirationDate.toISOString(),
          daysUntilExpiration: Math.ceil((expirationDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        },
        riskScore: 0.9,
        detectedAt: new Date(),
      })
    }
  }

  return signals
}

/**
 * Detect silence anomalies (missing expected invoices)
 */
async function detectSilenceAnomalies(organizationId: string): Promise<PredictiveSignal[]> {
  const supabase = await createClient()
  const signals: PredictiveSignal[] = []

  // Get domains with regular invoice patterns
  const { data: invoicePatterns } = await supabase
    .from('action_records')
    .select('domain, performed_at, goals!inner(organization_id)')
    .eq('goals.organization_id', organizationId)
    .eq('action_type', 'download_invoice')
    .order('performed_at', { ascending: false })

  // Detect if invoice is overdue
  const domainLastInvoice = new Map<string, Date>()

  for (const invoice of invoicePatterns || []) {
    const domain = invoice.domain || 'unknown'
    if (!domainLastInvoice.has(domain)) {
      domainLastInvoice.set(domain, new Date(invoice.performed_at))
    }
  }

  for (const [domain, lastInvoice] of domainLastInvoice.entries()) {
    const daysSinceLastInvoice = (Date.now() - lastInvoice.getTime()) / (1000 * 60 * 60 * 24)
    
    // If more than 35 days since last invoice (assuming monthly cycle)
    if (daysSinceLastInvoice > 35) {
      signals.push({
        id: `temp-${Date.now()}-${domain}`,
        organizationId,
        signalType: 'silence_anomaly',
        domain,
        category: 'invoice',
        signalData: {
          daysSinceLastInvoice,
          lastInvoice: lastInvoice.toISOString(),
          expectedInvoiceDate: new Date(lastInvoice.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        },
        riskScore: 0.7,
        detectedAt: new Date(),
      })
    }
  }

  return signals
}

/**
 * Aggregate signals by domain + category
 */
function aggregateSignals(signals: PredictiveSignal[]): Array<{
  category: PredictedEventCategory
  domain?: string
  expectedOccurrenceAt: Date
  expectedImpact: string
  confidence: number
  riskScore: number
  preventionPossible: boolean
  signalIds: string[]
}> {
  const aggregated = new Map<string, {
    signals: PredictiveSignal[]
    category: PredictedEventCategory
    domain?: string
  }>()

  for (const signal of signals) {
    const key = `${signal.category}-${signal.domain || 'all'}`
    if (!aggregated.has(key)) {
      aggregated.set(key, {
        signals: [],
        category: signal.category,
        domain: signal.domain,
      })
    }
    aggregated.get(key)!.signals.push(signal)
  }

  const results: Array<{
    category: PredictedEventCategory
    domain?: string
    expectedOccurrenceAt: Date
    expectedImpact: string
    confidence: number
    riskScore: number
    preventionPossible: boolean
    signalIds: string[]
  }> = []

  for (const [key, aggregate] of aggregated.entries()) {
    const avgRiskScore = aggregate.signals.reduce((sum, s) => sum + s.riskScore, 0) / aggregate.signals.length
    const avgConfidence = aggregate.signals.reduce((sum, s) => sum + 0.7, 0) / aggregate.signals.length // Base confidence

    // Calculate expected occurrence from signal data
    let expectedOccurrenceAt = new Date()
    const signalData = aggregate.signals[0]?.signalData || {}
    if (signalData.nextExpected) {
      expectedOccurrenceAt = new Date(signalData.nextExpected)
    } else if (signalData.expirationDate) {
      expectedOccurrenceAt = new Date(signalData.expirationDate)
    } else {
      expectedOccurrenceAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // Default: 7 days
    }

    // Generate expected impact description
    const expectedImpact = generateExpectedImpact(aggregate.category, aggregate.domain, signalData)

    results.push({
      category: aggregate.category,
      domain: aggregate.domain,
      expectedOccurrenceAt,
      expectedImpact,
      confidence: Math.min(avgConfidence, 0.95),
      riskScore: avgRiskScore,
      preventionPossible: true, // Most events can be prevented
      signalIds: aggregate.signals.map(s => s.id),
    })
  }

  return results
}

// Helper functions

function calculateAverageDaysBetween(dates: Date[]): number {
  if (dates.length < 2) return 0

  let totalDays = 0
  for (let i = 0; i < dates.length - 1; i++) {
    const diff = dates[i].getTime() - dates[i + 1].getTime()
    totalDays += diff / (1000 * 60 * 60 * 24)
  }

  return totalDays / (dates.length - 1)
}

function mapGuaranteeTypeToCategory(guaranteeType: string): string {
  const map: Record<string, string> = {
    invoice_collection: 'invoice',
    refund_follow_up: 'billing',
    subscription_protection: 'renewal',
    account_security: 'access',
  }
  return map[guaranteeType] || 'vendor'
}

function generateExpectedImpact(
  category: PredictedEventCategory,
  domain?: string,
  signalData?: Record<string, any>
): string {
  const domainStr = domain || 'vendor'
  
  switch (category) {
    case 'renewal':
      return `Subscription for ${domainStr} will auto-renew`
    case 'invoice':
      return `Invoice from ${domainStr} will be available`
    case 'billing':
      return `Billing issue with ${domainStr} will occur`
    case 'access':
      return `Access issue with ${domainStr} will occur`
    default:
      return `Operational issue with ${domainStr} will occur`
  }
}
