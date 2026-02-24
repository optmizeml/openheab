/**
 * COMMITMENT OWNERSHIP ENGINE - Commitment Detection
 * 
 * PHASE 2: Detect commitments from various sources
 */

import { createClient } from '@/lib/supabase/server'
import { createCommitment } from './commitment-model'
import type { CommitmentCategory, OwnerType, CommitmentSource } from './commitment-model'

/**
 * Detect commitments from various sources
 */
export async function detectCommitments(organizationId: string): Promise<void> {
  // Detect from recurring invoices
  await detectRecurringInvoices(organizationId)

  // Detect from vendor emails
  await detectVendorEmailCommitments(organizationId)

  // Detect from support SLAs
  await detectSupportSLAs(organizationId)

  // Detect from contracts
  await detectContractCommitments(organizationId)

  // Detect from historical cadence patterns
  await detectHistoricalPatterns(organizationId)

  // Detect from guarantees
  await detectGuaranteeCommitments(organizationId)

  // Detect from predicted events
  await detectPredictedEventCommitments(organizationId)
}

/**
 * Detect recurring invoices (3+ occurrences → commitment)
 */
async function detectRecurringInvoices(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get invoices grouped by vendor and month
  const { data: invoices } = await supabase
    .from('proof_anchors')
    .select('domain, created_at')
    .eq('organization_id', organizationId)
    .like('proof_type', '%invoice%')
    .order('created_at', { ascending: false })
    .limit(100)

  if (!invoices || invoices.length < 3) {
    return
  }

  // Group by domain and check for cadence
  const byDomain = new Map<string, Date[]>()
  for (const invoice of invoices) {
    if (!invoice.domain) continue
    if (!byDomain.has(invoice.domain)) {
      byDomain.set(invoice.domain, [])
    }
    byDomain.get(invoice.domain)!.push(new Date(invoice.created_at))
  }

  // Check each domain for recurring pattern
  for (const [domain, dates] of byDomain.entries()) {
    if (dates.length < 3) continue

    // Sort dates
    dates.sort((a, b) => a.getTime() - b.getTime())

    // Check if intervals are consistent (within 5 days variance)
    const intervals: number[] = []
    for (let i = 1; i < dates.length; i++) {
      const daysDiff = (dates[i].getTime() - dates[i - 1].getTime()) / (1000 * 60 * 60 * 24)
      intervals.push(daysDiff)
    }

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
    const variance = intervals.reduce((sum, interval) => sum + Math.abs(interval - avgInterval), 0) / intervals.length

    // If variance is low (consistent pattern), create commitment
    if (variance < 5 && avgInterval >= 20 && avgInterval <= 35) {
      // Monthly pattern detected
      const lastDate = dates[dates.length - 1]
      const nextOccurrence = new Date(lastDate)
      nextOccurrence.setDate(nextOccurrence.getDate() + Math.round(avgInterval))

      // Check if commitment already exists
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('domain', domain)
        .eq('category', 'billing')
        .eq('expected_cadence', 'recurring')
        .single()

      if (!existing) {
        await createCommitment(organizationId, {
          title: `Monthly invoice from ${domain}`,
          category: 'billing',
          expectedCadence: 'recurring',
          expectedNextOccurrence: nextOccurrence,
          toleranceWindowHours: 48,
          ownerType: 'vendor',
          source: 'inferred',
          domain,
          metadata: {
            interval_days: Math.round(avgInterval),
            detected_from_invoices: dates.length,
          },
        })
      }
    }
  }
}

/**
 * Detect commitments from vendor emails
 */
async function detectVendorEmailCommitments(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get emails with commitment language
  const { data: emails } = await supabase
    .from('gmail_messages')
    .select('id, subject, body, from_email, created_at')
    .eq('organization_id', organizationId)
    .or('subject.ilike.%invoice%,subject.ilike.%renewal%,subject.ilike.%subscription%')
    .order('created_at', { ascending: false })
    .limit(50)

  if (!emails) return

  const commitmentPatterns = [
    { pattern: /we will send/i, type: 'email' as const },
    { pattern: /your subscription renews/i, type: 'email' as const },
    { pattern: /invoice will be sent/i, type: 'email' as const },
    { pattern: /renewal date/i, type: 'email' as const },
  ]

  for (const email of emails) {
    const text = `${email.subject} ${email.body || ''}`.toLowerCase()

    for (const { pattern, type } of commitmentPatterns) {
      if (pattern.test(text)) {
        // Extract domain from email
        const domain = email.from_email?.split('@')[1]

        if (domain) {
          // Check if commitment already exists
          const { data: existing } = await supabase
            .from('commitments')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('domain', domain)
            .eq('source', 'email')
            .single()

          if (!existing) {
            await createCommitment(organizationId, {
              title: `Email commitment from ${domain}`,
              category: 'billing',
              expectedCadence: 'recurring',
              expectedNextOccurrence: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // Default: 30 days
              toleranceWindowHours: 48,
              ownerType: 'vendor',
              source: 'email',
              domain,
              metadata: {
                email_id: email.id,
                detected_pattern: type,
              },
            })
          }
        }
        break
      }
    }
  }
}

/**
 * Detect support SLAs
 */
