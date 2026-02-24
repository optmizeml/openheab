/**
 * Deliverables System
 * Guaranteed Value Mode: Always produce tangible deliverables for every goal
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export type DeliverableType = 
  | 'plan' 
  | 'draft' 
  | 'list' 
  | 'next_actions' 
  | 'script' 
  | 'template' 
  | 'schedule'

export interface Deliverable {
  id?: string
  goalId: string
  type: DeliverableType
  title: string
  contentJson?: Record<string, any>
  contentText?: string
  status?: 'active' | 'completed' | 'archived'
}

/**
 * Create a deliverable
 */
export async function createDeliverable(
  goalId: string,
  type: DeliverableType,
  title: string,
  content: { json?: Record<string, any>; text?: string }
): Promise<string> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('deliverables')
    .insert({
      goal_id: goalId,
      type,
      title,
      content_json: content.json || null,
      content_text: content.text || null,
      status: 'active',
    })
    .select('id')
    .single()

  if (error || !data) {
    throw new Error(`Failed to create deliverable: ${error?.message}`)
  }

  return data.id
}

/**
 * Generate deliverables for GET_CLIENTS goal
 */
export async function generateGetClientsDeliverables(
  goalId: string,
  input: any,
  intentText: string
): Promise<void> {
  const supabase = await createClient()
  const openai = getOpenAIClient()

  // 1. Create structured plan deliverable
  const plan = {
    objective: intentText,
    strategy: 'Email outreach campaign',
    steps: [
      'Load and parse leads',
      'Draft personalized outreach emails',
      'Send emails via Gmail (rate-limited)',
      'Monitor replies and qualify leads',
      'Send Calendly links to qualified leads',
    ],
    expectedOutcomes: ['Emails sent', 'Replies received', 'Qualified leads', 'Calls booked'],
  }

  await createDeliverable(goalId, 'plan', 'Outreach Campaign Plan', { json: plan })

  // 2. Generate lead list (if leads provided)
  if (input.leadsText || input.leads) {
    const leads = parseLeads(input.leadsText || input.leads)
    await createDeliverable(goalId, 'list', 'Lead List', {
      json: { leads, count: leads.length },
    })
  }

  // 3. Generate email templates
  const emailTemplates = await generateEmailTemplates(input, openai)
  await createDeliverable(goalId, 'template', 'Email Outreach Templates', {
    json: emailTemplates,
  })

  // 4. Generate follow-up sequence
  const followUps = await generateFollowUpSequence(input, openai)
  await createDeliverable(goalId, 'script', 'Follow-Up Sequence', {
    json: followUps,
  })

  // 5. Generate next actions
  const nextActions = [
    'Review and approve email templates',
    'Connect Gmail to enable sending',
    'Monitor replies daily',
    'Qualify leads and send Calendly links',
  ]
  await createDeliverable(goalId, 'next_actions', 'Next Actions', { json: { actions: nextActions } })
}

/**
 * Generate deliverables for APPLY_JOBS goal
 */
export async function generateApplyJobsDeliverables(
  goalId: string,
  input: any,
  intentText: string
): Promise<void> {
  const openai = getOpenAIClient()

  // 1. Create structured plan
  const plan = {
    objective: intentText,
    strategy: 'Automated job application campaign',
    steps: [
      'Search for job listings',
      'Generate personalized application materials',
      'Fill and submit applications',
      'Track submissions and responses',
    ],
    expectedOutcomes: ['Applications submitted', 'Interviews scheduled', 'Offers received'],
  }

  await createDeliverable(goalId, 'plan', 'Job Application Plan', { json: plan })

  // 2. Generate job search list (simulated)
  const jobList = {
    jobs: [
      { title: input.roles?.[0] || 'Software Engineer', location: input.location, remote: input.remote },
    ],
    searchCriteria: {
      roles: input.roles,
      location: input.location,
      remote: input.remote,
      salaryRange: input.salaryRange,
    },
  }
  await createDeliverable(goalId, 'list', 'Job Opportunities List', { json: jobList })

  // 3. Generate resume bullets
  const resumeBullets = await generateResumeBullets(input, openai)
  await createDeliverable(goalId, 'draft', 'Tailored Resume Bullets', {
    json: { bullets: resumeBullets },
  })

  // 4. Generate cover letter template
  const coverLetter = await generateCoverLetterTemplate(input, openai)
  await createDeliverable(goalId, 'template', 'Cover Letter Template', { text: coverLetter })

  // 5. Next actions
  const nextActions = [
    'Review and customize resume bullets',
    'Personalize cover letter template',
    'Connect browser automation for form filling',
    'Track application status',
  ]
  await createDeliverable(goalId, 'next_actions', 'Next Actions', { json: { actions: nextActions } })
}

