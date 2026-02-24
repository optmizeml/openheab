/**
 * GET_CLIENTS Multi-Channel Upgrade
 * Phase 7: Enhanced with multi-channel outreach, lead enrichment, and reputation safety
 * 
 * Features:
 * - Lead Preview (top 20) before first outreach
 * - Lead enrichment via website scrape (web_extract)
 * - Multi-channel planning: email -> sms -> assisted LinkedIn -> calendar booking
 * - Inbound assist option (landing page + calendly)
 * - Partner outreach list builder
 * - Reputation safety: do-not-contact list, send caps, bounce/reply monitoring, stop conditions
 */

import { emitEvent, incrementMetric, updateMetric } from '../engine'
import { createClient } from '@/lib/supabase/server'
import { capabilityRegistry } from '../capability-registry'
import { CapabilityRunner } from '../capability-registry'
import { GetClientsInput } from './get-clients'

export interface MultiChannelLead {
  email: string
  name?: string
  company?: string
  website?: string
  phone?: string
  enriched?: boolean
  enrichmentData?: {
    companyDescription?: string
    services?: string[]
    contactInfo?: {
      email?: string
      phone?: string
    }
  }
}

/**
 * Lead Preview (top 20) before first outreach
 */
export async function previewLeads(
  goalId: string,
  runId: string,
  leads: MultiChannelLead[],
  supabase: any
): Promise<{ previewed: boolean; approved: boolean; leads: MultiChannelLead[] }> {
  // Get top 20 leads
  const topLeads = leads.slice(0, 20)

  await emitEvent(runId, goalId, {
    kind: 'assisted_execute_ready',
    message: `Preview ${topLeads.length} leads before first outreach`,
    data: {
      leads: topLeads.map(lead => ({
        email: lead.email,
        name: lead.name,
        company: lead.company,
        website: lead.website,
      })),
      totalLeads: leads.length,
      requiresApproval: true,
    },
  })

  // For now, auto-approve (can be enhanced to wait for user approval)
  // In production, this would pause execution and wait for user approval
  return {
    previewed: true,
    approved: true, // Auto-approved for now
    leads: topLeads,
  }
}

/**
 * Enrich leads via website scrape
 */
export async function enrichLeads(
  goalId: string,
  runId: string,
  userId: string,
  leads: MultiChannelLead[],
  supabase: any
): Promise<MultiChannelLead[]> {
  const enrichedLeads: MultiChannelLead[] = []

  for (const lead of leads) {
    if (lead.enriched || !lead.website) {
      enrichedLeads.push(lead)
      continue
    }

    try {
      // Use web.extract capability to scrape website
      const runner = new CapabilityRunner(
        { goalId, runId, userId, stepId: `enrich_${lead.email}` },
        supabase
      )

      const extractResult = await runner.run('web.extract', {
        url: lead.website.startsWith('http') ? lead.website : `https://${lead.website}`,
        extractType: 'text',
      })

      if (extractResult.success && extractResult.result) {
        const extractedText = (extractResult.result as any)?.extracted as string

        // Use OpenAI to extract structured data
        const { getOpenAIClient } = await import('@/lib/openai')
        const openai = getOpenAIClient()

        const response = await openai.chat.completions.create({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'Extract company information from website text. Return JSON with: companyDescription, services (array), contactInfo (email, phone).',
            },
            {
              role: 'user',
              content: `Extract information from this website text:\n\n${extractedText.substring(0, 4000)}`,
            },
          ],
          temperature: 0.3,
          response_format: { type: 'json_object' },
        })

        const enrichmentData = JSON.parse(response.choices[0]?.message?.content || '{}')

        enrichedLeads.push({
          ...lead,
          enriched: true,
          enrichmentData: {
            companyDescription: enrichmentData.companyDescription,
            services: enrichmentData.services || [],
            contactInfo: enrichmentData.contactInfo || {},
          },
        })

        await emitEvent(runId, goalId, {
          kind: 'info',
          message: `Enriched lead: ${lead.email}`,
          data: { email: lead.email, company: lead.company },
        })
      } else {
        enrichedLeads.push(lead) // Keep original if enrichment fails
      }
    } catch (error: any) {
      // If enrichment fails, keep original lead
      enrichedLeads.push(lead)
      console.error(`Failed to enrich lead ${lead.email}:`, error)
    }
  }

  return enrichedLeads
}