async function detectSupportSLAs(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get support tickets with SLAs
  const { data: tickets } = await supabase
    .from('operation_items')
    .select('id, category, details, created_at')
    .eq('organization_id', organizationId)
    .eq('category', 'support')
    .limit(50)

  if (!tickets) return

  for (const ticket of tickets) {
    const details = ticket.details as any
    if (details?.sla_hours) {
      const slaHours = details.sla_hours as number
      const createdAt = new Date(ticket.created_at)
      const expectedResponse = new Date(createdAt.getTime() + slaHours * 60 * 60 * 1000)

      // Check if commitment already exists
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('source', 'portal')
        .eq('category', 'support')
        .single()

      if (!existing && expectedResponse > new Date()) {
        await createCommitment(organizationId, {
          title: `Support response SLA`,
          category: 'support',
          expectedCadence: 'once',
          expectedNextOccurrence: expectedResponse,
          toleranceWindowHours: 2,
          ownerType: 'vendor',
          source: 'portal',
          metadata: {
            operation_item_id: ticket.id,
            sla_hours: slaHours,
          },
        })
      }
    }
  }
}

/**
 * Detect contract commitments
 */
async function detectContractCommitments(organizationId: string): Promise<void> {
  // This would integrate with contract parsing if available
  // For now, placeholder
}

/**
 * Detect from historical patterns
 */
async function detectHistoricalPatterns(organizationId: string): Promise<void> {
  const supabase = await createClient()

  // Get operation items by category and check for patterns
  const { data: items } = await supabase
    .from('operation_items')
    .select('category, created_at, domain')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (!items || items.length < 3) return

  // Group by category and domain
  const byCategoryDomain = new Map<string, Date[]>()
  for (const item of items) {
    const key = `${item.category}:${item.domain || 'unknown'}`
    if (!byCategoryDomain.has(key)) {
      byCategoryDomain.set(key, [])
    }
    byCategoryDomain.get(key)!.push(new Date(item.created_at))
  }

  // Check for recurring patterns
  for (const [key, dates] of byCategoryDomain.entries()) {
    if (dates.length < 3) continue

    dates.sort((a, b) => a.getTime() - b.getTime())
    const intervals: number[] = []
    for (let i = 1; i < dates.length; i++) {
      const daysDiff = (dates[i].getTime() - dates[i - 1].getTime()) / (1000 * 60 * 60 * 24)
      intervals.push(daysDiff)
    }

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
    const variance = intervals.reduce((sum, interval) => sum + Math.abs(interval - avgInterval), 0) / intervals.length

    if (variance < 7 && avgInterval >= 7) {
      const [category, domain] = key.split(':')
      const lastDate = dates[dates.length - 1]
      const nextOccurrence = new Date(lastDate)
      nextOccurrence.setDate(nextOccurrence.getDate() + Math.round(avgInterval))

      // Check if commitment already exists
      const { data: existing } = await supabase
        .from('commitments')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('category', category)
        .eq('domain', domain === 'unknown' ? null : domain)
        .eq('expected_cadence', 'recurring')
        .single()

      if (!existing) {
        await createCommitment(organizationId, {
          title: `Recurring ${category} from ${domain || 'vendor'}`,
          category: category as CommitmentCategory,
          expectedCadence: 'recurring',
          expectedNextOccurrence: nextOccurrence,
          toleranceWindowHours: 24,
          ownerType: 'vendor',
          source: 'inferred',
          domain: domain === 'unknown' ? undefined : domain,
          metadata: {
            interval_days: Math.round(avgInterval),
            detected_from_items: dates.length,
          },
        })
      }
    }
  }
}

/**
 * Detect commitments from guarantees
 */
async function detectGuaranteeCommitments(organizationId: string): Promise<void> {
  const supabase = await createClient()

  const { data: guarantees } = await supabase
    .from('guarantees')
    .select('id, description, type')
    .eq('user_id', (await supabase.auth.getUser()).data.user?.id)
    .limit(20)

  if (!guarantees) return

  for (const guarantee of guarantees) {
    // Check if commitment already linked
    const { data: existing } = await supabase
      .from('commitments')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('guarantee_linked', guarantee.id)
      .single()

    if (!existing) {
      // Create commitment from guarantee
      await createCommitment(organizationId, {
        title: `Guarantee: ${guarantee.description}`,
        category: 'internal',
        expectedCadence: 'recurring',
        expectedNextOccurrence: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Check weekly
        toleranceWindowHours: 24,
        ownerType: 'system',
        source: 'manual',
        guaranteeLinked: guarantee.id,
        metadata: {
          guarantee_type: guarantee.type,
        },
      })
    }
  }
}

/**
 * Detect commitments from predicted events
 */
async function detectPredictedEventCommitments(organizationId: string): Promise<void> {
  const supabase = await createClient()

  const { data: predictedEvents } = await supabase
    .from('predicted_events')
    .select('id, category, expected_occurrence_at, source_signals')
    .eq('organization_id', organizationId)
    .eq('status', 'watching')
    .limit(20)

  if (!predictedEvents) return

  for (const event of predictedEvents) {
    // Extract domain from source signals
    const domainSignal = event.source_signals?.find((s: string) => s.includes('domain:'))
    const domain = domainSignal?.split(':')[1]

    // Check if commitment already exists
    const { data: existing } = await supabase
      .from('commitments')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('created_from_pattern', event.id)
      .single()

    if (!existing) {
      await createCommitment(organizationId, {
        title: `Predicted ${event.category} event`,
        category: event.category as CommitmentCategory,
        expectedCadence: 'once',
        expectedNextOccurrence: new Date(event.expected_occurrence_at),
        toleranceWindowHours: 24,
        ownerType: 'vendor',
        source: 'pattern',
        domain,
        createdFromPattern: event.id,
        metadata: {
          predicted_event_id: event.id,
        },
      })
    }
  }
}
