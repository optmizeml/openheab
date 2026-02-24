/**
 * Personal OS
 * 
 * PHASE 5 — PERSONAL OS (DAILY RELIANCE)
 * 
 * Turn ExecuteOS into a Personal Operating System:
 * - "What's on my plate today?"
 * - Commitment tracking ("I'll do X by Friday")
 * - Gentle check-ins
 * - Routines & autopilot (daily/weekly)
 * 
 * No dashboards — chat-first only.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface Commitment {
  id: string
  userId: string
  description: string
  dueDate?: string
  status: 'active' | 'completed' | 'overdue' | 'cancelled'
  priority: 'low' | 'medium' | 'high'
  category?: string
  createdAt: string
  completedAt?: string
}

export interface Routine {
  id: string
  userId: string
  name: string
  description: string
  frequency: 'daily' | 'weekly' | 'monthly'
  steps: string[]
  enabled: boolean
  lastRunAt?: string
  nextRunAt: string
  createdAt: string
}

export interface DailyPlate {
  commitments: Commitment[]
  routines: Routine[]
  overdue: Commitment[]
  today: Commitment[]
  upcoming: Commitment[]
  summary: string
}

/**
 * Get "What's on my plate today?"
 */
export async function getDailyPlate(userId: string): Promise<DailyPlate> {
  const supabase = await createClient()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const tomorrow = new Date(today)
  tomorrow.setDate(tomorrow.getDate() + 1)

  try {
    // Get active commitments
    const { data: commitments } = await supabase
      .from('personal_commitments')
      .select('*')
      .eq('user_id', userId)
      .in('status', ['active', 'overdue'])
      .order('due_date', { ascending: true })

    const commitmentsList: Commitment[] = (commitments || []).map(c => ({
      id: c.id,
      userId: c.user_id,
      description: c.description,
      dueDate: c.due_date,
      status: c.status,
      priority: c.priority,
      category: c.category,
      createdAt: c.created_at,
      completedAt: c.completed_at,
    }))

    // Get routines due today
    const { data: routines } = await supabase
      .from('personal_routines')
      .select('*')
      .eq('user_id', userId)
      .eq('enabled', true)
      .lte('next_run_at', tomorrow.toISOString())

    const routinesList: Routine[] = (routines || []).map(r => ({
      id: r.id,
      userId: r.user_id,
      name: r.name,
      description: r.description,
      frequency: r.frequency,
      steps: r.steps || [],
      enabled: r.enabled,
      lastRunAt: r.last_run_at,
      nextRunAt: r.next_run_at,
      createdAt: r.created_at,
    }))

    // Categorize commitments
    const overdue = commitmentsList.filter(c => c.status === 'overdue')
    const todayDate = new Date()
    todayDate.setHours(0, 0, 0, 0)
    const today = commitmentsList.filter((c: any) => {
      if (!c.dueDate) return false
      const dueDate = new Date(c.dueDate)
      dueDate.setHours(0, 0, 0, 0)
      return dueDate.getTime() === todayDate.getTime()
    })
    const tomorrowDate = new Date(todayDate)
    tomorrowDate.setDate(tomorrowDate.getDate() + 1)
    const upcoming = commitmentsList.filter((c: any) => {
      if (!c.dueDate) return false
      const dueDate = new Date(c.dueDate)
      return dueDate > todayDate && dueDate <= tomorrowDate
    })

    // Generate summary
    const summary = await generateDailyPlateSummary(overdue, today, upcoming, routinesList)

    return {
      commitments: commitmentsList,
      routines: routinesList,
      overdue,
      today,
      upcoming,
      summary,
    }
  } catch (error) {
    console.warn('Failed to get daily plate:', error)
    return {
      commitments: [],
      routines: [],
      overdue: [],
      today: [],
      upcoming: [],
      summary: 'Nothing on your plate today.',
    }
  }
}

/**
 * Generate natural language summary of daily plate
 */
