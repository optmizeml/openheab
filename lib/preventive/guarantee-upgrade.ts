/**
 * PREVENTIVE OPERATIONS BRAIN - Guarantee Upgrade
 * 
 * PHASE 5: Guarantees evolve from "fix problems" to "problem will not occur"
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Update guarantee prevented count when event is prevented
 */
export async function recordPreventedEvent(
  guaranteeId: string
): Promise<void> {
  const supabase = await createClient()

  const { data: row } = await supabase
    .from('guarantees')
    .select('prevented_count')
    .eq('id', guaranteeId)
    .single()
  const preventedCount = (row?.prevented_count ?? 0) + 1

  await supabase
    .from('guarantees')
    .update({
      prevented_count: preventedCount,
      updated_at: new Date().toISOString(),
    })
    .eq('id', guaranteeId)

  // Check if guarantee should be strengthened
  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('prevented_count, confidence')
    .eq('id', guaranteeId)
    .single()

  if (guarantee && guarantee.prevented_count >= 5) {
    // Strengthen guarantee confidence
    const newConfidence = Math.min(guarantee.confidence + 0.1, 0.95)
    await supabase
      .from('guarantees')
      .update({
        confidence: newConfidence,
      })
      .eq('id', guaranteeId)
  }
}

/**
 * Check if guarantee should be upgraded based on prevention success
 */
export async function checkGuaranteeUpgrade(guaranteeId: string): Promise<void> {
  const supabase = await createClient()

  const { data: guarantee } = await supabase
    .from('guarantees')
    .select('prevented_count, status, type, description')
    .eq('id', guaranteeId)
    .single()

  if (!guarantee) {
    return
  }

  // If guarantee has prevented many events, upgrade description
  if (guarantee.prevented_count >= 10 && guarantee.status === 'active') {
    const upgradedDescription = upgradeGuaranteeDescription(guarantee.type, guarantee.description)

    await supabase
      .from('guarantees')
      .update({
        description: upgradedDescription,
      })
      .eq('id', guaranteeId)

    // Log upgrade
    await supabase
      .from('guarantee_maintenance_log')
      .insert({
        guarantee_id: guaranteeId,
        action_type: 'status_changed',
        description: `Guarantee upgraded: ${guarantee.prevented_count} events prevented`,
        previous_status: guarantee.status,
        new_status: guarantee.status, // Status unchanged, but description upgraded
      })
  }
}

/**
 * Upgrade guarantee description to prevention language
 */
function upgradeGuaranteeDescription(
  guaranteeType: string,
  currentDescription: string
): string {
  // Transform from "fix" language to "prevent" language
  const upgrades: Record<string, string> = {
    invoice_collection: 'Invoices will be collected before they become due',
    refund_follow_up: 'Refunds will be secured before issues arise',
    subscription_protection: 'Renewals will be prevented before they occur',
    account_security: 'Access issues will be prevented before they happen',
  }

  return upgrades[guaranteeType] || currentDescription.replace('will', 'will not occur -')
}

/**
 * Link predicted event to guarantee
 */
export async function linkPredictedEventToGuarantee(
  predictedEventId: string,
  guaranteeId: string
): Promise<void> {
  const supabase = await createClient()

  // Update predicted event metadata
  const { data: event } = await supabase
    .from('predicted_events')
    .select('source_signals')
    .eq('id', predictedEventId)
    .single()

  if (event) {
    const signals = event.source_signals || []
    signals.push(`guarantee:${guaranteeId}`)

    await supabase
      .from('predicted_events')
      .update({ source_signals: signals })
      .eq('id', predictedEventId)
  }
}
