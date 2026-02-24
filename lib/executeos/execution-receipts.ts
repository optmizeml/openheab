/**
 * Execution Receipts
 * Convert execution events and metrics into tangible deliverables
 * EXECUTE-FIRST: Receipts show what was actually executed, not drafts
 */

import { createClient } from '@/lib/supabase/server'
import { createDeliverable, DeliverableType } from './deliverables'

/**
 * Generate execution receipts from actual execution data
 * Called after execution steps complete
 */
export async function generateExecutionReceipts(
  goalId: string,
  goalType: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  // Fetch execution events and metrics
  const { data: events } = await supabase
    .from('execution_events')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: true })

  const { data: metrics } = await supabase
    .from('outcome_metrics')
    .select('*')
    .eq('goal_id', goalId)

  if (!events || events.length === 0) {
    return // No execution data yet
  }

  // Generate receipts based on goal type
  switch (goalType) {
    case 'GET_CLIENTS':
      await generateGetClientsReceipts(goalId, events, metrics || [])
      break
    case 'APPLY_JOBS':
      await generateApplyJobsReceipts(goalId, events, metrics || [])
      break
    case 'RUN_SOCIAL':
      await generateRunSocialReceipts(goalId, events, metrics || [])
      break
    case 'CUSTOM_EXECUTION':
      await generateCustomExecutionReceipts(goalId, events, metrics || [])
      break
  }
}

/**
 * Generate receipts for GET_CLIENTS goal
 */
async function generateGetClientsReceipts(
  goalId: string,
  events: any[],
  metrics: any[]
): Promise<void> {
  // Extract execution data from events
  const emailsSent = events.filter(e => 
    e.kind === 'result' && e.message?.includes('Sent') ||
    e.kind === 'email_sent'
  )
  
  const repliesReceived = events.filter(e => 
    e.kind === 'reply_received'
  )
  
  const qualifiedLeads = events.filter(e => 
    e.kind === 'qualified_lead'
  )
  
  const callLinksSent = events.filter(e => 
    e.kind === 'call_link_sent'
  )

  // Get metrics
  const emailsSentCount = metrics.find(m => m.key === 'emails_sent')?.value || emailsSent.length
  const repliesCount = metrics.find(m => m.key === 'replies_received')?.value || repliesReceived.length
  const qualifiedCount = metrics.find(m => m.key === 'qualified_leads')?.value || qualifiedLeads.length
  const callLinksCount = metrics.find(m => m.key === 'call_links_sent')?.value || callLinksSent.length

  // Fetch sent emails from database
  const supabase = await createClient()
  const { data: sentEmails } = await supabase
    .from('sent_emails')
    .select('*')
    .eq('goal_id', goalId)
    .order('sent_at', { ascending: false })

  // Receipt 1: Emails Sent Log
  if (emailsSentCount > 0 && sentEmails && sentEmails.length > 0) {
    const emailList = sentEmails.map((email: any) => ({
      to: email.to_email,
      name: email.to_name,
      company: email.to_company,
      subject: email.subject,
      sentAt: email.sent_at,
      hasReply: !!email.reply_received_at,
      qualified: email.qualified || false,
    }))

    await createDeliverable(goalId, 'list', `Emails Sent: ${emailsSentCount}`, {
      json: {
        count: emailsSentCount,
        emails: emailList,
        summary: `Successfully sent ${emailsSentCount} outreach emails`,
      },
    })
  }

  // Receipt 2: Replies Received
  if (repliesCount > 0) {
    const replies = sentEmails?.filter((e: any) => e.reply_received_at) || []
    const repliesList = replies.map((email: any) => ({
      from: email.to_email,
      name: email.to_name,
      receivedAt: email.reply_received_at,
      replyBody: email.reply_body?.substring(0, 200) + (email.reply_body?.length > 200 ? '...' : ''),
      qualified: email.qualified || false,
    }))

    await createDeliverable(goalId, 'list', `Replies Received: ${repliesCount}`, {
      json: {
        count: repliesCount,
        replies: repliesList,
        summary: `Received ${repliesCount} replies from outreach campaign`,
      },
    })
  }

  // Receipt 3: Qualified Leads
  if (qualifiedCount > 0) {
    const qualified = sentEmails?.filter((e: any) => e.qualified) || []
    const qualifiedList = qualified.map((email: any) => ({
      email: email.to_email,
      name: email.to_name,
      company: email.to_company,
      qualifiedAt: email.reply_received_at,
      calendlySent: !!email.calendly_link_sent_at,
    }))

    await createDeliverable(goalId, 'list', `Qualified Leads: ${qualifiedCount}`, {
      json: {
        count: qualifiedCount,
        leads: qualifiedList,
        summary: `${qualifiedCount} leads qualified and ready for follow-up`,
      },
    })
  }

  // Receipt 4: Follow-ups Sent
  if (callLinksCount > 0) {
    const followUps = sentEmails?.filter((e: any) => e.calendly_link_sent_at) || []
    const followUpsList = followUps.map((email: any) => ({
      to: email.to_email,
      name: email.to_name,
      sentAt: email.calendly_link_sent_at,
    }))

    await createDeliverable(goalId, 'list', `Calendly Links Sent: ${callLinksCount}`, {
      json: {
        count: callLinksCount,
        followUps: followUpsList,
        summary: `Sent ${callLinksCount} Calendly links to qualified leads`,
      },
    })
  }

  // Receipt 5: Execution Summary
  await createDeliverable(goalId, 'plan', 'Execution Summary', {
    json: {
      totalEmailsSent: emailsSentCount,
      totalReplies: repliesCount,
      qualifiedLeads: qualifiedCount,
      callLinksSent: callLinksCount,
      responseRate: emailsSentCount > 0 ? ((repliesCount / emailsSentCount) * 100).toFixed(1) + '%' : '0%',
      qualificationRate: repliesCount > 0 ? ((qualifiedCount / repliesCount) * 100).toFixed(1) + '%' : '0%',
      executionStatus: 'completed',
    },
  })
}

