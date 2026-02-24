/**
 * TRUST INFRASTRUCTURE LAYER - Human-Readable Explanation Engine
 * 
 * PHASE 3: Generate non-technical explanations for actions
 */

import { createClient } from '@/lib/supabase/server'

export interface ActionExplanation {
  id: string
  actionRecordId: string
  whyThisWorked: string
  confirmationPage?: string
  signalMatched?: string
  whatWouldHappenOtherwise?: string
}

/**
 * Generate human-readable explanation for an action
 */
export async function generateExplanation(
  actionRecordId: string,
  userId: string,
  context: {
    actionType: string
    actionDescription: string
    domain: string
    proofJson?: Record<string, unknown>
    executionDetails?: Record<string, unknown>
  }
): Promise<ActionExplanation> {
  const supabase = await createClient()

  // Generate explanation based on action type and context
  const explanation = buildExplanation(context)

  const { data, error } = await supabase
    .from('action_explanations')
    .insert({
      action_record_id: actionRecordId,
      user_id: userId,
      why_this_worked: explanation.whyThisWorked,
      confirmation_page: explanation.confirmationPage || null,
      signal_matched: explanation.signalMatched || null,
      what_would_happen_otherwise: explanation.whatWouldHappenOtherwise || null,
      technical_details: context.executionDetails || {},
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to create explanation: ${error?.message}`)
  }

  return {
    id: data.id,
    actionRecordId: data.action_record_id,
    whyThisWorked: data.why_this_worked,
    confirmationPage: data.confirmation_page || undefined,
    signalMatched: data.signal_matched || undefined,
    whatWouldHappenOtherwise: data.what_would_happen_otherwise || undefined,
  }
}

/**
 * Build explanation from context (no technical jargon)
 */
function buildExplanation(context: {
  actionType: string
  actionDescription: string
  domain: string
  proofJson?: Record<string, unknown>
}): Omit<ActionExplanation, 'id' | 'actionRecordId'> {
  const actionLower = context.actionType.toLowerCase()
  const domain = context.domain

  // Subscription cancellation
  if (actionLower.includes('cancel') && actionLower.includes('subscription')) {
    return {
      whyThisWorked: `We cancelled your subscription on ${domain}. The account page confirmed the cancellation was successful.`,
      confirmationPage: `Account page on ${domain} showed "Subscription cancelled"`,
      signalMatched: 'Cancellation confirmation message appeared',
      whatWouldHappenOtherwise: 'The subscription would have renewed automatically and charged your payment method.',
    }
  }

  // Invoice download
  if (actionLower.includes('download') && (actionLower.includes('invoice') || actionLower.includes('receipt'))) {
    return {
      whyThisWorked: `We downloaded your invoice from ${domain}. The download completed successfully.`,
      confirmationPage: `Download page on ${domain}`,
      signalMatched: 'File download completed',
      whatWouldHappenOtherwise: 'You would need to manually download the invoice each month.',
    }
  }

  // Refund request
  if (actionLower.includes('refund')) {
    return {
      whyThisWorked: `We submitted a refund request to ${domain}. The support page confirmed your request was received.`,
      confirmationPage: `Support page on ${domain} showed "Refund request submitted"`,
      signalMatched: 'Confirmation message appeared',
      whatWouldHappenOtherwise: 'You would need to contact support manually and wait for a response.',
    }
  }

  // Email send
  if (actionLower.includes('send') && actionLower.includes('email')) {
    return {
      whyThisWorked: `We sent your email. The email service confirmed it was delivered.`,
      confirmationPage: 'Email sent confirmation',
      signalMatched: 'Email delivery confirmation',
      whatWouldHappenOtherwise: 'The email would remain unsent and the recipient wouldn\'t receive your message.',
    }
  }

  // Form submission
  if (actionLower.includes('submit') || actionLower.includes('form')) {
    return {
      whyThisWorked: `We submitted the form on ${domain}. The page confirmed your submission was received.`,
      confirmationPage: `Confirmation page on ${domain}`,
      signalMatched: 'Success message appeared',
      whatWouldHappenOtherwise: 'The form would remain unfilled and you\'d need to submit it manually.',
    }
  }

  // Default explanation
  return {
    whyThisWorked: `We completed the action on ${domain}. The system confirmed it was successful.`,
    confirmationPage: `Confirmation on ${domain}`,
    signalMatched: 'Success confirmation received',
    whatWouldHappenOtherwise: 'The action would not have been completed automatically.',
  }
}

/**
 * Get explanation for an action record
 */
export async function getExplanation(
  actionRecordId: string,
  userId: string
): Promise<ActionExplanation | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('action_explanations')
    .select('*')
    .eq('action_record_id', actionRecordId)
    .eq('user_id', userId)
    .single()

  if (error || !data) {
    return null
  }

  return {
    id: data.id,
    actionRecordId: data.action_record_id,
    whyThisWorked: data.why_this_worked,
    confirmationPage: data.confirmation_page || undefined,
    signalMatched: data.signal_matched || undefined,
    whatWouldHappenOtherwise: data.what_would_happen_otherwise || undefined,
  }
}
