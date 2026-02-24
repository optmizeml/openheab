/**
 * PHASE 7: Holy Sh*t Demo Flow
 * 
 * Killer demo that converts:
 * "Get me 10 qualified calls this week for my [offer]"
 * 
 * Flow:
 * 1. Infer ICP + strategy
 * 2. Source leads
 * 3. Show top 20 lead preview
 * 4. Ask for approval once
 * 5. Send outreach across 2 channels (email + fallback)
 * 6. Track replies
 * 7. Book calendar slots
 * 8. Show proof receipts and time saved
 * 9. Produce shareable public receipt + referral prompt
 */

import { runConversationTurn } from '../conversation-handler'
import { resolveCapability } from '../capability-resolution'
import { generateOutcomeContract } from '../outcome-contracts'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface HolyShitDemoResult {
  success: boolean
  icp?: {
    title: string
    description: string
    criteria: string[]
  }
  leads?: Array<{
    name: string
    email: string
    company: string
    title: string
    score: number
    reason: string
  }>
  outreach?: {
    sent: number
    channels: string[]
    recipients: string[]
  }
  bookings?: Array<{
    lead: string
    timeSlot: string
    meetingLink: string
  }>
  proof?: {
    receipts: any[]
    timeSaved: number // minutes
    shareableLink: string
  }
  error?: string
}

/**
 * Run the Holy Sh*t Demo
 */
export async function runHolyShitDemo(
  offer: string,
  userId: string
): Promise<HolyShitDemoResult> {
  const message = `Get me 10 qualified calls this week for my ${offer}`
  
  try {
    // Step 1: Infer ICP + strategy
    const icp = await inferICP(offer, userId)
    
    // Step 2: Source leads (simulated for demo)
    const leads = await sourceLeads(icp, userId)
    
    // Step 3: Show top 20 lead preview
    const topLeads = leads.slice(0, 20)
    
    // Step 4: Ask for approval (in real flow, this would be interactive)
    // For demo, we'll auto-approve after showing preview
    
    // Step 5: Send outreach (simulated)
    const outreach = await sendOutreach(topLeads.slice(0, 10), offer, userId)
    
    // Step 6: Track replies (simulated)
    const replies = await trackReplies(outreach.recipients, userId)
    
    // Step 7: Book calendar slots (simulated)
    const bookings = await bookCalendarSlots(replies, userId)
    
    // Step 8: Generate proof receipts
    const proof = await generateProofReceipts(
      outreach,
      bookings,
      userId
    )
    
    return {
      success: true,
      icp,
      leads: topLeads,
      outreach,
      bookings,
      proof,
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Demo failed',
    }
  }
}

/**
 * Step 1: Infer ICP + strategy
 */
async function inferICP(offer: string, userId: string): Promise<{
  title: string
  description: string
  criteria: string[]
}> {
  const openai = getOpenAIClient()
  
  const prompt = `Based on this offer, infer the Ideal Customer Profile (ICP):
  
Offer: "${offer}"

Return JSON:
{
  "title": "ICP Title (e.g., 'SaaS Founders')",
  "description": "Brief description of the ideal customer",
  "criteria": [
    "Criterion 1",
    "Criterion 2",
    "Criterion 3"
  ]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an ICP inference expert. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return {
        title: 'Qualified Leads',
        description: 'Leads matching your offer criteria',
        criteria: ['Relevant industry', 'Decision maker', 'Budget available'],
      }
    }

    const parsed = JSON.parse(content)
    return {
      title: parsed.title || 'Qualified Leads',
      description: parsed.description || 'Leads matching your offer criteria',
      criteria: Array.isArray(parsed.criteria) ? parsed.criteria : ['Relevant industry', 'Decision maker', 'Budget available'],
    }
  } catch (error) {
    console.warn('ICP inference failed:', error)
    return {
      title: 'Qualified Leads',
      description: 'Leads matching your offer criteria',
      criteria: ['Relevant industry', 'Decision maker', 'Budget available'],
    }
  }
}

/**
 * Step 2: Source leads (simulated)
 */
async function sourceLeads(
  icp: { title: string; description: string; criteria: string[] },
  userId: string
): Promise<Array<{
  name: string
  email: string
  company: string
  title: string
  score: number
  reason: string
}>> {
  // In production, this would use LinkedIn, Apollo, or other lead sources
  // For demo, return simulated leads
  return [
    {
      name: 'John Smith',
      email: 'john@example.com',
      company: 'Tech Corp',
      title: 'CEO',
      score: 0.95,
      reason: 'Matches ICP criteria: SaaS founder, decision maker',
    },
    {
      name: 'Jane Doe',
      email: 'jane@example.com',
      company: 'Startup Inc',
      title: 'Founder',
      score: 0.92,
      reason: 'Matches ICP criteria: Relevant industry, budget available',
    },
    // ... more simulated leads
  ]
}

/**
 * Step 5: Send outreach
 */
async function sendOutreach(
  leads: Array<{ name: string; email: string; company: string; title: string }>,
  offer: string,
  userId: string
): Promise<{
  sent: number
  channels: string[]
  recipients: string[]
}> {
  // In production, this would use email connector and LinkedIn connector
  // For demo, simulate sending
  
  const recipients = leads.map(l => l.email)
  
  return {
    sent: leads.length,
    channels: ['email', 'linkedin'],
    recipients,
  }
}

/**
 * Step 6: Track replies
 */
async function trackReplies(
  recipients: string[],
  userId: string
): Promise<Array<{ email: string; replied: boolean; interested: boolean }>> {
  // In production, this would monitor email replies and LinkedIn messages
  // For demo, simulate some replies
  
  return recipients.slice(0, 3).map(email => ({
    email,
    replied: true,
    interested: true,
  }))
}

/**
 * Step 7: Book calendar slots
 */
async function bookCalendarSlots(
  replies: Array<{ email: string; replied: boolean; interested: boolean }>,
  userId: string
): Promise<Array<{
  lead: string
  timeSlot: string
  meetingLink: string
}>> {
  // In production, this would use calendar connector (Google Calendar, Outlook, Calendly)
  // For demo, simulate bookings
  
  return replies.map((reply, index) => ({
    lead: reply.email,
    timeSlot: `2024-01-${15 + index}T10:00:00Z`,
    meetingLink: `https://zoom.us/j/meeting-${index}`,
  }))
}

/**
 * Step 8: Generate proof receipts
 */
async function generateProofReceipts(
  outreach: { sent: number; channels: string[]; recipients: string[] },
  bookings: Array<{ lead: string; timeSlot: string; meetingLink: string }>,
  userId: string
): Promise<{
  receipts: any[]
  timeSaved: number
  shareableLink: string
}> {
  const supabase = await createClient()
  
  // Calculate time saved (estimated)
  const timeSaved = outreach.sent * 5 + bookings.length * 10 // 5 min per outreach, 10 min per booking
  
  // Generate shareable receipt
  const receiptId = `receipt-${Date.now()}`
  const shareableLink = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/receipt/${receiptId}`
  
  // Store receipt
  await supabase.from('execution_receipts').insert({
    id: receiptId,
    user_id: userId,
    type: 'holy_shit_demo',
    data: {
      outreach,
      bookings,
      timeSaved,
    },
    shareable: true,
    created_at: new Date().toISOString(),
  })
  
  return {
    receipts: [
      {
        type: 'outreach',
        count: outreach.sent,
        channels: outreach.channels,
      },
      {
        type: 'bookings',
        count: bookings.length,
        meetings: bookings,
      },
    ],
    timeSaved,
    shareableLink,
  }
}
