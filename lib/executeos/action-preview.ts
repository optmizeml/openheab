/**
 * Action Preview System
 * Phase 3: Generate previews for actions requiring approval
 */

import { PlanStep } from './planner'

export interface ActionPreview {
  type: 'email' | 'browser' | 'form' | 'dm' | 'other'
  title: string
  description: string
  details: Record<string, any>
  riskLevel: 'low' | 'medium' | 'high'
  canEdit: boolean
}

/**
 * Generate action preview for a step
 */
export async function generateActionPreview(
  step: PlanStep,
  context: {
    goalId: string
    runId: string
    userId: string
    input?: any
  }
): Promise<ActionPreview> {
  const { createServiceClient } = await import('@/lib/supabase/service')
  const supabase = createServiceClient()

  // Get step execution context
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata, execution_plan')
    .eq('id', context.runId)
    .single()

  // Get goal info
  const { data: goal } = await supabase
    .from('goals')
    .select('input_json, type')
    .eq('id', context.goalId)
    .single()

  // Determine preview type based on capabilities
  const primaryCapability = step.requiredCapabilities[0] || ''

  if (primaryCapability === 'email.send' || primaryCapability === 'email.draft') {
    return await generateEmailPreview(step, goal, context)
  }

  if (primaryCapability.includes('browser') || primaryCapability.includes('form')) {
    return await generateBrowserPreview(step, goal, context)
  }

  if (primaryCapability.includes('messaging') || primaryCapability.includes('dm')) {
    return await generateDMPreview(step, goal, context)
  }

  // Generic preview
  return {
    type: 'other',
    title: step.description,
    description: `This step will execute: ${step.description}`,
    details: {
      capabilities: step.requiredCapabilities,
      executionMode: step.executionMode,
    },
    riskLevel: step.riskLevel || 'medium',
    canEdit: false,
  }
}

/**
 * Generate email action preview
 */
async function generateEmailPreview(
  step: PlanStep,
  goal: any,
  context: any
): Promise<ActionPreview> {
  // Try to get email draft from step metadata or generate preview
  const emailPreview = {
    to: 'recipient@example.com',
    subject: 'Email Subject',
    body: 'Email body content...',
  }

  // If this is GET_CLIENTS, try to get actual lead info
  if (goal?.type === 'GET_CLIENTS') {
    const { createServiceClient } = await import('@/lib/supabase/service')
    const supabase = createServiceClient()

    // Get next lead to contact
    const { data: nextLead } = await supabase
      .from('leads')
      .select('email, name, company')
      .eq('goal_id', context.goalId)
      .eq('status', 'new')
      .limit(1)
      .single()

    if (nextLead) {
      emailPreview.to = nextLead.email
      emailPreview.subject = `Quick question, ${nextLead.name || 'there'}`
      emailPreview.body = `Hi ${nextLead.name || 'there'},

I hope this email finds you well.

[Email content based on goal input]`
    }
  }

  return {
    type: 'email',
    title: 'Send Email',
    description: `This email will be sent to ${emailPreview.to}`,
    details: {
      to: emailPreview.to,
      subject: emailPreview.subject,
      body: emailPreview.body,
      preview: emailPreview.body.substring(0, 200) + '...',
    },
    riskLevel: 'medium',
    canEdit: true, // Allow editing email before sending
  }
}

/**
 * Generate browser action preview
 */
async function generateBrowserPreview(
  step: PlanStep,
  goal: any,
  context: any
): Promise<ActionPreview> {
  const url = step.metadata?.url || 'https://example.com'
  const fields = step.metadata?.fields || {}
  const hasFields = Object.keys(fields).length > 0

  const actionType = step.metadata?.actionType || 'fill'
  
  return {
    type: 'browser',
    title: step.description,
    description: `This will ${actionType === 'submit' ? 'submit' : 'fill'} a form on ${url}`,
    details: {
      url,
      ...(hasFields ? { fields } : {}),
      action: actionType,
    },
    riskLevel: step.riskLevel || 'high',
    canEdit: false, // Browser actions are harder to edit
  }
}

/**
 * Generate DM action preview
 */
async function generateDMPreview(
  step: PlanStep,
  goal: any,
  context: any
): Promise<ActionPreview> {
  const message = step.metadata?.message || 'DM message content...'
  const recipient = step.metadata?.recipient || '@username'

  return {
    type: 'dm',
    title: 'Send Instagram DM',
    description: `This DM will be sent to ${recipient}`,
    details: {
      recipient,
      message,
      platform: 'instagram',
    },
    riskLevel: 'medium',
    canEdit: true, // Allow editing DM before sending
  }
}

/**
 * Get preview for multiple steps (for bulk approve)
 */
export async function generateBulkPreview(
  stepIds: string[],
  goalId: string,
  runId: string,
  userId: string
): Promise<{
  previews: ActionPreview[]
  totalRisk: 'low' | 'medium' | 'high'
  canBulkApprove: boolean
  reason?: string
}> {
  const { createServiceClient } = await import('@/lib/supabase/service')
  const supabase = createServiceClient()

  // Get execution plan
  const { data: run } = await supabase
    .from('execution_runs')
    .select('execution_plan')
    .eq('id', runId)
    .single()

  const plan = run?.execution_plan || []
  const steps = plan.filter((s: PlanStep) => stepIds.includes(s.id))

  const previews: ActionPreview[] = []
  let hasHighRisk = false

  for (const step of steps) {
    const preview = await generateActionPreview(step, {
      goalId,
      runId,
      userId,
    })
    previews.push(preview)
    if (preview.riskLevel === 'high') {
      hasHighRisk = true
    }
  }

  // Check if bulk approve is safe
  const canBulkApprove = !hasHighRisk && previews.length <= 10 // Max 10 at once

  return {
    previews,
    totalRisk: hasHighRisk ? 'high' : previews.length > 5 ? 'medium' : 'low',
    canBulkApprove,
    reason: hasHighRisk
      ? 'Cannot bulk approve high-risk actions'
      : previews.length > 10
      ? 'Cannot approve more than 10 actions at once'
      : undefined,
  }
}
