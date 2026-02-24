/**
 * OPERATIONAL EXPECTATION ENGINE — Expectation Generator
 * Generates expected states from multiple sources.
 * Only generates if confidence > 0.8
 */

import { createClient } from '@/lib/supabase/server'

export type ExpectationBasis = 'cycle' | 'trend' | 'guarantee' | 'prediction' | 'dependency'

export interface ExpectedState {
  subject_type: string
  subject_fingerprint: string
  predicted_state: string
  confidence: number
  expected_at: string
  basis: {
    type: ExpectationBasis
    reason: string
    source?: string
  }
  organization_id?: string
}

/**
 * Generate expected states for a subject.
 * Sources:
 * - Predictive assumptions
 * - Recurring settlements
 * - Commitment cycles
 * - Preventive operations signals
 * - Economic trajectory forecast
 */
export async function generateExpectedStates(params: {
  subjectType: string
  subjectFingerprint: string
  organizationId?: string
}): Promise<ExpectedState[]> {
  const supabase = await createClient()
  const expectations: ExpectedState[] = []
  
  // Source 1: Predictive assumptions
  const { data: predictive } = await supabase
    .from('predictive_assumptions')
    .select('*')
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .gt('effective_at', new Date().toISOString())
    .order('effective_at', { ascending: true })
    .limit(10)
  
  if (predictive) {
    for (const pred of predictive) {
      const p = pred as any
      if (p.future_assumed_state && p.confidence > 0.8) {
        expectations.push({
          subject_type: params.subjectType,
          subject_fingerprint: params.subjectFingerprint,
          predicted_state: p.future_assumed_state,
          confidence: p.confidence,
          expected_at: p.effective_at,
          basis: {
            type: 'prediction',
            reason: 'Predictive assumption',
            source: 'predictive_assumptions',
          },
          organization_id: params.organizationId,
        })
      }
    }
  }
  
  // Source 2: Recurring settlements (pattern detection)
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('settled_at, subject_type, subject_fingerprint')
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('settlement_status', 'settled')
    .order('settled_at', { ascending: false })
    .limit(10)
  
  if (settlements && settlements.length >= 3) {
    // Detect recurring pattern
    const times = (settlements as any[])
      .map(s => new Date(s.settled_at).getTime())
      .sort((a, b) => a - b)
    
    // Calculate average interval
    const intervals: number[] = []
    for (let i = 1; i < times.length; i++) {
      intervals.push(times[i] - times[i - 1])
    }
    
    if (intervals.length > 0) {
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
      const variance = intervals.reduce((sum, interval) => sum + Math.pow(interval - avgInterval, 2), 0) / intervals.length
      const stdDev = Math.sqrt(variance)
      
      // If low variance, it's a recurring pattern
      if (stdDev / avgInterval < 0.2) {
        const lastTime = times[times.length - 1]
        const nextExpected = new Date(lastTime + avgInterval)
        const confidence = Math.min(0.95, 0.8 + (1 - stdDev / avgInterval) * 0.15)
        
        if (confidence > 0.8) {
          expectations.push({
            subject_type: params.subjectType,
            subject_fingerprint: params.subjectFingerprint,
            predicted_state: 'recurring_settlement',
            confidence,
            expected_at: nextExpected.toISOString(),
            basis: {
              type: 'cycle',
              reason: `Recurring pattern detected (${Math.round(avgInterval / (1000 * 60 * 60 * 24))} days)`,
              source: 'settlement_records',
            },
            organization_id: params.organizationId,
          })
        }
      }
    }
  }
  
  // Source 3: Commitment cycles (from transaction_intents)
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('created_at, intended_action')
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .order('created_at', { ascending: false })
    .limit(20)
  
  if (intents && intents.length >= 5) {
    // Detect commitment patterns
    const actionCounts = new Map<string, number>()
    for (const intent of intents) {
      const action = (intent as any).intended_action
      actionCounts.set(action, (actionCounts.get(action) || 0) + 1)
    }
    
    // If an action happens frequently, predict it will happen again
    for (const [action, count] of actionCounts.entries()) {
      const frequency = count / intents.length
      if (frequency > 0.6) {
        // Estimate next occurrence based on average interval
        const actionIntents = (intents as any[]).filter(i => i.intended_action === action)
        const times = actionIntents.map(i => new Date(i.created_at).getTime()).sort((a, b) => a - b)
        
        if (times.length >= 2) {
          const intervals = []
          for (let i = 1; i < times.length; i++) {
            intervals.push(times[i] - times[i - 1])
          }
          const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
          const lastTime = times[times.length - 1]
          const nextExpected = new Date(lastTime + avgInterval)
          const confidence = Math.min(0.9, 0.8 + frequency * 0.1)
          
          if (confidence > 0.8) {
            expectations.push({
              subject_type: params.subjectType,
              subject_fingerprint: params.subjectFingerprint,
              predicted_state: action,
              confidence,
              expected_at: nextExpected.toISOString(),
              basis: {
                type: 'trend',
                reason: `High frequency action (${Math.round(frequency * 100)}%)`,
                source: 'transaction_intents',
              },
              organization_id: params.organizationId,
            })
          }
        }
      }
    }
  }
  
  // Source 4: Guarantees (from authoritative states with high confidence)
  const { data: authStates } = await supabase
    .from('authoritative_states')
    .select('state, confidence, verified_at')
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .gt('confidence', 0.95)
    .order('verified_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  
  if (authStates) {
    const state = authStates as any
    // If state is stable and high confidence, predict it will remain
    expectations.push({
      subject_type: params.subjectType,
      subject_fingerprint: params.subjectFingerprint,
      predicted_state: state.state,
      confidence: state.confidence,
      expected_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Next 24 hours
      basis: {
        type: 'guarantee',
        reason: 'High confidence stable state',
        source: 'authoritative_states',
      },
      organization_id: params.organizationId,
    })
  }
  
  // Store expectations in database
  for (const expectation of expectations) {
    await supabase
      .from('expected_states')
      .upsert(
        {
          subject_type: expectation.subject_type,
          subject_fingerprint: expectation.subject_fingerprint,
          predicted_state: expectation.predicted_state,
          confidence: expectation.confidence,
          expected_at: expectation.expected_at,
          basis: expectation.basis,
          organization_id: expectation.organization_id ?? null,
        },
        {
          onConflict: 'subject_type,subject_fingerprint,expected_at',
        }
      )
  }
  
  return expectations
}
