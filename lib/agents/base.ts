import { createServiceClient } from '@/lib/supabase/service'
import { generateWithIdentity, AgentPromptOptions } from '@/lib/openai'
import type { IdentityProfile, AgentAction } from '@/types/database'

export interface AgentContext {
  userId: string
  identity: IdentityProfile
}

export abstract class BaseAgent {
  protected supabase: ReturnType<typeof createServiceClient>
  protected context: AgentContext

  constructor(context: AgentContext) {
    this.supabase = createServiceClient()
    this.context = context
  }

  abstract getName(): string

  protected async logAction(
    actionType: string,
    explanation: string,
    inputData?: Record<string, any>,
    outputData?: Record<string, any>,
    resourceType?: string,
    resourceId?: string,
    status: 'completed' | 'pending_approval' | 'rejected' | 'error' = 'completed'
  ): Promise<void> {
    const { error } = await this.supabase
      .from('agent_actions')
      .insert({
        user_id: this.context.userId,
        agent_name: this.getName(),
        action_type: actionType,
        resource_type: resourceType,
        resource_id: resourceId,
        input_data: inputData || null,
        output_data: outputData || null,
        explanation,
        status,
      })

    if (error) {
      console.error(`Error logging action for ${this.getName()}:`, error)
    }
  }

  protected async getIdentityPromptOptions(task: string = ''): Promise<AgentPromptOptions> {
    return {
      userIdentity: {
        tone: this.context.identity.tone,
        communicationStyle: this.context.identity.communication_style || 'professional',
        priorities: this.context.identity.priorities,
        boundaries: this.context.identity.boundaries,
        rules: this.context.identity.rules,
      },
      task,
    }
  }

  protected async generateResponse(
    systemPrompt: string,
    userPrompt: string,
    context?: Record<string, any>
  ): Promise<string> {
    const promptOptions = await this.getIdentityPromptOptions()
    if (context) {
      promptOptions.context = context
    }
    return generateWithIdentity(promptOptions, systemPrompt, userPrompt)
  }
}
