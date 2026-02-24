/**
 * COLLECTIVE INTELLIGENCE ENGINE - GlobalSignal Model
 * 
 * PHASE 1: Anonymized signals from all organizations
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type GlobalSignalType = 
  | 'historical_operation_item'
  | 'guarantee_degradation'
  | 'billing_cycle'
  | 'vendor_pattern'
  | 'refund_history'
  | 'payment_retry'
  | 'trial_expiration'
  | 'silence_anomaly'
  | 'renewal_pattern'
  | 'price_change'

export type SignalCategory = 'billing' | 'refund' | 'support' | 'renewal' | 'invoice'
export type ImpactLevel = 'low' | 'medium' | 'high' | 'critical'

export interface GlobalSignal {
  id: string
  signalType: GlobalSignalType
  category: SignalCategory
  vendorFingerprint: string
  surfaceType?: string
  timingPattern: Record<string, any>
  impactLevel: ImpactLevel
  confidence: number // 0-1
  firstSeenAt: Date
  lastSeenAt: Date
  occurrences: number
  metadata: Record<string, any>
}

/**
 * Create vendor fingerprint (hashed canonical domain category)
 */
export function createVendorFingerprint(domain: string): string {
  // Normalize domain to category
  const normalized = normalizeDomainToCategory(domain)
  
  // Hash for privacy
  return crypto
    .createHash('sha256')
    .update(normalized)
    .digest('hex')
    .substring(0, 16) // Use first 16 chars
}

/**
 * Normalize domain to category (no actual domain names stored)
 */
function normalizeDomainToCategory(domain: string): string {
  const domainLower = domain.toLowerCase()
  
  // Map to categories
  if (domainLower.includes('aws') || domainLower.includes('cloud')) {
    return 'cloud_provider'
  }
  if (domainLower.includes('stripe') || domainLower.includes('payment')) {
    return 'payment_processor'
  }
  if (domainLower.includes('slack') || domainLower.includes('communication')) {
    return 'communication_tool'
  }
  if (domainLower.includes('github') || domainLower.includes('dev')) {
    return 'development_tool'
  }
  
  return 'other_service'
}

/**
 * Contribute signal to global intelligence (anonymized)
 */
export async function contributeSignal(
  signal: {
    signalType: GlobalSignalType
    category: SignalCategory
    domain: string
    surfaceType?: string
    timingPattern?: Record<string, any>
    impactLevel: ImpactLevel
    confidence: number
    metadata?: Record<string, any>
  }
): Promise<void> {
  const supabase = await createClient()

  // Create vendor fingerprint
  const vendorFingerprint = createVendorFingerprint(signal.domain)

  // Sanitize metadata (remove any PII)
  const sanitizedMetadata = sanitizeMetadata(signal.metadata || {})

  // Check if signal already exists
  const { data: existing } = await supabase
    .from('global_signals')
    .select('id, occurrences, confidence')
    .eq('signal_type', signal.signalType)
    .eq('category', signal.category)
    .eq('vendor_fingerprint', vendorFingerprint)
    .single()

  if (existing) {
    // Update existing signal
    await supabase
      .from('global_signals')
      .update({
        last_seen_at: new Date().toISOString(),
        occurrences: existing.occurrences + 1,
        confidence: Math.max(signal.confidence, existing.confidence ?? 0), // Keep higher confidence
        metadata: sanitizedMetadata,
      })
      .eq('id', existing.id)
  } else {
    // Create new signal
    await supabase
      .from('global_signals')
      .insert({
        signal_type: signal.signalType,
        category: signal.category,
        vendor_fingerprint: vendorFingerprint,
        surface_type: signal.surfaceType,
        timing_pattern: signal.timingPattern || {},
        impact_level: signal.impactLevel,
        confidence: signal.confidence,
        metadata: sanitizedMetadata,
      })
  }
}

/**
 * Sanitize metadata to remove PII
 */
function sanitizeMetadata(metadata: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {}
  
  for (const [key, value] of Object.entries(metadata)) {
    // Skip forbidden keys
    if (['merchant', 'amount', 'user', 'email', 'company', 'organization', 'name', 'identifier'].some(
      forbidden => key.toLowerCase().includes(forbidden)
    )) {
      continue
    }

    // Recursively sanitize nested objects
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      sanitized[key] = sanitizeMetadata(value)
    } else if (typeof value === 'string') {
      // Remove any potential PII from strings
      const sanitizedValue = value
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]') // Email pattern
        .replace(/\$[\d,]+\.?\d*/g, '[amount]') // Dollar amounts
        .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[card]') // Credit card pattern
      sanitized[key] = sanitizedValue
    } else {
      sanitized[key] = value
    }
  }

  return sanitized
}

/**
 * Get signals matching criteria (for pattern detection)
 */
export async function getMatchingSignals(
  criteria: {
    signalType?: GlobalSignalType
    category?: SignalCategory
    vendorFingerprint?: string
    minOccurrences?: number
    minConfidence?: number
  }
): Promise<GlobalSignal[]> {
  const supabase = await createClient()

  let query = supabase
    .from('global_signals')
    .select('*')
    .order('occurrences', { ascending: false })

  if (criteria.signalType) {
    query = query.eq('signal_type', criteria.signalType)
  }
  if (criteria.category) {
    query = query.eq('category', criteria.category)
  }
  if (criteria.vendorFingerprint) {
    query = query.eq('vendor_fingerprint', criteria.vendorFingerprint)
  }
  if (criteria.minOccurrences) {
    query = query.gte('occurrences', criteria.minOccurrences)
  }
  if (criteria.minConfidence) {
    query = query.gte('confidence', criteria.minConfidence)
  }

  const { data, error } = await query.limit(100)

  if (error) {
    throw new Error(`Failed to get matching signals: ${error.message}`)
  }

  return (data || []).map(mapToGlobalSignal)
}

// Helper functions

function mapToGlobalSignal(row: any): GlobalSignal {
  return {
    id: row.id,
    signalType: row.signal_type,
    category: row.category,
    vendorFingerprint: row.vendor_fingerprint,
    surfaceType: row.surface_type,
    timingPattern: row.timing_pattern || {},
    impactLevel: row.impact_level,
    confidence: parseFloat(row.confidence),
    firstSeenAt: new Date(row.first_seen_at),
    lastSeenAt: new Date(row.last_seen_at),
    occurrences: row.occurrences,
    metadata: row.metadata || {},
  }
}