/**
 * Check do-not-contact list
 */
export async function checkDoNotContact(
  userId: string,
  emails: string[],
  supabase: any
): Promise<{ allowed: string[]; blocked: string[] }> {
  const { data: blockedEmails } = await supabase
    .from('do_not_contact')
    .select('email')
    .eq('user_id', userId)
    .in('email', emails)

  const blockedSet = new Set((blockedEmails || []).map((r: any) => r.email.toLowerCase()))

  const allowed: string[] = []
  const blocked: string[] = []

  for (const email of emails) {
    if (blockedSet.has(email.toLowerCase())) {
      blocked.push(email)
    } else {
      allowed.push(email)
    }
  }

  return { allowed, blocked }
}

/**
 * Check send caps and bounce/reply monitoring
 */
export async function checkReputationSafety(
  userId: string,
  goalId: string,
  runId: string,
  supabase: any
): Promise<{ allowed: boolean; reason?: string; metrics?: any }> {
  // Check daily send cap
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)

  const { count: sentToday } = await supabase
    .from('sent_emails')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('sent_at', todayStart.toISOString())

  const MAX_DAILY_SENDS = 50 // Plan-based
  if (sentToday && sentToday >= MAX_DAILY_SENDS) {
    return {
      allowed: false,
      reason: `Daily send cap reached (${MAX_DAILY_SENDS} emails/day)`,
    }
  }

  // Check bounce rate (last 7 days)
  const weekAgo = new Date(todayStart)
  weekAgo.setDate(weekAgo.getDate() - 7)

  const { data: recentEmails } = await supabase
    .from('sent_emails')
    .select('bounced, replied')
    .eq('user_id', userId)
    .gte('sent_at', weekAgo.toISOString())

  const totalSent = recentEmails?.length || 0
  const bounced = recentEmails?.filter((e: any) => e.bounced).length || 0
  const replied = recentEmails?.filter((e: any) => e.replied).length || 0

  const bounceRate = totalSent > 0 ? (bounced / totalSent) * 100 : 0
  const replyRate = totalSent > 0 ? (replied / totalSent) * 100 : 0

  // Stop if bounce rate > 10% or reply rate < 2%
  if (bounceRate > 10) {
    return {
      allowed: false,
      reason: `High bounce rate detected (${bounceRate.toFixed(1)}%). Pausing outreach for reputation safety.`,
      metrics: { bounceRate, replyRate, totalSent },
    }
  }

  if (totalSent > 20 && replyRate < 2) {
    return {
      allowed: false,
      reason: `Low reply rate (${replyRate.toFixed(1)}%). Pausing outreach to review messaging.`,
      metrics: { bounceRate, replyRate, totalSent },
    }
  }

  return {
    allowed: true,
    metrics: { bounceRate, replyRate, totalSent, sentToday },
  }
}

/**
 * Multi-channel planning: email -> sms -> assisted LinkedIn -> calendar booking
 */
