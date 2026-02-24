/**
 * Lead Sourcing and Management
 * First-class execution capability for lead discovery and ingestion
 */

import { createClient } from '@/lib/supabase/server'

export type LeadSource = 'csv' | 'paste' | 'auto' | 'api'
export type LeadStatus = 'new' | 'contacted' | 'replied' | 'qualified' | 'ignored'

export interface Lead {
  id?: string
  goalId: string
  userId: string
  email: string
  name?: string
  company?: string
  role?: string
  website?: string
  source: LeadSource
  status?: LeadStatus
}

export interface ParsedLead {
  email: string
  name?: string
  company?: string
  role?: string
  website?: string
}

/**
 * Parse leads from CSV text
 */
export function parseLeadsFromCSV(csvText: string): ParsedLead[] {
  const lines = csvText.trim().split('\n')
  if (lines.length === 0) return []

  // Parse header row
  const header = lines[0].split(',').map(h => h.trim().toLowerCase())
  const emailIndex = header.findIndex(h => h.includes('email') || h === 'e-mail')
  const nameIndex = header.findIndex(h => h.includes('name') || h === 'full name' || h === 'first name')
  const companyIndex = header.findIndex(h => h.includes('company') || h.includes('organization'))
  const roleIndex = header.findIndex(h => h.includes('role') || h.includes('title') || h.includes('position'))
  const websiteIndex = header.findIndex(h => h.includes('website') || h.includes('url') || h.includes('site'))

  if (emailIndex === -1) {
    throw new Error('CSV must contain an email column')
  }

  const leads: ParsedLead[] = []

  // Parse data rows
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim())
    const email = values[emailIndex]?.toLowerCase().trim()

    if (!email || !isValidEmail(email)) {
      continue // Skip invalid emails
    }

    leads.push({
      email,
      name: nameIndex >= 0 ? values[nameIndex] : undefined,
      company: companyIndex >= 0 ? values[companyIndex] : undefined,
      role: roleIndex >= 0 ? values[roleIndex] : undefined,
      website: websiteIndex >= 0 ? values[websiteIndex] : undefined,
    })
  }

  return leads
}

/**
 * Parse leads from pasted text (flexible format)
 */
export function parseLeadsFromText(text: string): ParsedLead[] {
  const lines = text.trim().split('\n')
  const leads: ParsedLead[] = []

  for (const line of lines) {
    if (!line.trim()) continue

    // Try to extract email
    const emailMatch = line.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/)
    if (!emailMatch) continue

    const email = emailMatch[0].toLowerCase().trim()
    if (!isValidEmail(email)) continue

    // Try to extract name (before email, common patterns)
    const nameMatch = line.match(/^([^<@]+?)(?:\s*[<@]|\s*$)/)
    const name = nameMatch ? nameMatch[1].trim() : undefined

    // Try to extract company (common patterns)
    const companyMatch = line.match(/@([A-Za-z0-9.-]+)\./)?.[1]
    const company = companyMatch ? companyMatch : undefined

    leads.push({
      email,
      name,
      company,
    })
  }

  return leads
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email) && email.length <= 254
}

/**
 * Import leads to database (with deduplication)
 */
export async function importLeads(
  goalId: string,
  userId: string,
  leads: ParsedLead[],
  source: LeadSource
): Promise<{ imported: number; deduped: number }> {
  const supabase = await createClient()

  let imported = 0
  let deduped = 0

  for (const lead of leads) {
    // Try to insert (will fail if duplicate due to UNIQUE constraint)
    const { error } = await supabase
      .from('leads')
      .insert({
        goal_id: goalId,
        user_id: userId,
        email: lead.email,
        name: lead.name || null,
        company: lead.company || null,
        role: lead.role || null,
        website: lead.website || null,
        source: source,
        status: 'new',
      })

    if (error) {
      // Check if it's a duplicate key error
      if (error.code === '23505') {
        deduped++
      } else {
        console.error('Error importing lead:', error)
      }
    } else {
      imported++
    }
  }

  return { imported, deduped }
}

/**
 * Get leads for a goal
 */
export async function getGoalLeads(goalId: string): Promise<Lead[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .eq('goal_id', goalId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching leads:', error)
    return []
  }

  return (data || []).map((lead: any) => ({
    id: lead.id,
    goalId: lead.goal_id,
    userId: lead.user_id,
    email: lead.email,
    name: lead.name,
    company: lead.company,
    role: lead.role,
    website: lead.website,
    source: lead.source as LeadSource,
    status: lead.status as LeadStatus,
  }))
}

/**
 * Count leads by status for a goal
 */
export async function countLeadsByStatus(goalId: string): Promise<Record<LeadStatus, number>> {
  const supabase = await createClient()

  const { data, error } = await supabase.rpc('count_goal_leads_by_status', {
    p_goal_id: goalId,
  })

  if (error || !data) {
    return {
      new: 0,
      contacted: 0,
      replied: 0,
      qualified: 0,
      ignored: 0,
    }
  }

  const counts: Record<LeadStatus, number> = {
    new: 0,
    contacted: 0,
    replied: 0,
    qualified: 0,
    ignored: 0,
  }

  for (const row of data) {
    counts[row.status as LeadStatus] = row.count || 0
  }

  return counts
}

/**
 * Update lead status
 */
export async function updateLeadStatus(
  leadId: string,
  status: LeadStatus
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('leads')
    .update({
      status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', leadId)
}