/**
 * Generate deliverables for RUN_SOCIAL goal
 */
export async function generateRunSocialDeliverables(
  goalId: string,
  input: any,
  intentText: string
): Promise<void> {
  const openai = getOpenAIClient()

  // 1. Create structured plan
  const plan = {
    objective: intentText,
    strategy: 'Content calendar and automated posting',
    steps: [
      'Generate social media content ideas',
      'Create post drafts',
      'Schedule posts',
      'Monitor engagement',
    ],
    expectedOutcomes: ['Posts published', 'Engagement received', 'Followers gained'],
  }

  await createDeliverable(goalId, 'plan', 'Social Media Content Plan', { json: plan })

  // 2. Generate 30 post ideas
  const postIdeas = await generatePostIdeas(input, openai)
  await createDeliverable(goalId, 'list', '30 Post Ideas', { json: { ideas: postIdeas } })

  // 3. Generate 7 post scripts
  const postScripts = await generatePostScripts(input, openai, 7)
  await createDeliverable(goalId, 'script', '7 Ready-to-Post Scripts', {
    json: { posts: postScripts },
  })

  // 4. Generate posting schedule
  const schedule = generatePostingSchedule(input.postingFrequency || 'daily')
  await createDeliverable(goalId, 'schedule', 'Posting Schedule', { json: schedule })

  // 5. Next actions
  const nextActions = [
    'Review and approve post ideas',
    'Customize post scripts',
    'Connect social media accounts',
    'Start scheduled posting',
  ]
  await createDeliverable(goalId, 'next_actions', 'Next Actions', { json: { actions: nextActions } })
}

/**
 * Generate deliverables for CUSTOM_EXECUTION goal
 */
export async function generateCustomGoalDeliverables(
  goalId: string,
  intentText: string,
  plan: any
): Promise<void> {
  const openai = getOpenAIClient()

  // 1. Create structured plan deliverable
  await createDeliverable(goalId, 'plan', 'Execution Plan', {
    json: {
      objective: intentText,
      steps: plan.steps.map((s: any) => ({
        id: s.id,
        description: s.description,
        mode: s.executionMode,
      })),
    },
  })

  // 2. Generate actionable deliverables based on intent
  const deliverables = await generateCustomDeliverables(intentText, plan, openai)
  
  for (const deliverable of deliverables) {
    await createDeliverable(goalId, deliverable.type, deliverable.title, {
      json: deliverable.contentJson,
      text: deliverable.contentText,
    })
  }

  // 3. Next actions
  const nextActions = plan.steps
    .filter((s: any) => s.executionMode === 'ask_user')
    .map((s: any) => s.description)
  
  if (nextActions.length > 0) {
    await createDeliverable(goalId, 'next_actions', 'Next Actions', {
      json: { actions: nextActions },
    })
  }
}

// Helper functions

function parseLeads(leadsText: string | any[]): any[] {
  if (Array.isArray(leadsText)) return leadsText
  
  const lines = leadsText.split('\n').filter((l: string) => l.trim())
  return lines.map((line: string) => {
    const parts = line.split(',').map((p: string) => p.trim())
    return {
      email: parts[0] || '',
      name: parts[1] || undefined,
      company: parts[2] || undefined,
    }
  })
}

async function generateEmailTemplates(input: any, openai: any): Promise<any> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert email marketer. Create professional, personalized email templates.',
        },
        {
          role: 'user',
          content: `Create email templates for: ${input.offer || 'service'}. Target: ${input.idealCustomer || 'customers'}. Include subject line, opening, value proposition, and CTA.`,
        },
      ],
      temperature: 0.7,
    })

    const content = response.choices[0]?.message?.content || ''
    return {
      initial: { subject: 'Quick question', body: content },
      followUp: { subject: 'Following up', body: content.replace('Quick question', 'Following up') },
    }
  } catch (error) {
    return {
      initial: {
        subject: `Re: ${input.offer || 'Partnership opportunity'}`,
        body: `Hi,\n\nI noticed ${input.idealCustomer || 'your company'} might benefit from ${input.offer || 'our service'}.\n\nWould you be open to a quick conversation?\n\nBest regards`,
      },
      followUp: {
        subject: 'Following up',
        body: 'Hi,\n\nJust following up on my previous email. Still interested?\n\nBest regards',
      },
    }
  }
}

async function generateFollowUpSequence(input: any, openai: any): Promise<any> {
  return {
    day1: 'Initial outreach email',
    day3: 'Soft follow-up: "Did you see my email?"',
    day7: 'Value-add follow-up: Share relevant resource',
    day14: 'Final follow-up: "Last attempt"',
  }
}