async function generateDailyPlateSummary(
  overdue: Commitment[],
  today: Commitment[],
  upcoming: Commitment[],
  routines: Routine[]
): Promise<string> {
  if (overdue.length === 0 && today.length === 0 && upcoming.length === 0 && routines.length === 0) {
    return 'Nothing on your plate today. You\'re all caught up!'
  }

  const parts: string[] = []

  if (overdue.length > 0) {
    parts.push(`${overdue.length} overdue: ${overdue.map(c => c.description).join(', ')}`)
  }

  if (today.length > 0) {
    parts.push(`${today.length} due today: ${today.map(c => c.description).join(', ')}`)
  }

  if (upcoming.length > 0) {
    parts.push(`${upcoming.length} coming up: ${upcoming.map(c => c.description).join(', ')}`)
  }

  if (routines.length > 0) {
    parts.push(`${routines.length} routine${routines.length > 1 ? 's' : ''} to run`)
  }

  return parts.join('. ') + '.'
}

/**
 * Create a commitment
 */
export async function createCommitment(
  userId: string,
  description: string,
  dueDate?: string,
  priority: 'low' | 'medium' | 'high' = 'medium',
  category?: string
): Promise<Commitment> {
  const supabase = await createClient()

  const commitment: Commitment = {
    id: `commitment_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    description,
    dueDate,
    status: 'active',
    priority,
    category,
    createdAt: new Date().toISOString(),
  }

  // Determine if overdue
  if (dueDate) {
    const due = new Date(dueDate)
    const now = new Date()
    if (due < now) {
      commitment.status = 'overdue'
    }
  }

  try {
    await supabase.from('personal_commitments').insert({
      id: commitment.id,
      user_id: userId,
      description,
      due_date: dueDate,
      status: commitment.status,
      priority,
      category,
      created_at: commitment.createdAt,
    })
  } catch (error) {
    console.warn('Failed to create commitment:', error)
  }

  return commitment
}

/**
 * Complete a commitment
 */
export async function completeCommitment(
  userId: string,
  commitmentId: string
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase
      .from('personal_commitments')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', commitmentId)
      .eq('user_id', userId)
  } catch (error) {
    console.warn('Failed to complete commitment:', error)
  }
}

/**
 * Create a routine
 */
export async function createRoutine(
  userId: string,
  name: string,
  description: string,
  frequency: 'daily' | 'weekly' | 'monthly',
  steps: string[]
): Promise<Routine> {
  const supabase = await createClient()

  const nextRunAt = calculateNextRunAt(frequency)

  const routine: Routine = {
    id: `routine_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    userId,
    name,
    description,
    frequency,
    steps,
    enabled: true,
    nextRunAt: nextRunAt.toISOString(),
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('personal_routines').insert({
      id: routine.id,
      user_id: userId,
      name,
      description,
      frequency,
      steps,
      enabled: true,
      next_run_at: nextRunAt.toISOString(),
      created_at: routine.createdAt,
    })
  } catch (error) {
    console.warn('Failed to create routine:', error)
  }

  return routine
}

/**
 * Calculate next run time for routine
 */
function calculateNextRunAt(frequency: 'daily' | 'weekly' | 'monthly'): Date {
  const next = new Date()
  
  switch (frequency) {
    case 'daily':
      next.setDate(next.getDate() + 1)
      next.setHours(9, 0, 0, 0) // 9 AM
      break
    case 'weekly':
      next.setDate(next.getDate() + 7)
      next.setHours(9, 0, 0, 0)
      break
    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      next.setHours(9, 0, 0, 0)
      break
  }

  return next
}

/**
 * Run a routine
 */
export async function runRoutine(
  userId: string,
  routineId: string
): Promise<{
  success: boolean
  message: string
}> {
  const supabase = await createClient()

  try {
    const { data: routine } = await supabase
      .from('personal_routines')
      .select('*')
      .eq('id', routineId)
      .eq('user_id', userId)
      .single()

    if (!routine) {
      return { success: false, message: 'Routine not found' }
    }

    // Update last run time and calculate next run
    const nextRunAt = calculateNextRunAt(routine.frequency)

    await supabase
      .from('personal_routines')
      .update({
        last_run_at: new Date().toISOString(),
        next_run_at: nextRunAt.toISOString(),
      })
      .eq('id', routineId)

    return {
      success: true,
      message: `Ran routine "${routine.name}". Next run: ${nextRunAt.toLocaleDateString()}`,
    }
  } catch (error) {
    console.warn('Failed to run routine:', error)
    return { success: false, message: 'Failed to run routine' }
  }
}

