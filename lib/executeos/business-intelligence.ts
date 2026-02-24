/**
 * Business Intelligence Layer
 * Phase 1: Understand the user's business and define ICP
 * 
 * This module infers or asks minimal questions to create:
 * - BusinessProfile: What is being sold, price, capacity, conversion action
 * - ICPProfile: Ideal client characteristics
 */

import { createClient } from '@/lib/supabase/server'

export interface BusinessProfile {
  id?: string
  userId: string
  goalId: string
  serviceProduct: string
  priceRange?: string
  dealSizeMin?: number
  dealSizeMax?: number
  conversionAction: 'call' | 'checkout' | 'dm' | 'form' | 'manual'
  capacity?: number
}

export interface ICPProfile {
  id?: string
  userId: string
  goalId: string
  businessProfileId: string
  industry?: string[]
  companySize?: 'startup' | 'small' | 'medium' | 'large' | 'enterprise'
  roles?: string[]
  geography?: string[]
  painPoints?: string[]
  budgetRange?: string
  decisionMakerRole?: string
}

export interface BusinessIntelligenceResult {
  businessProfile: BusinessProfile
  icpProfile: ICPProfile
  questionsNeeded: string[] // Empty if all inferred
}

/**
 * Infer business profile from goal input
 * Asks minimal questions only when critical info is missing
 */
export async function inferBusinessProfile(
  userId: string,
  goalId: string,
  input: any
): Promise<BusinessIntelligenceResult> {
  const supabase = await createClient()

  // Extract from input (GET_CLIENTS form typically has: offer, idealCustomer, calendlyLink, leads)
  const offer = input.offer || input.service || input.product || ''
  const idealCustomer = input.idealCustomer || input.targetCustomer || ''
  const calendlyLink = input.calendlyLink || input.bookingLink || ''
  
  // Infer service/product
  const serviceProduct = offer || 'Service' // Default if missing

  // Infer conversion action
  let conversionAction: BusinessProfile['conversionAction'] = 'call'
  if (calendlyLink) {
    conversionAction = 'call'
  } else if (input.checkoutLink) {
    conversionAction = 'checkout'
  } else if (input.formLink) {
    conversionAction = 'form'
  } else if (input.dmChannel) {
    conversionAction = 'dm'
  } else {
    conversionAction = 'manual'
  }

  // Infer price range from offer text or use defaults
  let priceRange: string | undefined
  let dealSizeMin: number | undefined
  let dealSizeMax: number | undefined

  // Try to extract price from offer text
  const priceMatch = offer.match(/\$?(\d+[kK]?)\s*-?\s*\$?(\d+[kK]?)?/i)
  if (priceMatch) {
    const min = parsePrice(priceMatch[1])
    const max = priceMatch[2] ? parsePrice(priceMatch[2]) : min * 2
    dealSizeMin = min
    dealSizeMax = max
    priceRange = `$${min.toLocaleString()}-$${max.toLocaleString()}`
  } else {
    // Default based on service type
    priceRange = 'Custom'
  }

  // Infer capacity (default: 10 new clients)
  const capacity = input.capacity || 10

  // Create business profile
  const { data: businessProfile, error: bpError } = await supabase
    .from('business_profiles')
    .insert({
      user_id: userId,
      goal_id: goalId,
      service_product: serviceProduct,
      price_range: priceRange,
      deal_size_min: dealSizeMin,
      deal_size_max: dealSizeMax,
      conversion_action: conversionAction,
      capacity: capacity,
    })
    .select()
    .single()

  if (bpError) {
    throw new Error(`Failed to create business profile: ${bpError.message}`)
  }

  // Infer ICP from idealCustomer text
  const icpProfile = await inferICPProfile(
    userId,
    goalId,
    businessProfile.id,
    idealCustomer,
    input
  )

  // Determine if questions are needed
  const questionsNeeded: string[] = []
  
  if (!offer || offer.length < 10) {
    questionsNeeded.push('What service or product are you offering?')
  }
  
  if (!idealCustomer || idealCustomer.length < 10) {
    questionsNeeded.push('Who is your ideal client? (industry, role, company size)')
  }

  return {
    businessProfile: {
      id: businessProfile.id,
      userId,
      goalId,
      serviceProduct: businessProfile.service_product,
      priceRange: businessProfile.price_range || undefined,
      dealSizeMin: businessProfile.deal_size_min ? Number(businessProfile.deal_size_min) : undefined,
      dealSizeMax: businessProfile.deal_size_max ? Number(businessProfile.deal_size_max) : undefined,
      conversionAction: businessProfile.conversion_action as BusinessProfile['conversionAction'],
      capacity: businessProfile.capacity || undefined,
    },
    icpProfile,
    questionsNeeded,
  }
}

