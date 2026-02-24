import { BaseAgent } from './base'
import type { Task } from '@/types/database'

export class WorkAgent extends BaseAgent {
  getName(): string {
    return 'WorkAgent'
  }

  async extractTasksFromMessage(messageId: string, content: string): Promise<Array<Omit<Task, 'id' | 'user_id' | 'created_at' | 'updated_at'>>> {
    const systemPrompt = `Extract actionable tasks from messages. Each task should be:
- Clear and specific
- Have a priority (low, medium, high, urgent)
- Include a brief description

Return tasks as JSON array with: title, description, priority.`

    const userPrompt = `Extract tasks from this content:\n\n${content.substring(0, 2000)}\n\nReturn JSON array of tasks.`

    const response = await this.generateResponse(systemPrompt, userPrompt)
    
    try {
      // Try to parse JSON from response
      const jsonMatch = response.match(/\[[\s\S]*\]/)
      const tasks = jsonMatch ? JSON.parse(jsonMatch[0]) : []
      
      return tasks.map((task: any) => ({
        title: task.title || 'Untitled Task',
        description: task.description || null,
        source: 'email' as const,
        source_id: messageId,
        priority: (task.priority || 'medium') as 'low' | 'medium' | 'high' | 'urgent',
        status: 'pending' as const,
        requires_approval: true,
      }))
    } catch (error) {
      console.error('Failed to parse tasks from response:', error)
      return []
    }
  }

  async draftTaskOutput(task: Task): Promise<string> {
    const systemPrompt = `You are drafting work output on behalf of the user. This could be:
- A response to a request
- A status update
- A report or document

Match the user's tone and style. Be concise and actionable.`

    const userPrompt = `Draft output for this task:

Title: ${task.title}
Description: ${task.description || '(no description)'}
Priority: ${task.priority}

Generate the appropriate output (response, update, or draft).`

    const output = await this.generateResponse(systemPrompt, userPrompt)

    await this.supabase
      .from('tasks')
      .update({ agent_output: output })
      .eq('id', task.id)

    await this.logAction(
      'task_output_drafted',
      `Drafted output for task: ${task.title}`,
      { taskId: task.id },
      { output },
      'task',
      task.id
    )

    return output
  }
}