/**
 * Gentle check-in on commitments
 */
export async function performGentleCheckIn(
  userId: string
): Promise<{
  needsCheckIn: boolean
  message?: string
  commitments?: Commitment[]
}> {
  const supabase = await createClient()
  const now = new Date()

  try {
    // Find commitments due soon (within 24 hours) or overdue
    const { data: commitments } = await supabase
      .from('personal_commitments')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'active')
      .lte('due_date', new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString())

    if (!commitments || commitments.length === 0) {
      return { needsCheckIn: false }
    }

    const commitmentsList: Commitment[] = commitments.map(c => ({
      id: c.id,
      userId: c.user_id,
      description: c.description,
      dueDate: c.due_date,
      status: c.status,
      priority: c.priority,
      category: c.category,
      createdAt: c.created_at,
      completedAt: c.completed_at,
    }))

    // Check if any are overdue
    const overdue = commitmentsList.filter(c => {
      if (!c.dueDate) return false
      return new Date(c.dueDate) < now
    })

    if (overdue.length > 0) {
      return {
        needsCheckIn: true,
        message: `You have ${overdue.length} overdue commitment${overdue.length > 1 ? 's' : ''}: ${overdue.map(c => c.description).join(', ')}. Need help with any of these?`,
        commitments: overdue,
      }
    }

    // Check if any are due today
    const today = commitmentsList.filter(c => {
      if (!c.dueDate) return false
      const dueDate = new Date(c.dueDate)
      dueDate.setHours(0, 0, 0, 0)
      const today = new Date(now)
      today.setHours(0, 0, 0, 0)
      return dueDate.getTime() === today.getTime()
    })

    if (today.length > 0) {
      return {
        needsCheckIn: true,
        message: `You have ${today.length} commitment${today.length > 1 ? 's' : ''} due today: ${today.map(c => c.description).join(', ')}. How are these going?`,
        commitments: today,
      }
    }

    return { needsCheckIn: false }
  } catch (error) {
    console.warn('Failed to perform check-in:', error)
    return { needsCheckIn: false }
  }
}

/**
 * Extract commitments from natural language
 */
export async function extractCommitmentFromMessage(
  message: string,
  userId: string
): Promise<{
  hasCommitment: boolean
  commitment?: {
    description: string
    dueDate?: string
    priority: 'low' | 'medium' | 'high'
  }
}> {
  const openai = getOpenAIClient()

  const prompt = `Extract commitment information from this message. A commitment is when someone says they'll do something by a certain time.

Message: "${message}"

Look for:
- What they'll do (description)
- When it's due (date/time)
- Priority level (if mentioned)

Return JSON:
{
  "hasCommitment": true/false,
  "description": "what they'll do",
  "dueDate": "YYYY-MM-DD or null",
  "priority": "low" | "medium" | "high"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a commitment extractor. Extract commitments from natural language.',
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
      return { hasCommitment: false }
    }

    let parsed: any = {}
    try {
      parsed = JSON.parse(content)
    } catch (parseError) {
      // LLM returned text instead of JSON - no commitment
      console.warn('Commitment extraction: LLM returned non-JSON, assuming no commitment')
      return { hasCommitment: false }
    }
    
    if (parsed.hasCommitment) {
      return {
        hasCommitment: true,
        commitment: {
          description: parsed.description || message,
          dueDate: parsed.dueDate || undefined,
          priority: parsed.priority || 'medium',
        },
      }
    }

    return { hasCommitment: false }
  } catch (error) {
    console.warn('Failed to extract commitment:', error)
    return { hasCommitment: false }
  }
}
