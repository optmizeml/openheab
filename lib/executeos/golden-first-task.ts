/**
 * PHASE G: Onboarding & First-Time Magic
 * 
 * Golden First Task:
 * - Auto-suggested task for new users
 * - Executes safely or simulates
 * - Produces immediate proof
 * - Generates shareable receipt
 * - Teaches how to talk to the system
 * 
 * Must work in under 60 seconds.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { runConversationTurn } from './conversation-handler'
import { generateProofSummary } from './proof-engine'

export interface GoldenFirstTask {
  id: string
  title: string
  description: string
  prompt: string
  expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  proofType: 'simulated' | 'real'
  teachingPoints: string[]
  // PHASE 4: WOW moment guarantees
  estimatedTimeSeconds?: number
  guaranteedWin?: boolean
}

/**
 * Get golden first task for new user
 */
export async function getGoldenFirstTask(userId: string): Promise<GoldenFirstTask | null> {
  const supabase = await createClient()

  try {
    // Check if user has completed first task
    const { data: completed } = await supabase
      .from('user_onboarding')
      .select('completed_first_task')
      .eq('user_id', userId)
      .single()

    if (completed?.completed_first_task) {
      return null // Already completed
    }

    // PHASE 4: Select appropriate first task - prioritize content tasks for instant WOW
    // Content tasks complete in <30 seconds and provide immediate value
    return {
      id: 'golden_first_task_1',
      title: 'Write Your First Sales Script',
      description: 'I\'ll help you create a sales script for your product or service.',
      prompt: 'Write me a sales script for my product',
      expectedMode: 'THINK',
      proofType: 'simulated',
      teachingPoints: [
        'I can help you write content, scripts, and plans',
        'THINK mode means I\'ll generate content without executing anything',
        'You can ask me to rewrite, improve, or customize anything',
        'When you\'re ready, you can ask me to execute actions like sending emails or scheduling meetings',
      ],
      // PHASE 4: Guarantee WOW moment in 30 seconds
      estimatedTimeSeconds: 30,
      guaranteedWin: true, // This task always succeeds
    }
  } catch (error) {
    console.warn('Failed to get golden first task:', error)
    return null
  }
}

/**
 * Execute golden first task
 */
export async function executeGoldenFirstTask(
  userId: string,
  task: GoldenFirstTask,
  userInput?: string
): Promise<{
  success: boolean
  result?: any
  proof?: any
  receipt?: string
  teachingMessage?: string
}> {
  const startTime = Date.now()

  try {
    // Use user input if provided, otherwise use task prompt
    const prompt = userInput || task.prompt

    // Run conversation turn (simulated execution)
    const result = await runConversationTurn({
      message: prompt,
      executionEnabled: false, // Safe simulation for first task
      userId,
    })

    // Generate proof (simulated)
    const proof = {
      type: 'simulated',
      taskId: task.id,
      mode: result.mode,
      timestamp: new Date().toISOString(),
      duration: Date.now() - startTime,
    }

    // Generate shareable receipt
    const receipt = await generateShareableReceipt(task, result, proof)

    // Generate teaching message
    const teachingMessage = generateTeachingMessage(task, result)

    // Mark as completed
    await markFirstTaskCompleted(userId)

    return {
      success: true,
      result,
      proof,
      receipt,
      teachingMessage,
    }
  } catch (error: any) {
    return {
      success: false,
      result: { error: error.message },
    }
  }
}

/**
 * Generate shareable receipt
 */
async function generateShareableReceipt(
  task: GoldenFirstTask,
  result: any,
  proof: any
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Create a shareable receipt for this first task completion:

Task: ${task.title}
Mode: ${result.mode}
Duration: ${proof.duration}ms
${result.response?.content ? `Content Preview: ${result.response.content.substring(0, 200)}...` : ''}

Create a friendly, shareable receipt that celebrates the user's first task completion.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a receipt generator. Create friendly, celebratory receipts.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 300,
    })

    return response.choices[0]?.message?.content || 'Task completed! 🎉'
  } catch (error) {
    return 'Task completed! 🎉'
  }
}

/**
 * Generate teaching message
 */
function generateTeachingMessage(task: GoldenFirstTask, result: any): string {
  let message = `🎉 **Great job!** You just completed your first task with ExecuteOS.\n\n`

  message += `**What happened:**\n`
  message += `- I analyzed your request and chose ${result.mode} mode\n`
  message += `- ${task.description}\n\n`

  message += `**What you learned:**\n`
  task.teachingPoints.forEach((point, i) => {
    message += `${i + 1}. ${point}\n`
  })
  message += `\n`

  message += `**Next steps:**\n`
  message += `- Try asking me to plan something: "Plan an outreach campaign"\n`
  message += `- Try asking me to execute: "Send an email to..."\n`
  message += `- Ask me anything - I'm here to help!\n`

  return message
}

/**
 * Mark first task as completed
 */
async function markFirstTaskCompleted(userId: string): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('user_onboarding').upsert({
      user_id: userId,
      completed_first_task: true,
      first_task_completed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id',
    })
  } catch (error) {
    console.warn('Failed to mark first task completed:', error)
  }
}
