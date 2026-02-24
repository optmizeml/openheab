/**
 * ENROLLMENT PACK GENERATION
 * 
 * Generates context-aware enrollment packages for ready counterparties.
 * No marketing. Only operational facts.
 */

import { createClient } from '@/lib/supabase/server'
import { createHash } from 'crypto'

export interface EnrollmentPack {
  section1: {
    title: 'What you already rely on'
    events: Array<{
      execution_event_id: string
      subject_type: string
      event_type: string
      finality_level: string
      occurred_at: string
    }>
  }
  section2: {
    title: 'What changes if you connect'
    manualStepsReplaced: Array<string>
  }
  section3: {
    title: 'Operational guarantees gained'
    guarantees: Array<string>
  }
  section4: {
    title: 'Minimal integration instructions'
    steps: Array<{
      step: number
      instruction: string
      code?: string
    }>
  }
  section5?: {
    title: 'Observed avoided work'
    summary: string
  }
}

/**
 * Generate enrollment pack for counterparty.
 */
export async function generateEnrollmentPack(params: {
  organizationId: string
  counterpartyFingerprint: string
}): Promise<{ packId: string; packHash: string }> {
  const supabase = await createClient()

  // Get last 5 events they consumed
  const { data: encounters } = await supabase
    .from('counterparty_encounters')
    .select('execution_event_id, last_seen_at')
    .eq('organization_id', params.organizationId)
    .eq('counterparty_fingerprint', params.counterpartyFingerprint)
    .order('last_seen_at', { ascending: false })
    .limit(5)

  if (!encounters || encounters.length === 0) {
    throw new Error('No encounters found for counterparty')
  }

  const executionEventIds = encounters.map((e) => e.execution_event_id)

  // Get execution events
  const { data: events } = await supabase
    .from('execution_events')
    .select('execution_event_id, subject_type, event_type, finality_level, reliance_level, event_timestamp, canonical')
    .in('execution_event_id', executionEventIds)
    .eq('canonical', true) // Only canonical events

  if (!events) {
    throw new Error('No events found')
  }

  // Build Section 1: What you already rely on
  const section1 = {
    title: 'What you already rely on' as const,
    events: events.map((e: any) => ({
      execution_event_id: e.execution_event_id,
      subject_type: e.subject_type,
      event_type: e.event_type,
      finality_level: e.finality_level,
      occurred_at: e.event_timestamp,
    })),
  }

  // Build Section 2: What changes if you connect
  const manualStepsReplaced: string[] = []
  const hasIrreversible = events.some((e: any) => e.finality_level === 'irreversible')
  const hasMustRely = events.some((e: any) => e.reliance_level === 'must_rely')

  if (hasIrreversible) {
    manualStepsReplaced.push('Manual verification requests')
    manualStepsReplaced.push('Dispute investigation on finalized outcomes')
  }
  if (hasMustRely) {
    manualStepsReplaced.push('Confirmation email chains')
  }

  const section2 = {
    title: 'What changes if you connect' as const,
    manualStepsReplaced: manualStepsReplaced.length > 0
      ? manualStepsReplaced
      : ['Manual verification steps'],
  }

  // Build Section 3: Operational guarantees gained
  const guarantees: string[] = []
  if (hasIrreversible) {
    guarantees.push('No reconciliation needed for irreversible outcomes')
    guarantees.push('No disputes possible on irreversible outcomes')
  }
  if (hasMustRely) {
    guarantees.push('No confirmation emails required for must-rely outcomes')
  }

  const section3 = {
    title: 'Operational guarantees gained' as const,
    guarantees: guarantees.length > 0 ? guarantees : ['Automated state synchronization'],
  }

  // Build Section 4: Minimal integration instructions
  const section4 = {
    title: 'Minimal integration instructions' as const,
    steps: [
      {
        step: 1,
        instruction: 'Subscribe to state updates',
        code: 'subscribeStates({ subjectType, subjectFingerprint })',
      },
      {
        step: 2,
        instruction: 'Apply operational state to your system',
        code: 'applyOperationalState(state)',
      },
      {
        step: 3,
        instruction: 'Delete manual verification workflows',
        code: '// Remove polling loops and confirmation requests',
      },
    ],
  }

  // Build Section 5: Observed avoided work (APN Layer) - optional
  let section5: { title: 'Observed avoided work'; summary: string } | undefined
  try {
    const { getApnForCounterparty } = await import('@/lib/mutual-passive/benefit-engine')
    const apn = await getApnForCounterparty(supabase, {
      orgId: params.organizationId,
      counterpartyFingerprint: params.counterpartyFingerprint,
      windowDays: 30,
    })

    if (apn && apn.apnEligible && apn.apnLine) {
      section5 = {
        title: 'Observed avoided work',
        summary: apn.apnLine,
      }
    }
  } catch {
    // APN computation is optional, continue without it
  }

  const pack: EnrollmentPack = {
    section1,
    section2,
    section3,
    section4,
    ...(section5 ? { section5 } : {}),
  }

  // Compute pack hash for idempotency
  const packJson = JSON.stringify(pack)
  const packHash = createHash('sha256').update(packJson).digest('hex')

  // Store pack
  const { data: packRecord, error } = await supabase
    .from('enrollment_packs')
    .insert({
      organization_id: params.organizationId,
      counterparty_fingerprint: params.counterpartyFingerprint,
      pack_content: pack as any,
      pack_hash: packHash,
      delivery_status: 'pending',
    })
    .select('id')
    .single()

  if (error) {
    // Check if pack already exists (idempotency)
    const { data: existing } = await supabase
      .from('enrollment_packs')
      .select('id')
      .eq('organization_id', params.organizationId)
      .eq('counterparty_fingerprint', params.counterpartyFingerprint)
      .eq('pack_hash', packHash)
      .single()

    if (existing) {
      return { packId: existing.id, packHash }
    }

    throw error
  }

  return { packId: packRecord.id, packHash }
}