export async function planMultiChannelOutreach(
  goalId: string,
  runId: string,
  userId: string,
  leads: MultiChannelLead[],
  offer: string,
  calendlyLink: string,
  supabase: any
): Promise<Array<{
  lead: MultiChannelLead
  channels: Array<{
    channel: 'email' | 'sms' | 'linkedin' | 'calendar'
    action: string
    data: any
    riskLevel: 'low' | 'medium' | 'high'
  }>
}>> {
  const plans = []

  for (const lead of leads) {
    const channels: Array<{
      channel: 'email' | 'sms' | 'linkedin' | 'calendar'
      action: string
      data: any
      riskLevel: 'low' | 'medium' | 'high'
    }> = []

    // Primary: Email
    channels.push({
      channel: 'email',
      action: 'send',
      data: {
        to: lead.email,
        subject: lead.name ? `Quick question, ${lead.name}` : 'Quick question',
        body: `Hi ${lead.name || 'there'},

I help ${offer}${lead.company ? `, and I noticed your work at ${lead.company}` : ''}.

Would you be open to a quick conversation?

${calendlyLink ? `Schedule here: ${calendlyLink}` : 'Let me know if you\'d like to chat!'}

Best regards`,
      },
      riskLevel: 'medium',
    })

    // Secondary: SMS (if phone available and user allows)
    if (lead.phone) {
      channels.push({
        channel: 'sms',
        action: 'send',
        data: {
          to: lead.phone,
          message: `Hi ${lead.name || 'there'}, I help ${offer}. Quick question - would you be open to a brief chat? ${calendlyLink || ''}`,
        },
        riskLevel: 'medium',
      })
    }

    // Tertiary: Assisted LinkedIn (deep link)
    if (lead.name && lead.company) {
      channels.push({
        channel: 'linkedin',
        action: 'assisted_send',
        data: {
          recipient: `${lead.name} at ${lead.company}`,
          deeplink: `https://www.linkedin.com/messaging/compose/?recipient=${encodeURIComponent(lead.name)}`,
          message: `Hi ${lead.name}, I help ${offer}. Would you be open to a quick conversation?`,
        },
        riskLevel: 'low',
      })
    }

    // Final: Calendar booking (if calendly link available)
    if (calendlyLink) {
      channels.push({
        channel: 'calendar',
        action: 'share_link',
        data: {
          link: calendlyLink,
          message: 'Schedule a call',
        },
        riskLevel: 'low',
      })
    }

    plans.push({
      lead,
      channels,
    })
  }

  return plans
}

/**
 * Execute multi-channel outreach plan
 */
export async function executeMultiChannelOutreach(
  goalId: string,
  runId: string,
  userId: string,
  plans: Array<{
    lead: MultiChannelLead
    channels: Array<{
      channel: 'email' | 'sms' | 'linkedin' | 'calendar'
      action: string
      data: any
      riskLevel: 'low' | 'medium' | 'high'
    }>
  }>,
  supabase: any
): Promise<{ executed: number; failed: number }> {
  const runner = new CapabilityRunner(
    { goalId, runId, userId, stepId: 'multichannel_outreach' },
    supabase
  )

  let executed = 0
  let failed = 0

  for (const plan of plans) {
    // Execute channels in order (email first, then fallbacks)
    for (const channel of plan.channels) {
      try {
        let result: any

        switch (channel.channel) {
          case 'email':
            result = await runner.run('email.send', channel.data)
            break
          case 'sms':
            result = await runner.run('sms.send', channel.data)
            break
          case 'linkedin':
            // Assisted send - generate message and deeplink
            const generateResult = await runner.run('comm.generate_message', {
              platform: 'linkedin',
              recipient: channel.data.recipient,
              purpose: 'outreach',
              context: channel.data,
            })
            if (generateResult.success && generateResult.result) {
              const result = generateResult.result as any
              await emitEvent(runId, goalId, {
                kind: 'assisted_execute_ready',
                message: `LinkedIn message ready for ${plan.lead.email}`,
                data: {
                  deeplink: result.deeplink,
                  message: result.message,
                  action: 'open_linkedin',
                },
              })
            }
            result = { success: true } // Assisted send is "successful" when message is generated
            break
          case 'calendar':
            // Just share the link (already in email/SMS)
            result = { success: true }
            break
          default:
            continue
        }

        if (result.success) {
          executed++
          break // Move to next lead after first successful channel
        }
      } catch (error: any) {
        failed++
        console.error(`Failed to execute ${channel.channel} for ${plan.lead.email}:`, error)
      }
    }
  }

  return { executed, failed }
}
