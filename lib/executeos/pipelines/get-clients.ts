/**
 * GET_CLIENTS Pipeline
 * Fully working Gmail-based client acquisition
 */

import { emitEvent, incrementMetric, updateMetric } from '../engine'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { withGoogleApiRetry } from '@/lib/utils/retry'
import { createServiceClient } from '@/lib/supabase/service'
import { checkSpamWords, shouldSendEmail, handleBounce } from '../email-safeguards'
import { recordSuccess, applyMemory, recordFailure } from '../outcome-memory'

export interface GetClientsInput {
  offer: string
  idealCustomer: string
  calendlyLink?: string
  leads?: Array<{
    email: string
    name?: string
    company?: string
  }>
  leadsText?: string // Pasted text or CSV
  leadsCSV?: boolean // Flag indicating CSV format
  importMethod?: 'paste' | 'csv' | 'auto' // How leads are imported
  channel?: 'email' | 'instagram' | 'linkedin' | 'all'
  // Legacy fields for backward compatibility
  niche?: string
  targetCustomer?: string
  preferredChannel?: 'email' | 'instagram' | 'linkedin' | 'all'
}

interface Lead {
  email: string
  name?: string
  company?: string
}

export class GetClientsPipeline {
  private static readonly MAX_EMAILS_PER_DAY = 50
  private static readonly MAX_EMAILS_PER_RUN = 10
  private static readonly MIN_DELAY_MS = 30000 // 30 seconds
  private static readonly MAX_DELAY_MS = 120000 // 2 minutes