/**
 * Infer ICP profile from idealCustomer text and input
 */
async function inferICPProfile(
  userId: string,
  goalId: string,
  businessProfileId: string,
  idealCustomerText: string,
  input: any
): Promise<ICPProfile> {
  const supabase = await createClient()

  // Parse idealCustomer text for industry, role, size, geography
  const industries: string[] = []
  const roles: string[] = []
  const geography: string[] = []
  let companySize: ICPProfile['companySize']

  // Simple keyword matching (can be enhanced with LLM)
  const industryKeywords: Record<string, string[]> = {
    'tech': ['tech', 'saas', 'software', 'startup'],
    'finance': ['finance', 'fintech', 'banking', 'investment'],
    'healthcare': ['health', 'medical', 'healthcare', 'clinic'],
    'ecommerce': ['ecommerce', 'retail', 'shop', 'store'],
    'agency': ['agency', 'marketing', 'advertising', 'creative'],
  }

  const roleKeywords: Record<string, string[]> = {
    'CEO': ['ceo', 'founder', 'owner'],
    'CMO': ['cmo', 'marketing', 'marketer'],
    'CTO': ['cto', 'technical', 'engineer'],
    'CFO': ['cfo', 'finance', 'financial'],
  }

  const sizeKeywords: Record<string, string[]> = {
    'startup': ['startup', 'early stage'],
    'small': ['small', 'solo', 'freelancer'],
    'medium': ['medium', 'mid-size'],
    'large': ['large', 'enterprise', 'corporate'],
  }

  const text = idealCustomerText.toLowerCase()

  // Extract industries
  for (const [industry, keywords] of Object.entries(industryKeywords)) {
    if (keywords.some(kw => text.includes(kw))) {
      industries.push(industry)
    }
  }

  // Extract roles
  for (const [role, keywords] of Object.entries(roleKeywords)) {
    if (keywords.some(kw => text.includes(kw))) {
      roles.push(role)
    }
  }

  // Extract company size
  for (const [size, keywords] of Object.entries(sizeKeywords)) {
    if (keywords.some(kw => text.includes(kw))) {
      companySize = size as ICPProfile['companySize']
      break
    }
  }

  // Extract geography from input or text
  if (input.location || input.geography) {
    const loc = (input.location || input.geography).toString()
    if (loc.includes('london') || loc.includes('uk')) geography.push('London, UK')
    if (loc.includes('nyc') || loc.includes('new york')) geography.push('New York, US')
    if (loc.includes('sf') || loc.includes('san francisco')) geography.push('San Francisco, US')
    // Add more as needed
  }

  // Create ICP profile
  const { data: icpProfile, error: icpError } = await supabase
    .from('icp_profiles')
    .insert({
      user_id: userId,
      goal_id: goalId,
      business_profile_id: businessProfileId,
      industry: industries.length > 0 ? industries : undefined,
      company_size: companySize,
      roles: roles.length > 0 ? roles : undefined,
      geography: geography.length > 0 ? geography : undefined,
    })
    .select()
    .single()

  if (icpError) {
    throw new Error(`Failed to create ICP profile: ${icpError.message}`)
  }

  return {
    id: icpProfile.id,
    userId,
    goalId,
    businessProfileId,
    industry: icpProfile.industry || undefined,
    companySize: icpProfile.company_size as ICPProfile['companySize'] || undefined,
    roles: icpProfile.roles || undefined,
    geography: icpProfile.geography || undefined,
  }
}

/**
 * Parse price string (e.g., "10k" -> 10000, "50" -> 50)
 */
function parsePrice(priceStr: string): number {
  const num = parseFloat(priceStr.replace(/[^0-9.]/g, ''))
  if (priceStr.toLowerCase().includes('k')) {
    return num * 1000
  }
  return num
}
