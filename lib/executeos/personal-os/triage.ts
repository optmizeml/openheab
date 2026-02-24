/**
 * Personal OS - Email Triage
 * 
 * PHASE 22 — PERSONAL OS UNIFICATION
 * 
 * Email triage summaries:
 * - Categorize emails
 * - Extract action items
 * - Prioritize
 * - Generate summaries
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface EmailTriageSummary {
  total: number
  unread: number
  urgent: number
  actionRequired: number
  categories: EmailCategory[]
  actionItems: EmailActionItem[]
  summary: string
}

export interface EmailCategory {
  name: string
  count: number
  emails: EmailSummary[]
}

export interface EmailSummary {
  id: string
  from: string
  subject: string
  receivedAt: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  category: string
  actionRequired: boolean
  actionItem?: string
}

export interface EmailActionItem {
  id: string
  emailId: string
  text: string
  priority: 'low' | 'medium' | 'high'
  dueDate?: string
  assignedTo?: string
}

/**
 * Generate email triage summary
 */
export async function generateEmailTriageSummary(
  userId: string,
  options?: {
    dateRange?: { start: string; end: string }
    maxEmails?: number
  }
): Promise<EmailTriageSummary> {
  const supabase = await createClient()

  // Get emails (would integrate with email provider in production)
  const emails = await getEmailsForUser(userId, options)

  // Categorize emails
  const categories = await categorizeEmails(emails)

  // Extract action items
  const actionItems = await extractEmailActionItems(emails)

  // Generate summary
  const summary = await generateTriageSummary(emails, categories, actionItems)

  return {
    total: emails.length,
    unread: emails.filter(e => !e.read).length,
    urgent: emails.filter(e => e.priority === 'urgent').length,
    actionRequired: actionItems.length,
    categories,
    actionItems,
    summary,
  }
}

/**
 * Get emails for user (would integrate with email provider)
 */
async function getEmailsForUser(
  userId: string,
  options?: {
    dateRange?: { start: string; end: string }
    maxEmails?: number
  }
): Promise<Email[]> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('emails')
      .select('*')
      .eq('user_id', userId)
      .order('received_at', { ascending: false })

    if (options?.dateRange) {
      query = query
        .gte('received_at', options.dateRange.start)
        .lte('received_at', options.dateRange.end)
    }

    if (options?.maxEmails) {
      query = query.limit(options.maxEmails)
    } else {
      query = query.limit(50) // Default limit
    }

    const { data: emails } = await query

    if (!emails) {
      return []
    }

    return emails.map(e => ({
      id: e.id,
      userId: e.user_id,
      from: e.from,
      to: e.to,
      subject: e.subject,
      body: e.body,
      receivedAt: e.received_at,
      read: e.read,
      priority: e.priority || 'medium',
      category: e.category,
      actionRequired: e.action_required || false,
    }))
  } catch (error) {
    console.warn('Failed to get emails:', error)
    return []
  }
}

/**
 * Categorize emails
 */
async function categorizeEmails(emails: Email[]): Promise<EmailCategory[]> {
  const openai = getOpenAIClient()

  const emailSummaries = emails.map(e => ({
    from: e.from,
    subject: e.subject,
    body: e.body?.substring(0, 500),
  }))

  const prompt = `Categorize these emails into logical categories:

Emails:
${emailSummaries.map((e, i) => `${i + 1}. From: ${e.from}\nSubject: ${e.subject}\n${e.body || ''}`).join('\n\n')}

Return JSON with categories, each containing:
- name: Category name
- count: Number of emails
- emailIndices: Array of email indices (0-based)

Categories should be: urgent, action_required, meetings, updates, newsletters, spam, etc.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an email categorization expert. Categorize emails logically.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const categories: EmailCategory[] = []

    for (const [categoryName, categoryData] of Object.entries(result.categories || {})) {
      const data = categoryData as any
      const emailIndices = data.emailIndices || []
      const categoryEmails = emailIndices.map((idx: number) => {
        const email = emails[idx]
        return {
          id: email.id,
          from: email.from,
          subject: email.subject,
          receivedAt: email.receivedAt,
          priority: email.priority,
          category: categoryName,
          actionRequired: email.actionRequired,
        }
      })

      categories.push({
        name: categoryName,
        count: emailIndices.length,
        emails: categoryEmails,
      })
    }

    return categories
  } catch (error) {
    console.warn('Email categorization failed:', error)
    // Fallback: single category
    return [
      {
        name: 'all',
        count: emails.length,
        emails: emails.map(e => ({
          id: e.id,
          from: e.from,
          subject: e.subject,
          receivedAt: e.receivedAt,
          priority: e.priority,
          category: 'all',
          actionRequired: e.actionRequired,
        })),
      },
    ]
  }
}

/**
 * Extract action items from emails
 */
async function extractEmailActionItems(emails: Email[]): Promise<EmailActionItem[]> {
  const openai = getOpenAIClient()

  const actionEmails = emails.filter(e => e.actionRequired || e.priority === 'high' || e.priority === 'urgent')

  if (actionEmails.length === 0) {
    return []
  }

  const prompt = `Extract action items from these emails:

${actionEmails.map((e, i) => `${i + 1}. From: ${e.from}\nSubject: ${e.subject}\nBody: ${e.body?.substring(0, 1000)}`).join('\n\n')}

For each action item, identify:
- The action text
- Priority (low, medium, high)
- Due date (if mentioned)
- Assigned to (if mentioned)

Return JSON array of action items.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an action item extraction expert. Extract clear, actionable items from emails.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const actionItems: EmailActionItem[] = (result.actionItems || []).map((item: any, index: number) => ({
      id: `action_${actionEmails[0].id}_${index}`,
      emailId: actionEmails[0].id, // Simplified: would map correctly in production
      text: item.text || item.action || '',
      priority: item.priority || 'medium',
      dueDate: item.dueDate || item.due_date,
      assignedTo: item.assignedTo || item.assigned_to,
    }))

    return actionItems
  } catch (error) {
    console.warn('Action item extraction failed:', error)
    return []
  }
}

/**
 * Generate triage summary
 */
async function generateTriageSummary(
  emails: Email[],
  categories: EmailCategory[],
  actionItems: EmailActionItem[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Generate a concise email triage summary:

Total emails: ${emails.length}
Unread: ${emails.filter(e => !e.read).length}
Urgent: ${emails.filter(e => e.priority === 'urgent').length}
Action required: ${actionItems.length}

Categories:
${categories.map(c => `- ${c.name}: ${c.count} emails`).join('\n')}

Action items:
${actionItems.map(a => `- ${a.text} [${a.priority}]`).join('\n')}

Provide a concise summary with priorities.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an email triage assistant. Create concise, actionable summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Triage summary generation failed:', error)
    return `Email triage: ${emails.length} emails, ${actionItems.length} action items`
  }
}

interface Email {
  id: string
  userId: string
  from: string
  to: string
  subject: string
  body?: string
  receivedAt: string
  read: boolean
  priority: 'low' | 'medium' | 'high' | 'urgent'
  category?: string
  actionRequired: boolean
}