  static async execute(
    goalId: string,
    runId: string,
    input: GetClientsInput,
    supabase: any
  ): Promise<void> {
    // Normalize input (support both new and legacy formats)
    const offer = input.offer || ''
    const idealCustomer = input.idealCustomer || input.targetCustomer || ''
    const calendlyLink = input.calendlyLink || ''
    const channel = input.channel || input.preferredChannel || 'email'

    await emitEvent(runId, goalId, {
      kind: 'info',
      message: `Starting client acquisition via ${channel}`,
      data: { offer, idealCustomer },
    })

    // Step 1: Load or source leads
    await emitEvent(runId, goalId, {
      kind: 'action',
      message: 'Loading leads...',
    })

    let leads = await this.loadLeads(input, supabase, runId, goalId)
    
    // If no leads and auto sourcing requested, source leads
    if (leads.length === 0 && input.importMethod === 'auto') {
      await emitEvent(runId, goalId, {
        kind: 'lead_search_started',
        message: 'Starting automatic lead discovery...',
        data: { niche: input.niche, idealCustomer },
      })

      const { sourceLeads } = await import('../lead-sourcing')
      const { data: goal } = await supabase
        .from('goals')
        .select('user_id')
        .eq('id', goalId)
        .single()

      if (goal) {
        try {
          const result = await sourceLeads(goalId, goal.user_id, {
            niche: input.niche,
            industry: input.niche,
            maxLeads: 50, // Will be plan-based
          })

          if (result.sourced > 0 && result.leads.length > 0) {
            // Import sourced leads to database
            const { importLeads } = await import('../leads')
            await importLeads(goalId, goal.user_id, result.leads, 'auto')

            await emitEvent(runId, goalId, {
              kind: 'leads_sourced',
              message: `Sourced ${result.sourced} leads automatically`,
              data: { sourced: result.sourced },
            })

            // Fetch imported leads
            const { data: importedLeads } = await supabase
              .from('leads')
              .select('email, name, company, role, website')
              .eq('goal_id', goalId)
              .eq('status', 'new')

            leads = (importedLeads || []).map((lead: any) => ({
              email: lead.email,
              name: lead.name,
              company: lead.company,
              role: lead.role,
              website: lead.website,
            }))
          }
        } catch (error: any) {
          await emitEvent(runId, goalId, {
            kind: 'error',
            message: `Auto sourcing failed: ${error.message}`,
            data: { error: error.message },
          })
        }
      }
    }
    
    if (leads.length === 0) {
      await emitEvent(runId, goalId, {
        kind: 'error',
        message: 'No leads available. Please add leads via paste, CSV upload, or enable auto sourcing.',
      })
      return
    }
    
    await emitEvent(runId, goalId, {
      kind: 'result',
      message: `Loaded ${leads.length} leads`,
      data: { count: leads.length },
    })

    await updateMetric(goalId, 'leads_loaded', leads.length)

    // Step 2: Check Gmail connection (if email channel)
    if (channel === 'email' || channel === 'all') {
      // Get user_id from goal
      const { data: goal } = await supabase
        .from('goals')
        .select('user_id')
        .eq('id', goalId)
        .single()

      if (!goal) {
        await emitEvent(runId, goalId, {
          kind: 'error',
          message: 'Goal not found',
        })
        return
      }

      const { data: oauth } = await supabase
        .from('oauth_connections')
        .select('*')
        .eq('provider', 'google')
        .eq('user_id', goal.user_id)
        .single()

      if (!oauth) {
        await emitEvent(runId, goalId, {
          kind: 'execution_paused',
          message: 'Gmail not connected. Execution paused. Connect Gmail to continue.',
          data: {
            action: 'connect_gmail',
            requiredIntegration: 'gmail',
            userActionRequired: 'Connect Gmail to send emails',
            pausedStep: '3', // Step 3 is email sending
          },
        })
        // Pause execution - user must connect Gmail
        await supabase
          .from('goals')
          .update({ status: 'paused' })
          .eq('id', goalId)
        return // Stop execution
      }
    }

    // Step 3: Draft emails
    await emitEvent(runId, goalId, {
      kind: 'action',
      message: 'Drafting personalized emails...',
    })

    // Get user_id for outcome memory
    const { data: goalData } = await supabase
      .from('goals')
      .select('user_id')
      .eq('id', goalId)
      .single()

    const userId = goalData?.user_id || ''

    const emailDrafts = await this.draftEmails(leads, offer, idealCustomer, calendlyLink, runId, goalId, userId)
    
    await emitEvent(runId, goalId, {
      kind: 'result',
      message: `Drafted ${emailDrafts.length} emails`,
      data: { count: emailDrafts.length },
    })

    // Step 4: Send emails (rate-limited, with delays)
    if (channel === 'email' || channel === 'all') {
    await emitEvent(runId, goalId, {
      kind: 'action',
        message: 'Sending emails via Gmail...',
      })

      // Get user_id for outcome memory (reuse from earlier)
      const sentCount = await this.sendEmailsViaGmail(
        emailDrafts,
        goalId,
        runId,
        supabase,
        userId
      )
    
    await emitEvent(runId, goalId, {
      kind: 'result',
        message: `Sent ${sentCount} emails`,
      data: { count: sentCount },
    })

      // Metrics are updated per email in sendEmailsViaGmail
    } else {
      // For non-email channels, just emit events
      for (const draft of emailDrafts) {
        await emitEvent(runId, goalId, {
          kind: 'info',
          message: `Prepared ${channel} message for ${draft.to}`,
          data: { draft },
        })
      }
    }

    await emitEvent(runId, goalId, {
      kind: 'info',
      message: 'Email sending complete. Reply polling will check for responses.',
    })
  }

