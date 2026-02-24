/**
 * Playbook Engine
 * Maps user goals to executable strategies
 * INVISIBLE to users - internal execution engine
 */

// Playbook engine - no database types needed

export type PlaybookId = 
  | 'build_saas'
  | 'launch_landing_page'
  | 'create_business'
  | 'build_app'
  | 'get_clients'
  | 'generic'

export interface PlaybookStrategy {
  steps: string[]
  parallel?: boolean
  dependencies?: Record<string, string[]>
}

export interface Playbook {
  id: PlaybookId
  name: string
  description: string
  strategy: PlaybookStrategy
  required_integrations: string[]
}

export class PlaybookEngine {
  /**
   * Match a user goal to a playbook
   */
  static async matchPlaybook(goal: string): Promise<PlaybookId> {
    const normalized = goal.toLowerCase()

    // Match patterns
    if (normalized.match(/\b(build|create|make)\s+(a\s+)?(saas|software|app|application)\b/)) {
      return 'build_app'
    }
    if (normalized.match(/\b(build|create|launch)\s+(a\s+)?(landing\s+page|website|site)\b/)) {
      return 'launch_landing_page'
    }
    if (normalized.match(/\b(create|start|launch|build)\s+(a\s+)?(business|company|startup)\b/)) {
      return 'create_business'
    }
    if (normalized.match(/\b(get|find|acquire)\s+(clients|customers|users)\b/)) {
      return 'get_clients'
    }
    if (normalized.match(/\b(build|create)\s+(a\s+)?saas\b/)) {
      return 'build_saas'
    }

    // Default to generic playbook
    return 'generic'
  }

  /**
   * Get playbook strategy
   */
  static async getPlaybook(playbookId: PlaybookId, supabase: any): Promise<Playbook | null> {
    const { data, error } = await supabase
      .from('playbooks')
      .select('*')
      .eq('id', playbookId)
      .single()

    if (error || !data) {
      // Return default generic playbook
      return {
        id: 'generic',
        name: 'Generic Execution',
        description: 'Execute goal using general strategy',
        strategy: {
          steps: ['analyze', 'plan', 'execute', 'deliver'],
        },
        required_integrations: [],
      }
    }

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      strategy: data.strategy,
      required_integrations: data.required_integrations || [],
    }
  }

  /**
   * Execute a playbook step
   */
  static async executeStep(
    step: string,
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[]; nextSteps?: string[] }> {
    // Route to appropriate executor based on step type
    switch (step) {
      case 'code_scaffold':
      case 'generate_code':
        return await this.executeCodeScaffold(projectId, goal, context, supabase)
      
      case 'copy_generation':
      case 'generate_copy':
        return await this.executeCopyGeneration(projectId, goal, context, supabase)
      
      case 'market_research':
        return await this.executeMarketResearch(projectId, goal, context, supabase)
      
      case 'outreach_messages':
        return await this.executeOutreachGeneration(projectId, goal, context, supabase)
      
      default:
        // Generic step execution
        return await this.executeGenericStep(step, projectId, goal, context, supabase)
    }
  }

  private static async executeCodeScaffold(
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[] }> {
    const { CodeScaffoldExecutor } = await import('@/lib/executors/code-scaffold-executor')
    
    try {
      const scaffoldName = goal.split(' ').slice(0, 3).join('-').toLowerCase() || 'app'
      const { artifactPath, artifactUrl } = await CodeScaffoldExecutor.generateScaffold(
        projectId,
        context.userId || '',
        {
          projectType: 'web_app',
          name: scaffoldName,
          description: goal,
        }
      )

      // Create deliverable
      const { data: deliverable } = await supabase
        .from('deliverables')
        .insert({
          project_id: projectId,
          title: 'Code Scaffold',
          status: 'shipped',
          artifact_type: 'code',
          artifact_path: artifactPath,
          artifact_url: artifactUrl,
          explanation: `Generated complete app scaffold for: ${goal}`,
        })
        .select()
        .single()

      return {
        success: true,
        deliverables: [deliverable],
      }
    } catch (error) {
      console.error('Error generating code scaffold:', error)
      return {
        success: false,
        deliverables: [{
          title: 'Code Scaffold',
          status: 'needs_you',
          artifact_type: 'code',
          explanation: 'Failed to generate scaffold. Please try again or provide more details.',
        }],
      }
    }
  }

  private static async executeCopyGeneration(
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[] }> {
    const { DocumentGenerator } = await import('@/lib/executors/document-generator')
    
    try {
      const { artifactUrl, content } = await DocumentGenerator.generate(
        projectId,
        'Landing Page Copy',
        {
          type: 'copy',
          topic: goal,
          context,
        }
      )

      const { data: deliverable } = await supabase
        .from('deliverables')
        .insert({
          project_id: projectId,
          title: 'Landing Page Copy',
          status: 'shipped',
          artifact_type: 'document',
          artifact_url: artifactUrl,
          explanation: `Generated landing page copy for: ${goal}`,
        })
        .select()
        .single()

      return {
        success: true,
        deliverables: [deliverable],
      }
    } catch (error) {
      console.error('Error generating copy:', error)
      return {
        success: false,
        deliverables: [{
          title: 'Landing Page Copy',
          status: 'needs_you',
          artifact_type: 'document',
        }],
      }
    }
  }

  private static async executeMarketResearch(
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[] }> {
    const { DocumentGenerator } = await import('@/lib/executors/document-generator')
    
    try {
      const { artifactUrl } = await DocumentGenerator.generate(
        projectId,
        'Market Research',
        {
          type: 'research',
          topic: goal,
          context,
        }
      )

      const { data: deliverable } = await supabase
        .from('deliverables')
        .insert({
          project_id: projectId,
          title: 'Market Research',
          status: 'shipped',
          artifact_type: 'document',
          artifact_url: artifactUrl,
          explanation: `Market research for: ${goal}`,
        })
        .select()
        .single()

      return {
        success: true,
        deliverables: [deliverable],
      }
    } catch (error) {
      console.error('Error generating market research:', error)
      return {
        success: false,
        deliverables: [{
          title: 'Market Research',
          status: 'needs_you',
          artifact_type: 'document',
        }],
      }
    }
  }

  private static async executeOutreachGeneration(
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[] }> {
    return {
      success: true,
      deliverables: [{
        title: 'Outreach Messages',
        status: 'in_progress',
        artifact_type: 'message',
      }],
    }
  }

  private static async executeGenericStep(
    step: string,
    projectId: string,
    goal: string,
    context: Record<string, any>,
    supabase: any
  ): Promise<{ success: boolean; deliverables?: any[] }> {
    // Generic step handler
    return {
      success: true,
      deliverables: [{
        title: `Completed: ${step}`,
        status: 'in_progress',
        artifact_type: 'other',
      }],
    }
  }
}
