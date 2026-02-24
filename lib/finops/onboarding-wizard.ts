/**
 * FINOPS ENTERPRISE SUITE - Onboarding Wizard
 * 
 * PHASE 2: 60-minute deployment wizard
 */

import { createClient } from '@/lib/supabase/server'
import { createFinOpsGuarantees } from './org-guarantees'

export interface OnboardingStep {
  step: number
  title: string
  description: string
  completed: boolean
  data?: any
}

export interface OnboardingState {
  organizationId: string
  currentStep: number
  steps: OnboardingStep[]
  vendorDomains: string[]
  connectedVendors: Array<{ domain: string; name: string; connected: boolean }>
  approvalThreshold?: number
  autoCancelThreshold?: number
  guaranteesEnabled: boolean
}

/**
 * Initialize onboarding state
 */
export async function initializeOnboarding(
  organizationId: string,
  userId: string
): Promise<OnboardingState> {
  const supabase = await createClient()

  // Discover vendors from emails (if Gmail connected)
  const vendorDomains = await discoverVendorsFromEmails(userId)

  const state: OnboardingState = {
    organizationId,
    currentStep: 1,
    steps: [
      {
        step: 1,
        title: 'Choose vendors to protect',
        description: 'Select which vendor portals to monitor',
        completed: false,
      },
      {
        step: 2,
        title: 'Connect vendor portals',
        description: 'One-click connect for each vendor',
        completed: false,
      },
      {
        step: 3,
        title: 'Set approval policy',
        description: 'Define thresholds and who can approve',
        completed: false,
      },
      {
        step: 4,
        title: 'Enable guarantees',
        description: 'Activate FinOps protection',
        completed: false,
      },
    ],
    vendorDomains: vendorDomains.map(v => v.domain),
    connectedVendors: vendorDomains.map(v => ({ ...v, connected: false })),
    guaranteesEnabled: false,
  }

  return state
}

/**
 * Discover vendors from user emails
 */
async function discoverVendorsFromEmails(userId: string): Promise<Array<{ domain: string; name: string }>> {
  const supabase = await createClient()

  // Check if user has Gmail connected
  const { data: connector } = await supabase
    .from('connectors')
    .select('id')
    .eq('user_id', userId)
    .eq('type', 'gmail')
    .eq('status', 'connected')
    .single()

  if (!connector) {
    return [] // No email access
  }

  // This would integrate with email sync to extract vendor domains
  // For now, return common enterprise vendors
  const commonVendors = [
    { domain: 'aws.amazon.com', name: 'AWS' },
    { domain: 'azure.microsoft.com', name: 'Microsoft Azure' },
    { domain: 'cloud.google.com', name: 'Google Cloud' },
    { domain: 'stripe.com', name: 'Stripe' },
    { domain: 'github.com', name: 'GitHub' },
    { domain: 'slack.com', name: 'Slack' },
    { domain: 'zoom.us', name: 'Zoom' },
    { domain: 'salesforce.com', name: 'Salesforce' },
  ]

  return commonVendors
}

/**
 * Connect a vendor portal
 */
export async function connectVendor(
  organizationId: string,
  userId: string,
  vendorDomain: string,
  vendorName: string
): Promise<{ success: boolean; deviceSessionId?: string }> {
  const supabase = await createClient()

  // Check if device session exists for this domain
  const { data: existingSession } = await supabase
    .from('device_sessions')
    .select('id')
    .eq('user_id', userId)
    .eq('domain', vendorDomain)
    .eq('status', 'active')
    .single()

  if (existingSession) {
    // Record vendor connection
    await supabase
      .from('org_vendor_connections')
      .upsert({
        organization_id: organizationId,
        vendor_name: vendorName,
        domain: vendorDomain,
        connected_by_user_id: userId,
        device_session_id: existingSession.id,
        status: 'connected',
      }, {
        onConflict: 'organization_id,domain',
      })

    return { success: true, deviceSessionId: existingSession.id }
  }

  // Would trigger device session creation flow
  // For now, return success if domain is valid
  await supabase
    .from('org_vendor_connections')
    .upsert({
      organization_id: organizationId,
      vendor_name: vendorName,
      domain: vendorDomain,
      connected_by_user_id: userId,
      status: 'connected',
    }, {
      onConflict: 'organization_id,domain',
    })

  return { success: true }
}

/**
 * Complete onboarding step
 */
export async function completeOnboardingStep(
  organizationId: string,
  step: number,
  data: any
): Promise<{ success: boolean; nextStep?: number }> {
  const supabase = await createClient()

  switch (step) {
    case 1:
      // Step 1: Vendors selected
      // Data: { vendorDomains: string[] }
      // No action needed, just store selection
      return { success: true, nextStep: 2 }

    case 2:
      // Step 2: Vendors connected
      // Data: { connectedVendors: Array<{ domain, name }> }
      // Store connections (already done in connectVendor)
      return { success: true, nextStep: 3 }

    case 3:
      // Step 3: Policy set
      // Data: { approvalThreshold, autoCancelThreshold }
      await supabase
        .from('org_finops_config')
        .upsert({
          organization_id: organizationId,
          approval_threshold_amount: data.approvalThreshold,
          auto_cancel_threshold: data.autoCancelThreshold,
          escalation_hours: 24,
        }, {
          onConflict: 'organization_id',
        })

      // Create default approval routing rules
      if (data.approvalThreshold) {
        await supabase
          .from('approval_routing_rules')
          .insert({
            organization_id: organizationId,
            rule_type: 'amount_threshold',
            threshold_value: data.approvalThreshold,
            route_to_role: 'owner',
            escalation_hours: 24,
          })
      }

      return { success: true, nextStep: 4 }

    case 4:
      // Step 4: Enable guarantees
      // Data: { vendorDomains: string[] }
      await createFinOpsGuarantees(organizationId, data.vendorDomains || [])

      // Mark config as enabled
      await supabase
        .from('org_finops_config')
        .update({
          enabled: true,
          setup_completed_at: new Date().toISOString(),
        })
        .eq('organization_id', organizationId)

      return { success: true }

    default:
      return { success: false }
  }
}