  /**
   * Load leads from database or input
   * Made public for use by Autonomous Revenue Engine
   */
  static async loadLeads(
    input: GetClientsInput,
    supabase: any,
    runId: string,
    goalId: string
  ): Promise<Lead[]> {
    // First, check if leads are already in database
    const { data: dbLeads } = await supabase
      .from('leads')
      .select('email, name, company, role, website')
      .eq('goal_id', goalId)
      .eq('status', 'new')

    if (dbLeads && dbLeads.length > 0) {
      await emitEvent(runId, goalId, {
        kind: 'info',
        message: `Loaded ${dbLeads.length} leads from database`,
      })
      return dbLeads.map((lead: any) => ({
        email: lead.email,
        name: lead.name,
        company: lead.company,
        role: lead.role,
        website: lead.website,
      }))
    }

    // If leadsText provided, parse and import to database
    if (input.leadsText) {
      const { parseLeadsFromCSV, parseLeadsFromText, importLeads } = await import('@/lib/executeos/leads')
      
      // Get user_id from goal
      const { data: goal } = await supabase
        .from('goals')
        .select('user_id')
        .eq('id', goalId)
        .single()

      if (!goal) return []

      // Parse based on format
      const isCSV = input.leadsCSV || input.leadsText.includes(',') && input.leadsText.split('\n')[0].includes('email')
      const parsed = isCSV 
        ? parseLeadsFromCSV(input.leadsText)
        : parseLeadsFromText(input.leadsText)

      if (parsed.length > 0) {
        // Import to database
        const { imported, deduped } = await importLeads(
          goalId,
          goal.user_id,
          parsed,
          isCSV ? 'csv' : 'paste'
        )

        await emitEvent(runId, goalId, {
          kind: 'leads_imported',
          message: `Imported ${imported} leads from ${isCSV ? 'CSV' : 'paste'}`,
          data: { imported, deduped, source: isCSV ? 'csv' : 'paste' },
        })

        if (deduped > 0) {
          await emitEvent(runId, goalId, {
            kind: 'leads_deduped',
            message: `Skipped ${deduped} duplicate leads`,
            data: { deduped },
          })
        }

        // Return imported leads
        const { data: importedLeads } = await supabase
          .from('leads')
          .select('email, name, company, role, website')
          .eq('goal_id', goalId)
          .eq('status', 'new')

        return (importedLeads || []).map((lead: any) => ({
          email: lead.email,
          name: lead.name,
          company: lead.company,
          role: lead.role,
          website: lead.website,
        }))
      }
    }

    // Legacy: If leads array provided, use it (but also import to DB)
    if (input.leads && Array.isArray(input.leads) && input.leads.length > 0) {
      const validLeads = input.leads.filter(lead => lead.email && lead.email.includes('@'))
      
      // Import to database
      const { data: goal } = await supabase
        .from('goals')
        .select('user_id')
        .eq('id', goalId)
        .single()

      if (goal) {
        const { importLeads } = await import('@/lib/executeos/leads')
        await importLeads(
          goalId,
          goal.user_id,
          validLeads.map(l => ({ email: l.email, name: l.name, company: l.company })),
          'api'
        )
      }

      return validLeads
    }

    return []
  }


  /**
   * Parse leads from text (CSV or line-separated)
   */
  private static parseLeadsText(text: string): Lead[] {
    const leads: Lead[] = []
    const lines = text.trim().split('\n')

    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue

      // Try CSV format: email,name,company
      if (trimmed.includes(',')) {
        const parts = trimmed.split(',').map(p => p.trim())
        const email = parts[0]
        if (email && email.includes('@')) {
          leads.push({
            email,
            name: parts[1] || undefined,
            company: parts[2] || undefined,
          })
        }
      } else if (trimmed.includes('@')) {
        // Just email
        leads.push({ email: trimmed })
      }
    }