async function generateResumeBullets(input: any, openai: any): Promise<string[]> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a career coach. Create tailored resume bullet points.',
        },
        {
          role: 'user',
          content: `Create 5 resume bullet points for ${input.roles?.[0] || 'Software Engineer'} positions.`,
        },
      ],
      temperature: 0.7,
    })

    const content = response.choices[0]?.message?.content || ''
    return content.split('\n').filter((l: string) => l.trim().startsWith('-') || l.trim().match(/^\d+\./))
  } catch (error) {
    return [
      '• Developed and maintained scalable software applications',
      '• Collaborated with cross-functional teams to deliver high-quality products',
      '• Implemented best practices for code quality and testing',
    ]
  }
}

async function generateCoverLetterTemplate(input: any, openai: any): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a career coach. Write professional cover letters.',
        },
        {
          role: 'user',
          content: `Write a cover letter template for ${input.roles?.[0] || 'Software Engineer'} positions in ${input.location || 'various locations'}.`,
        },
      ],
      temperature: 0.7,
    })

    return response.choices[0]?.message?.content || 'Dear Hiring Manager,\n\n[Your cover letter here]\n\nBest regards'
  } catch (error) {
    return 'Dear Hiring Manager,\n\nI am writing to express my interest in the position.\n\n[Your personalized content here]\n\nBest regards'
  }
}

async function generatePostIdeas(input: any, openai: any): Promise<string[]> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a social media strategist. Generate engaging post ideas.',
        },
        {
          role: 'user',
          content: `Generate 30 social media post ideas for ${input.niche || 'business'} with ${input.tone || 'professional'} tone.`,
        },
      ],
      temperature: 0.8,
    })

    const content = response.choices[0]?.message?.content || ''
    return content.split('\n').filter((l: string) => l.trim()).slice(0, 30)
  } catch (error) {
    return Array.from({ length: 30 }, (_, i) => `Post idea ${i + 1} for ${input.niche || 'your brand'}`)
  }
}

async function generatePostScripts(input: any, openai: any, count: number): Promise<any[]> {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a social media content creator. Write engaging post scripts.',
        },
        {
          role: 'user',
          content: `Write ${count} social media post scripts for ${input.niche || 'business'} with ${input.tone || 'professional'} tone.`,
        },
      ],
      temperature: 0.8,
    })

    const content = response.choices[0]?.message?.content || ''
    const posts = content.split(/\n\n+/).filter((p: string) => p.trim()).slice(0, count)
    return posts.map((post: string, i: number) => ({
      id: i + 1,
      content: post.trim(),
      platform: input.platform || 'all',
    }))
  } catch (error) {
    return Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      content: `Post ${i + 1} for ${input.niche || 'your brand'}`,
      platform: input.platform || 'all',
    }))
  }
}

function generatePostingSchedule(frequency: string): any {
  const schedules: Record<string, any> = {
    daily: {
      frequency: 'Once per day',
      bestTimes: ['9:00 AM', '12:00 PM', '5:00 PM'],
      days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    'twice-daily': {
      frequency: 'Twice per day',
      bestTimes: ['9:00 AM', '5:00 PM'],
      days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    weekly: {
      frequency: 'Once per week',
      bestTimes: ['10:00 AM'],
      days: ['Monday'],
    },
  }

  return schedules[frequency] || schedules.daily
}

async function generateCustomDeliverables(
  intentText: string,
  plan: any,
  openai: any
): Promise<Array<{ type: DeliverableType; title: string; contentJson?: any; contentText?: string }>> {
  const deliverables: Array<{ type: DeliverableType; title: string; contentJson?: any; contentText?: string }> = []

  // Generate drafts for content-related steps
  const contentSteps = plan.steps.filter((s: any) =>
    s.requiredCapabilities.some((c: string) => c.includes('content') || c.includes('draft'))
  )

  if (contentSteps.length > 0) {
    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are an execution assistant. Generate actionable deliverables.',
          },
          {
            role: 'user',
            content: `For this goal: "${intentText}", generate drafts and templates for the first few steps.`,
          },
        ],
        temperature: 0.7,
      })

      deliverables.push({
        type: 'draft',
        title: 'Initial Drafts',
        contentText: response.choices[0]?.message?.content || 'Drafts will be generated during execution.',
      })
    } catch (error) {
      deliverables.push({
        type: 'draft',
        title: 'Initial Drafts',
        contentText: 'Drafts will be generated during execution.',
      })
    }
  }

  // Generate next actions list
  const actions = plan.steps
    .slice(0, 5)
    .map((s: any) => s.description)
  
  deliverables.push({
    type: 'next_actions',
    title: 'Next Actions',
    contentJson: { actions },
  })

  return deliverables
}