/**
 * Generate receipts for APPLY_JOBS goal
 */
async function generateApplyJobsReceipts(
  goalId: string,
  events: any[],
  metrics: any[]
): Promise<void> {
  const applicationsSubmitted = events.filter(e => 
    e.kind === 'plan_step_completed' && e.message?.includes('application')
  )

  const count = applicationsSubmitted.length

  if (count > 0) {
    await createDeliverable(goalId, 'list', `Applications Submitted: ${count}`, {
      json: {
        count,
        summary: `Successfully submitted ${count} job applications`,
      },
    })
  }

  // Execution Summary
  await createDeliverable(goalId, 'plan', 'Execution Summary', {
    json: {
      applicationsSubmitted: count,
      executionStatus: 'completed',
    },
  })
}

/**
 * Generate receipts for RUN_SOCIAL goal
 */
async function generateRunSocialReceipts(
  goalId: string,
  events: any[],
  metrics: any[]
): Promise<void> {
  const postsPublished = events.filter(e => 
    e.kind === 'plan_step_completed' && e.message?.includes('post')
  )

  const count = postsPublished.length

  if (count > 0) {
    await createDeliverable(goalId, 'list', `Posts Published: ${count}`, {
      json: {
        count,
        summary: `Successfully published ${count} social media posts`,
      },
    })
  }

  // Execution Summary
  await createDeliverable(goalId, 'plan', 'Execution Summary', {
    json: {
      postsPublished: count,
      executionStatus: 'completed',
    },
  })
}

/**
 * Generate receipts for CUSTOM_EXECUTION goal
 */
async function generateCustomExecutionReceipts(
  goalId: string,
  events: any[],
  metrics: any[]
): Promise<void> {
  const executedSteps = events.filter(e => 
    e.kind === 'plan_step_completed'
  )

  const simulatedSteps = events.filter(e => 
    e.kind === 'plan_step_simulated'
  )

  await createDeliverable(goalId, 'plan', 'Execution Summary', {
    json: {
      stepsExecuted: executedSteps.length,
      stepsSimulated: simulatedSteps.length,
      totalSteps: executedSteps.length + simulatedSteps.length,
      executionStatus: 'completed',
    },
  })
}

/**
 * PHASE A3: Generate receipt for a single execution step
 */
export async function generateStepReceipt(
  stepId: string,
  capability: string,
  result: any,
  goalId: string,
  runId: string
): Promise<{ title: string; summary: string; proof?: any }> {
  const supabase = await createClient()

  // Extract proof from result if available
  const proof = result?.proofBundle || result?.proof || undefined

  // Generate receipt based on capability
  let title = 'Step completed'
  let summary = 'This step has been completed.'

  if (capability === 'email.send') {
    title = 'Email sent'
    summary = `Email sent to ${result?.recipients?.length || 1} recipient(s).`
    if (result?.messageId) {
      summary += ` Message ID: ${result.messageId}`
    }
  } else if (capability === 'calendar.create_event') {
    title = 'Calendar event created'
    summary = `Event "${result?.title || 'Untitled'}" created.`
    if (result?.eventId) {
      summary += ` Event ID: ${result.eventId}`
    }
  } else if (capability.includes('social.post')) {
    title = 'Social post published'
    summary = `Post published on ${result?.platform || 'social media'}.`
    if (result?.postId) {
      summary += ` Post ID: ${result.postId}`
    }
    if (result?.url) {
      summary += ` ${result.url}`
    }
  } else if (capability.includes('phone.call')) {
    title = 'Phone call completed'
    summary = `Call to ${result?.to || 'recipient'} completed.`
    if (result?.callSid) {
      summary += ` Call SID: ${result.callSid}`
    }
    if (result?.duration) {
      summary += ` Duration: ${result.duration}s`
    }
  } else if (capability.startsWith('web.')) {
    title = 'Web action completed'
    summary = `Web action completed successfully.`
    if (result?.url) {
      summary += ` ${result.url}`
    }
  }

  // Store receipt in database for later retrieval
  try {
    await supabase.from('execution_receipts').insert({
      goal_id: goalId,
      run_id: runId,
      step_id: stepId,
      capability,
      title,
      summary,
      proof: proof ? JSON.stringify(proof) : null,
      result: result ? JSON.stringify(result) : null,
    })
  } catch (error) {
    console.warn('Failed to store step receipt:', error)
  }

  return {
    title,
    summary,
    proof,
  }
}
