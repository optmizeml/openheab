/**
 * TRUST INFRASTRUCTURE LAYER - Risk Preview
 * 
 * PHASE 4: Pre-action risk assessment and preview
 */

import { createClient } from '@/lib/supabase/server'

export interface RiskPreview {
  id: string
  runId: string
  userId: string
  actionType: string
  whatCouldGoWrong: string
  mitigation: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  shownAt?: Date
  approvedAt?: Date
  rejectedAt?: Date
}

/**
 * Generate risk preview for an action
 */
export function generateRiskPreview(
  actionType: string,
  domain: string,
  context?: Record<string, unknown>
): Omit<RiskPreview, 'id' | 'runId' | 'userId' | 'shownAt' | 'approvedAt' | 'rejectedAt'> {
  const actionLower = actionType.toLowerCase()

  // Subscription cancellation
  if (actionLower.includes('cancel') && actionLower.includes('subscription')) {
    return {
      actionType,
      whatCouldGoWrong: `Cancelling removes access after the current billing period ends. You won't be able to use the service after that.`,
      mitigation: `We'll confirm before the next renewal date. You can reactivate anytime before the period ends.`,
      riskLevel: 'medium',
    }
  }

  // Refund request
  if (actionLower.includes('refund')) {
    return {
      actionType,
      whatCouldGoWrong: `The refund might take 5-10 business days to process. Some services don't offer refunds.`,
      mitigation: `We'll track the refund status and notify you when it's processed. If denied, we'll suggest next steps.`,
      riskLevel: 'low',
    }
  }

  // Payment/charge
  if (actionLower.includes('charge') || actionLower.includes('payment')) {
    return {
      actionType,
      whatCouldGoWrong: `This will charge your payment method immediately.`,
      mitigation: `We'll show you the exact amount before charging and require confirmation for amounts over $50.`,
      riskLevel: 'high',
    }
  }

  // Account deletion
  if (actionLower.includes('delete') && actionLower.includes('account')) {
    return {
      actionType,
      whatCouldGoWrong: `This permanently deletes your account and all data. This cannot be undone.`,
      mitigation: `We'll require explicit confirmation and show you what will be deleted. We'll wait 7 days before final deletion.`,
      riskLevel: 'critical',
    }
  }

  // Email send
  if (actionLower.includes('send') && actionLower.includes('email')) {
    return {
      actionType,
      whatCouldGoWrong: `Once sent, the email cannot be recalled. The recipient will see it immediately.`,
      mitigation: `We'll show you a preview before sending. For important emails, we'll wait for your approval.`,
      riskLevel: 'medium',
    }
  }

  // Default: low risk
  return {
    actionType,
    whatCouldGoWrong: `The action might not complete as expected.`,
    mitigation: `We'll verify the result and notify you if anything unexpected happens.`,
    riskLevel: 'low',
  }
}

/**
 * Show risk preview to user and wait for approval
 */
export async function showRiskPreview(
  runId: string,
  userId: string,
  actionType: string,
  domain: string,
  context?: Record<string, unknown>
): Promise<{ previewId: string; approved: boolean }> {
  const supabase = await createClient()

  const preview = generateRiskPreview(actionType, domain, context)

  const { data, error } = await supabase
    .from('risk_previews')
    .insert({
      run_id: runId,
      user_id: userId,
      action_type: actionType,
      what_could_go_wrong: preview.whatCouldGoWrong,
      mitigation: preview.mitigation,
      risk_level: preview.riskLevel,
      shown_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to create risk preview: ${error?.message}`)
  }

  // For high/critical risk, require approval
  // For low/medium, auto-approve but show preview
  if (preview.riskLevel === 'high' || preview.riskLevel === 'critical') {
    return {
      previewId: data.id,
      approved: false, // Requires user approval
    }
  }

  // Auto-approve low/medium risk but still show preview
  await supabase
    .from('risk_previews')
    .update({
      approved_at: new Date().toISOString(),
    })
    .eq('id', data.id)

  return {
    previewId: data.id,
    approved: true,
  }
}

/**
 * Approve or reject a risk preview
 */
export async function respondToRiskPreview(
  previewId: string,
  userId: string,
  approved: boolean
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('risk_previews')
    .update({
      [approved ? 'approved_at' : 'rejected_at']: new Date().toISOString(),
    })
    .eq('id', previewId)
    .eq('user_id', userId)
}