    return leads
  }

  /**
   * Draft personalized emails
   */
  private static async draftEmails(
    leads: Lead[],
    offer: string,
    idealCustomer: string,
    calendlyLink: string,
    runId: string,
    goalId: string,
    userId: string
  ): Promise<Array<{ to: string; name?: string; company?: string; subject: string; body: string }>> {
    const drafts = []

    // Phase 4: Apply outcome memory to get suggestions
    let memory: any = {}
    try {
      memory = await applyMemory(userId, 'GET_CLIENTS', 'email')
    } catch (error) {
      // If memory fails, continue without it
      console.error('Error applying outcome memory:', error)
    }

    const suggestedSubjectLines = memory.suggestedSubjectLines || []
    const avoidSubjectLines = memory.avoidSubjectLines || []

    for (const lead of leads) {
      // Personalize subject (use memory if available)
      let subject = lead.name
        ? `Quick question, ${lead.name}`
        : lead.company
        ? `Quick question about ${lead.company}`
        : 'Quick question'

      // Try to use a successful subject line pattern if available
      if (suggestedSubjectLines.length > 0 && !avoidSubjectLines.includes(subject)) {
        // Use a variation of a successful subject line
        const baseSubject = suggestedSubjectLines[0]
        if (lead.name && baseSubject.includes('Quick question')) {
          subject = baseSubject.replace(/Quick question.*/, `Quick question, ${lead.name}`)
        }
      }

      // Personalize body
      const greeting = lead.name ? `Hi ${lead.name},` : 'Hi there,'
      const companyContext = lead.company ? ` at ${lead.company}` : ''
      const customerContext = idealCustomer ? ` I help ${idealCustomer}` : ''

      const body = `${greeting}

${customerContext} with ${offer}${companyContext ? `, and I noticed your work at ${lead.company}` : ''}.

Would you be open to a quick conversation?

${calendlyLink ? `Schedule here: ${calendlyLink}` : 'Let me know if you\'d like to chat!'}

Best regards`

      drafts.push({
        to: lead.email,
        name: lead.name,
        company: lead.company,
        subject,
        body,
      })

      await emitEvent(runId, goalId, {
        kind: 'result',
        message: `Email draft created for ${lead.email}`,
        data: { email: lead.email, subject },
      })
    }

    return drafts
  }

  /**
   * Send emails via Gmail with rate limiting and delays
   */
  private static async sendEmailsViaGmail(
    drafts: Array<{ to: string; name?: string; company?: string; subject: string; body: string }>,
    goalId: string,
    runId: string,
    supabase: any,
    userId: string
  ): Promise<number> {
    // Use passed userId (or get from goal if not provided)
    let finalUserId = userId
    if (!finalUserId) {
      const { data: goal } = await supabase
        .from('goals')
        .select('user_id')
        .eq('id', goalId)
        .single()

      if (!goal) {
        throw new Error('Goal not found')
      }

      finalUserId = goal.user_id
    }

    // Check daily email count
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const { count: sentToday } = await supabase
      .from('sent_emails')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', finalUserId)
      .gte('sent_at', todayStart.toISOString())

    if (sentToday && sentToday >= this.MAX_EMAILS_PER_DAY) {
      await emitEvent(runId, goalId, {
        kind: 'error',
        message: `Daily email cap reached (${this.MAX_EMAILS_PER_DAY} emails/day)`,
      })
      await updateMetric(goalId, 'daily_cap_reached', 1)
      return 0
    }

    // Limit emails per run
    const emailsToSend = drafts.slice(0, this.MAX_EMAILS_PER_RUN)
    const remainingDaily = this.MAX_EMAILS_PER_DAY - (sentToday || 0)
    const emailsToSendNow = emailsToSend.slice(0, remainingDaily)

    if (emailsToSendNow.length === 0) {
      await emitEvent(runId, goalId, {
        kind: 'error',
        message: 'Daily email cap reached',
      })
      return 0
    }

    // Get Gmail client
    let gmail
    try {
      const oauth2Client = await getGoogleOAuthClient(finalUserId)
      gmail = google.gmail({ version: 'v1', auth: oauth2Client })
    } catch (error: any) {
      await emitEvent(runId, goalId, {
        kind: 'error',
        message: `Gmail authentication failed: ${error.message}`,
      })
      return 0
    }

    let sentCount = 0

    // Get user account info for warm-up pacing
    // Use service client to access user creation date
    const serviceSupabase = createServiceClient()
    const { data: profile } = await serviceSupabase
      .from('profiles')
      .select('created_at')
      .eq('id', userId)
      .single()

    // Fallback: use current date if profile not found (new account)
    const accountCreatedAt = profile?.created_at ? new Date(profile.created_at) : new Date()
    const { count: totalEmailsSent } = await supabase
      .from('sent_emails')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', finalUserId)

    const weekAgo = new Date(todayStart)
    weekAgo.setDate(weekAgo.getDate() - 7)

    const { count: emailsSentThisWeek } = await supabase
      .from('sent_emails')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', finalUserId)
      .gte('sent_at', weekAgo.toISOString())

    for (let i = 0; i < emailsToSendNow.length; i++) {
      const draft = emailsToSendNow[i]

      try {
        // Phase 2: Spam word check
        const spamCheck = checkSpamWords(draft.subject, draft.body)
        if (spamCheck.isSpam) {
          await emitEvent(runId, goalId, {
            kind: 'warning',
            message: `Email to ${draft.to} flagged as spam (score: ${spamCheck.score})`,
            data: {
              email: draft.to,
              triggers: spamCheck.triggers,
              suggestions: spamCheck.suggestions,
            },
          })
          // Skip sending this email
          continue
        }

        // Phase 2: Warm-up pacing check
        const warmupCheck = await shouldSendEmail(
          userId,
          accountCreatedAt,
          sentToday || 0,
          emailsSentThisWeek || 0,
          totalEmailsSent || 0
        )

        if (!warmupCheck.allowed) {
          await emitEvent(runId, goalId, {
            kind: 'rate_limited',
            message: warmupCheck.reason || 'Warm-up limit reached',
            data: { warmupInfo: warmupCheck.warmupInfo },
          })
          break // Stop sending for this run
        }

        // Use warm-up recommended delay if available
        const delayMs = warmupCheck.warmupInfo?.recommendedDelay || 
          Math.floor(Math.random() * (this.MAX_DELAY_MS - this.MIN_DELAY_MS) + this.MIN_DELAY_MS)

        // Random delay between emails (respects warm-up pacing)
        if (i > 0) {
          await new Promise(resolve => setTimeout(resolve, delayMs))
        }

        // Create email message
        const rawMessage = [
          `To: ${draft.to}`,
          `Subject: ${draft.subject}`,
          'Content-Type: text/plain; charset=utf-8',
          '',
          draft.body,
        ].join('\n')

        const encodedMessage = Buffer.from(rawMessage)
          .toString('base64')
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '')

        // Send via Gmail API (with retry)
        const sendResult = await withGoogleApiRetry(
          () => gmail.users.messages.send({
            userId: 'me',
            requestBody: {
              raw: encodedMessage,
            },
          }),
          (attempt, error, delayMs) => {
            console.log(`Gmail send retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
          }
        )

        if (!sendResult.success) {
          // Phase 2: Check for bounce errors
          const errorMessage = sendResult.error?.message || ''
          if (errorMessage.includes('bounce') || errorMessage.includes('invalid') || errorMessage.includes('not found')) {
            await handleBounce(
              {
                email: draft.to,
                bounceType: errorMessage.includes('hard') ? 'hard' : 'soft',
                reason: errorMessage,
                messageId: undefined, // Will be set if we have message ID
              },
              goalId,
              runId,
              supabase
            )
          } else {
            await emitEvent(runId, goalId, {
              kind: 'error',
              message: `Send failed: ${draft.to}`,
              data: { email: draft.to, error: errorMessage },
            })
          }
          continue
        }

        const gmailMessageId = sendResult.data?.data?.id
        const gmailThreadId = sendResult.data?.data?.threadId

        // Store sent email for reply tracking
        await supabase
          .from('sent_emails')
          .insert({
            goal_id: goalId,
            user_id: finalUserId,
            to_email: draft.to,
            to_name: draft.name,
            to_company: draft.company,
            subject: draft.subject,
            body: draft.body,
            gmail_message_id: gmailMessageId,
            gmail_thread_id: gmailThreadId,
          })

        await emitEvent(runId, goalId, {
          kind: 'result',
          message: `Email sent to ${draft.to}`,
          data: { email: draft.to, subject: draft.subject, gmailMessageId },
        })

        await incrementMetric(goalId, 'emails_sent', 1)

        // Phase 4: Record success in outcome memory
        try {
          if (finalUserId) {
            await recordSuccess(finalUserId, 'GET_CLIENTS', {
              subjectLine: draft.subject,
              sendTime: new Date().toISOString(),
              messageTemplate: draft.body.substring(0, 200), // First 200 chars
            })
          }
        } catch (memoryError) {
          // Don't fail email send if memory recording fails
          console.error('Error recording success in outcome memory:', memoryError)
        }

        sentCount++
      } catch (error: any) {
        await emitEvent(runId, goalId, {
          kind: 'error',
          message: `Failed to send email to ${draft.to}: ${error.message}`,
          data: { email: draft.to, error: error.message },
        })

        // Phase 4: Record failure in outcome memory
        try {
          if (finalUserId) {
            await recordFailure(finalUserId, 'GET_CLIENTS', {
              subjectLine: draft.subject,
              reason: error.message,
              error: error.message,
            })
          }
        } catch (memoryError) {
          // Don't fail if memory recording fails
          console.error('Error recording failure in outcome memory:', memoryError)
        }
      }
    }

    return sentCount
  }
}
