/**
 * Strategy Selection Layer
 * Phase 2: Operator-level decision making for client acquisition
 * 
 * Decides HOW to acquire clients like a senior growth operator:
 * - Primary acquisition strategy
 * - Channel order
 * - Messaging angle
 * - Cadence and caps
 */

import { createClient } from '@/lib/supabase/server'
import { BusinessProfile, ICPProfile } from './business-intelligence'

export interface AcquisitionStrategy {
  id?: string
  goalId: string
  businessProfileId: string
  strategyType: 'outbound_heavy' | 'social_dm' | 'inbound_assist' | 'mixed'
  primaryChannel: 'email' | 'linkedin' | 'instagram' | 'browser'
  channelOrder: string[]
  messagingAngle: 'direct_pitch' | 'audit_value_first' | 'case_study'
  cadence: {
    email?: { daily: number; delayMinutes: number }
    linkedin?: { daily: number; delayMinutes: number }
    instagram?: { daily: number; delayMinutes: number }
  }
  caps: {
    email?: { daily: number; weekly: number }
    linkedin?: { daily: number; weekly: number }
    instagram?: { daily: number; weekly: number }
  }
}

/**
 * Select acquisition strategy based on business profile and ICP
 * This is operator-level logic that decides the best approach
 */
export async function selectAcquisitionStrategy(
  goalId: string,
  businessProfile: BusinessProfile,
  icpProfile: ICPProfile
): Promise<AcquisitionStrategy> {
  const supabase = await createClient()

  // Operator logic: Determine strategy type
  let strategyType: AcquisitionStrategy['strategyType'] = 'outbound_heavy'
  
  // If service is B2C or social-media friendly, prefer social_dm
  if (businessProfile.serviceProduct.toLowerCase().includes('social') ||
      businessProfile.serviceProduct.toLowerCase().includes('instagram') ||
      businessProfile.serviceProduct.toLowerCase().includes('tiktok')) {
    strategyType = 'social_dm'
  }
  // If high-ticket or enterprise, prefer outbound_heavy
  else if (businessProfile.dealSizeMin && businessProfile.dealSizeMin >= 10000) {
    strategyType = 'outbound_heavy'
  }
  // If low-ticket or self-serve, prefer inbound_assist
  else if (businessProfile.dealSizeMax && businessProfile.dealSizeMax < 1000) {
    strategyType = 'inbound_assist'
  }
  // Default: mixed approach
  else {
    strategyType = 'mixed'
  }

  // Determine channel order based on ICP and strategy
  let channelOrder: string[] = ['email']
  let primaryChannel: AcquisitionStrategy['primaryChannel'] = 'email'

  if (strategyType === 'social_dm') {
    channelOrder = ['instagram', 'linkedin', 'email']
    primaryChannel = 'instagram'
  } else if (strategyType === 'inbound_assist') {
    channelOrder = ['browser', 'email', 'linkedin']
    primaryChannel = 'browser'
  } else {
    // outbound_heavy or mixed: email first
    channelOrder = ['email', 'linkedin', 'instagram', 'browser']
    primaryChannel = 'email'
  }

  // Determine messaging angle
  let messagingAngle: AcquisitionStrategy['messagingAngle'] = 'direct_pitch'
  
  // If high-ticket, use audit/value first
  if (businessProfile.dealSizeMin && businessProfile.dealSizeMin >= 5000) {
    messagingAngle = 'audit_value_first'
  }
  // If have case studies or social proof, use case study
  else if (businessProfile.serviceProduct.toLowerCase().includes('case study') ||
           businessProfile.serviceProduct.toLowerCase().includes('results')) {
    messagingAngle = 'case_study'
  }
  // Default: direct pitch
  else {
    messagingAngle = 'direct_pitch'
  }

  // Set cadence based on strategy and deal size
  const cadence: AcquisitionStrategy['cadence'] = {}
  const caps: AcquisitionStrategy['caps'] = {}

  if (channelOrder.includes('email')) {
    // Email cadence: more aggressive for outbound, conservative for inbound
    const dailyEmails = strategyType === 'outbound_heavy' ? 50 : strategyType === 'mixed' ? 30 : 20
    cadence.email = {
      daily: dailyEmails,
      delayMinutes: strategyType === 'outbound_heavy' ? 2 : 5, // 2-5 min between emails
    }
    caps.email = {
      daily: dailyEmails,
      weekly: dailyEmails * 5, // 5 days/week
    }
  }

  if (channelOrder.includes('linkedin')) {
    cadence.linkedin = {
      daily: 20,
      delayMinutes: 10, // 10 min between LinkedIn DMs
    }
    caps.linkedin = {
      daily: 20,
      weekly: 100,
    }
  }

  if (channelOrder.includes('instagram')) {
    cadence.instagram = {
      daily: 30,
      delayMinutes: 5, // 5 min between Instagram DMs
    }
    caps.instagram = {
      daily: 30,
      weekly: 150,
    }
  }

  // Create strategy record
  const { data: strategy, error } = await supabase
    .from('acquisition_strategies')
    .insert({
      goal_id: goalId,
      business_profile_id: businessProfile.id!,
      strategy_type: strategyType,
      primary_channel: primaryChannel,
      channel_order: channelOrder,
      messaging_angle: messagingAngle,
      cadence: cadence,
      caps: caps,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create acquisition strategy: ${error.message}`)
  }

  return {
    id: strategy.id,
    goalId,
    businessProfileId: businessProfile.id!,
    strategyType: strategy.strategy_type as AcquisitionStrategy['strategyType'],
    primaryChannel: strategy.primary_channel as AcquisitionStrategy['primaryChannel'],
    channelOrder: strategy.channel_order as string[],
    messagingAngle: strategy.messaging_angle as AcquisitionStrategy['messagingAngle'],
    cadence: strategy.cadence as AcquisitionStrategy['cadence'],
    caps: strategy.caps as AcquisitionStrategy['caps'],
  }
}
