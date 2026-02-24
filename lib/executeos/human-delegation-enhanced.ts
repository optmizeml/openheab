/**
 * Enhanced Human Delegation Engine
 * 
 * LAW: When automation hits a hard wall:
 * - Find humans
 * - Generate briefs
 * - Track delivery
 * - Verify output
 * - Integrate results
 * - Close the loop
 * 
 * The user never coordinates people. ExecuteOS does.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { HumanDelegationExecutor, DelegationTask } from '@/lib/executors/human-delegation-executor'

export interface HumanFinder {
  shouldDelegate: boolean
  humanType: 'contractor' | 'team_member' | 'service_provider' | 'expert'
  contactMethod: 'email' | 'platform' | 'api'
  contactInfo?: string
  confidence: number
  reasoning: string
}

export interface DelegationBrief {
  taskDescription: string
  requirements: string[]
  deliverables: string[]
  timeline: string
  budget?: string
  successCriteria: string[]
}

/**
 * Find humans to delegate task to
 */
export async function findHumansForTask(
  task: string,
  userId: string,
  domain?: string
): Promise<HumanFinder[]> {
  const openai = getOpenAIClient()
  const supabase = await createClient()

  // Check if user has saved contractors/team members
  const { data: savedContacts } = await supabase
    .from('delegation_tasks')
    .select('contractor_email, contractor_name')
    .eq('user_id', userId)
    .not('contractor_email', 'is', null)
    .limit(10)

  const prompt = `Analyze this task and determine if it should be delegated to humans, and what type of human.

Task: "${task}"
Domain: ${domain || 'general'}

Determine:
1. Should this be delegated? (true/false)
2. What type of human? (contractor, team_member, service_provider, expert)
3. How to contact? (email, platform, api)
4. Confidence (0.0-1.0)
5. Reasoning

Return JSON array:
[
  {
    "shouldDelegate": true/false,
    "humanType": "contractor" | "team_member" | "service_provider" | "expert",
    "contactMethod": "email" | "platform" | "api",
    "confidence": 0.0-1.0,
    "reasoning": "Why this human type"
  }
]

Only return humans if shouldDelegate is true and confidence > 0.7.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a human delegation analyzer. Determine the best humans to delegate tasks to.',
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
    const humans: HumanFinder[] = Array.isArray(result) ? result : result.humans || []

    // Filter by confidence and add contact info from saved contacts
    return humans
      .filter(h => h.shouldDelegate && h.confidence > 0.7)
      .map(h => {
        // Try to match with saved contacts
        if (savedContacts && savedContacts.length > 0) {
          const match = savedContacts.find(c => 
            c.contractor_name?.toLowerCase().includes(h.humanType) ||
            h.humanType === 'contractor'
          )
          if (match?.contractor_email) {
            h.contactInfo = match.contractor_email
          }
        }
        return h
      })
  } catch (error) {
    console.warn('Human finding failed:', error)
    return []
  }
}

/**
 * Generate delegation brief
 */
export async function generateDelegationBrief(
  task: string,
  userId: string,
  humanType: string
): Promise<DelegationBrief> {
  const openai = getOpenAIClient()

  const prompt = `Generate a delegation brief for this task.

Task: "${task}"
Human Type: ${humanType}

Create a brief with:
1. Clear task description
2. Requirements (what's needed)
3. Deliverables (what to produce)
4. Timeline (when needed)
5. Success criteria (how to verify completion)

Return JSON:
{
  "taskDescription": "...",
  "requirements": ["..."],
  "deliverables": ["..."],
  "timeline": "...",
  "successCriteria": ["..."]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a delegation brief generator. Create clear, actionable briefs.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    return JSON.parse(response.choices[0]?.message?.content || '{}')
  } catch (error) {
    console.warn('Brief generation failed:', error)
    return {
      taskDescription: task,
      requirements: [],
      deliverables: [],
      timeline: 'ASAP',
      successCriteria: ['Task completed'],
    }
  }
}

/**
 * Delegate task to humans with full tracking
 */
export async function delegateToHumans(
  task: string,
  userId: string,
  runId: string,
  domain?: string
): Promise<{ taskId: string; humansContacted: number }> {
  // Find humans
  const humans = await findHumansForTask(task, userId, domain)
  
  if (humans.length === 0) {
    throw new Error('No suitable humans found for delegation')
  }

  // Generate brief
  const brief = await generateDelegationBrief(task, userId, humans[0].humanType)

  // Delegate to each human
  const delegationTasks: Promise<{ taskId: string; messageSent: boolean }>[] = []
  
  for (const human of humans) {
    if (human.contactInfo || human.contactMethod === 'email') {
      const delegationTask: DelegationTask = {
        projectId: runId,
        taskDescription: brief.taskDescription,
        contractorEmail: human.contactInfo,
        priority: 'medium',
      }
      
      delegationTasks.push(
        HumanDelegationExecutor.delegate(userId, delegationTask)
      )
    }
  }

  const results = await Promise.all(delegationTasks)
  
  return {
    taskId: results[0]?.taskId || '',
    humansContacted: results.filter(r => r.messageSent).length,
  }
}

/**
 * Verify delegation output
 */
export async function verifyDelegationOutput(
  taskId: string,
  userId: string,
  output: any
): Promise<{ verified: boolean; issues: string[] }> {
  const supabase = await createClient()
  
  // Get delegation task
  const { data: task } = await supabase
    .from('delegation_tasks')
    .select('*')
    .eq('id', taskId)
    .eq('user_id', userId)
    .single()

  if (!task) {
    return { verified: false, issues: ['Task not found'] }
  }

  // Check if output meets success criteria
  const brief = JSON.parse(task.outreach_message || '{}')
  const successCriteria = brief.successCriteria || ['Task completed']
  
  const issues: string[] = []
  for (const criterion of successCriteria) {
    if (!output || !JSON.stringify(output).toLowerCase().includes(criterion.toLowerCase())) {
      issues.push(`Missing: ${criterion}`)
    }
  }

  // Update task status
  if (issues.length === 0) {
    await HumanDelegationExecutor.updateStatus(taskId, 'completed', output)
  } else {
    await HumanDelegationExecutor.updateStatus(taskId, 'in_progress', { issues, output })
  }

  return {
    verified: issues.length === 0,
    issues,
  }
}
