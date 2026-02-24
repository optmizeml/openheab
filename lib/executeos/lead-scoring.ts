/**
 * Lead Scoring & Filtering
 * Phase 3: Quality over quantity - only high-fit leads
 * 
 * Scores leads based on ICP match and intent signals
 * Filters out low-quality leads before outreach
 */

import { createClient } from '@/lib/supabase/server'
import { ICPProfile } from './business-intelligence'

export interface LeadScore {
  icpScore: number // 0-100: Match to ICP
  intentScore: number // 0-100: Intent signals
  qualityScore: number // 0-100: Combined score
  qualifiedForOutreach: boolean
  rejectionReason?: string
}

/**
 * Score a lead against ICP profile
 */
export async function scoreLead(
  goalId: string,
  leadId: string,
  lead: { email: string; name?: string; company?: string; role?: string; website?: string },
  icpProfile: ICPProfile
): Promise<LeadScore> {
  const supabase = await createClient()

  let icpScore = 0
  let intentScore = 0
  const rejectionReasons: string[] = []

  // ICP Matching (0-70 points)
  // Industry match (0-20 points)
  if (icpProfile.industry && icpProfile.industry.length > 0) {
    const leadText = `${lead.company || ''} ${lead.website || ''}`.toLowerCase()
    const industryMatch = icpProfile.industry.some(industry => 
      leadText.includes(industry.toLowerCase())
    )
    if (industryMatch) {
      icpScore += 20
    } else {
      rejectionReasons.push('Industry mismatch')
    }
  } else {
    // If no industry specified, give neutral score
    icpScore += 10
  }

  // Company size match (0-15 points)
  if (icpProfile.companySize) {
    // Simple heuristic: check company name/website for size indicators
    const companyText = `${lead.company || ''} ${lead.website || ''}`.toLowerCase()
    const sizeKeywords: Record<string, string[]> = {
      'startup': ['startup', 'early', 'seed'],
      'small': ['small', 'solo', 'freelance'],
      'medium': ['medium', 'mid'],
      'large': ['large', 'enterprise', 'corp', 'inc'],
    }
    
    const keywords = sizeKeywords[icpProfile.companySize] || []
    const sizeMatch = keywords.some(kw => companyText.includes(kw))
    if (sizeMatch) {
      icpScore += 15
    } else {
      icpScore += 5 // Partial match
    }
  } else {
    icpScore += 7 // Neutral
  }

  // Role match (0-20 points)
  if (icpProfile.roles && icpProfile.roles.length > 0 && lead.role) {
    const roleMatch = icpProfile.roles.some(role => 
      lead.role!.toLowerCase().includes(role.toLowerCase()) ||
      role.toLowerCase().includes(lead.role!.toLowerCase())
    )
    if (roleMatch) {
      icpScore += 20
    } else {
      rejectionReasons.push('Role mismatch')
    }
  } else {
    icpScore += 10 // Neutral if no role specified
  }

  // Geography match (0-15 points)
  if (icpProfile.geography && icpProfile.geography.length > 0) {
    // Simple check: if website domain matches geography
    // (Can be enhanced with actual location data)
    icpScore += 7 // Neutral for now (would need location API)
  } else {
    icpScore += 7 // Neutral
  }

  // Intent Signals (0-30 points)
  // Email domain quality (0-10 points)
  const emailDomain = lead.email.split('@')[1]?.toLowerCase()
  const professionalDomains = ['gmail.com', 'outlook.com', 'yahoo.com'] // Personal emails
  const enterpriseDomains = ['company.com', 'corp.com', 'inc.com'] // Would need actual list
  
  if (emailDomain && !professionalDomains.includes(emailDomain)) {
    intentScore += 10 // Professional/company email
  } else {
    intentScore += 5 // Personal email (still valid)
  }

  // Website presence (0-10 points)
  if (lead.website && lead.website.length > 0) {
    intentScore += 10
  } else {
    intentScore += 3 // No website (less credible)
  }

  // Company name presence (0-10 points)
  if (lead.company && lead.company.length > 0) {
    intentScore += 10
  } else {
    intentScore += 5 // No company name
  }

  // Calculate quality score (weighted: 70% ICP, 30% Intent)
  const qualityScore = Math.round(icpScore * 0.7 + intentScore * 0.3)

  // Qualification threshold: 50+ quality score
  const qualifiedForOutreach = qualityScore >= 50

  // Update lead with scores
  await supabase
    .from('leads')
    .update({
      icp_score: icpScore,
      intent_score: intentScore,
      quality_score: qualityScore,
      qualified_for_outreach: qualifiedForOutreach,
    })
    .eq('id', leadId)

  return {
    icpScore,
    intentScore,
    qualityScore,
    qualifiedForOutreach,
    rejectionReason: rejectionReasons.length > 0 ? rejectionReasons.join(', ') : undefined,
  }
}

/**
 * Filter leads: Only return qualified leads for outreach
 */
export async function filterQualifiedLeads(
  goalId: string,
  icpProfile: ICPProfile
): Promise<{ qualified: any[]; rejected: any[] }> {
  const supabase = await createClient()

  // Get all leads for this goal
  const { data: allLeads } = await supabase
    .from('leads')
    .select('*')
    .eq('goal_id', goalId)
    .eq('status', 'new')

  if (!allLeads || allLeads.length === 0) {
    return { qualified: [], rejected: [] }
  }

  // Score all leads
  const scoredLeads = []
  for (const lead of allLeads) {
    const score = await scoreLead(
      goalId,
      lead.id,
      {
        email: lead.email,
        name: lead.name,
        company: lead.company,
        role: lead.role,
        website: lead.website,
      },
      icpProfile
    )
    scoredLeads.push({ lead, score })
  }

  // Separate qualified and rejected
  const qualified = scoredLeads
    .filter(item => item.score.qualifiedForOutreach)
    .map(item => item.lead)

  const rejected = scoredLeads
    .filter(item => !item.score.qualifiedForOutreach)
    .map(item => ({
      lead: item.lead,
      reason: item.score.rejectionReason || 'Low quality score',
      score: item.score.qualityScore,
    }))

  // Update rejected leads status
  if (rejected.length > 0) {
    const rejectedIds = rejected.map(r => r.lead.id)
    await supabase
      .from('leads')
      .update({ status: 'ignored' })
      .in('id', rejectedIds)
  }

  return { qualified, rejected }
}
