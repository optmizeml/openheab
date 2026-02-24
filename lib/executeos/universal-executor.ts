/**
 * Universal Executor - "Do Everything" Execution Ladder
 * 
 * Ensures EVERY request has a completion path:
 * 1. Native action (API connector)
 * 2. Browser operator (authenticated session)
 * 3. Assisted (user performs steps w/ checklists + copy packets)
 * 4. Delegated (webhooks / API spec / Zapier / Make)
 * 5. Cognitive (answer + deliverables)
 * 
 * NON-NEGOTIABLE: No dead ends. Always find a path.
 */

import { resolveAction, type ActionIntent, type ResolutionResult } from './action-map/resolver'
import { checkPermission } from './permissions/engine'
import { getDefaultIdentity, getConnectedAccountByProvider } from './identity/vault'
import { storeExecutionProof, generateProofBundle } from './proofs/bundles'
import { createClient } from '@/lib/supabase/server'

export type ExecutionPath = 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'

export interface ExecutionContext {
  userId: string
  identityId: string
  threadId?: string
  taskId?: string
  runId?: string
}

export interface ExecutionStep {
  id: string
  action: string
  provider: string
  params: Record<string, any>
  path: ExecutionPath
  status: 'pending' | 'executing' | 'completed' | 'failed' | 'skipped'
  result?: any
  proof?: any
  error?: string
  retries: number
  requiresApproval?: boolean
  approved?: boolean
}

export interface ExecutionPlan {
  id: string
  objective: string
  constraints: Record<string, any>
  steps: ExecutionStep[]
  riskLevel: 'low' | 'medium' | 'high'
  estimatedDuration?: number
  requiresApproval: boolean
  createdAt: string
}

export interface ExecutionResult {
  success: boolean
  planId: string
  stepsCompleted: number
  stepsTotal: number
  proofs: Array<{ stepId: string; proof: any }>
  errors: Array<{ stepId: string; error: string }>
  followThrough?: {
    checkInAt?: string
    verificationRequired?: boolean
    nextSteps?: string[]
  }
}

/**
 * Universal Executor Pipeline
 * 
 * 1. Understand: parse objective, constraints, accounts involved, required inputs
 * 2. Decide: choose best execution path (native vs browser vs assisted vs delegated)
 * 3. Plan: step plan with risk + approvals per step
 * 4. Execute: run steps with idempotency + proof capture
 * 5. Verify: confirm success + attach proof bundle
 * 6. Follow-through: if user-verifiable, schedule check-in until done
 */
export class UniversalExecutor {
  private context: ExecutionContext

  constructor(context: ExecutionContext) {
    this.context = context
  }

  /**
   * Step 1: Understand - Parse objective and constraints
   */
  async understand(
    objective: string,
    constraints?: Record<string, any>
  ): Promise<{
    parsedObjective: string
    requiredInputs: string[]
    accountsInvolved: string[]
    riskFactors: string[]
  }> {
    // Parse objective to extract:
    // - Required inputs (recipients, dates, amounts, etc.)
    // - Accounts involved (which providers/services)
    // - Risk factors (payments, irreversible actions, etc.)

    const requiredInputs: string[] = []
    const accountsInvolved: string[] = []
    const riskFactors: string[] = []

    // Extract email addresses
    const emailPattern = /[\w.-]+@[\w.-]+/g
    const emails = objective.match(emailPattern) || []
    if (emails.length > 0) {
      requiredInputs.push(...emails.map(e => `recipient: ${e}`))
      accountsInvolved.push('gmail', 'email')
    }

    // Extract URLs
    const urlPattern = /https?:\/\/[^\s]+/g
    const urls = objective.match(urlPattern) || []
    if (urls.length > 0) {
      accountsInvolved.push('browser')
    }

    // Extract dates/times
    const datePattern = /\b(\d{1,2}\/\d{1,2}\/\d{4}|\d{4}-\d{2}-\d{2}|tomorrow|next week|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/gi
    const dates = objective.match(datePattern) || []
    if (dates.length > 0) {
      requiredInputs.push(...dates.map(d => `date: ${d}`))
      accountsInvolved.push('calendar')
    }

    // Detect risk factors
    if (/\b(pay|purchase|buy|spend|charge|cost|price|amount|money|dollar|€|£|¥)\b/i.test(objective)) {
      riskFactors.push('payment')
    }
    if (/\b(delete|remove|cancel|terminate|close|shut down)\b/i.test(objective)) {
      riskFactors.push('irreversible')
    }
    if (/\b(submit|apply|send|post|publish)\b/i.test(objective)) {
      riskFactors.push('external_action')
    }

    return {
      parsedObjective: objective,
      requiredInputs,
      accountsInvolved: [...new Set(accountsInvolved)],
      riskFactors,
    }
  }

  /**
   * Step 2: Decide - Choose best execution path
   */
  async decide(
    actionIntent: ActionIntent
  ): Promise<ResolutionResult> {
    // Use action resolver to determine execution path
    const resolution = await resolveAction(
      actionIntent,
      this.context.identityId
    )

    return resolution
  }

  /**
   * Step 3: Plan - Create execution plan with risk assessment
   */
  async plan(
    objective: string,
    actionIntents: ActionIntent[],
    constraints?: Record<string, any>
  ): Promise<ExecutionPlan> {
    const understanding = await this.understand(objective, constraints)

    const steps: ExecutionStep[] = []
    let requiresApproval = false
    let riskLevel: 'low' | 'medium' | 'high' = 'low'

    for (const intent of actionIntents) {
      const resolution = await this.decide(intent)

      // Check permissions
      const permissionCheck = await checkPermission(
        this.context.identityId,
        intent.provider,
        resolution.path === 'native' ? 'SEND' : 'SUBMIT',
        {
          service: intent.provider,
          task: this.context.taskId,
        }
      )

      if (!permissionCheck.allowed) {
        // Skip step if permission denied
        steps.push({
          id: `step-${steps.length + 1}`,
          action: intent.action,
          provider: intent.provider,
          params: intent.params,
          path: 'cognitive', // Fallback to cognitive if no permission
          status: 'skipped',
          retries: 0,
          error: permissionCheck.reason,
        })
        continue
      }

      // Determine risk level
      if (understanding.riskFactors.includes('payment') || understanding.riskFactors.includes('irreversible')) {
        riskLevel = 'high'
        requiresApproval = true
      } else if (understanding.riskFactors.includes('external_action')) {
        riskLevel = 'medium'
        if (resolution.requiresApproval) {
          requiresApproval = true
        }
      }

      steps.push({
        id: `step-${steps.length + 1}`,
        action: intent.action,
        provider: intent.provider,
        params: intent.params,
        path: resolution.path,
        status: 'pending',
        retries: 0,
        requiresApproval: resolution.requiresApproval || requiresApproval,
      })
    }

    return {
      id: `plan-${Date.now()}`,
      objective,
      constraints: constraints || {},
      steps,
      riskLevel,
      requiresApproval,
      createdAt: new Date().toISOString(),
    }
  }

  /**
   * Step 4: Execute - Run steps with idempotency + proof capture
   */
  async execute(plan: ExecutionPlan): Promise<ExecutionResult> {
    const proofs: Array<{ stepId: string; proof: any }> = []
    const errors: Array<{ stepId: string; error: string }> = []
    let stepsCompleted = 0

    for (const step of plan.steps) {
      if (step.status === 'skipped') {
        continue
      }

      // Check if step requires approval
      if (step.requiresApproval && !step.approved) {
        // Skip step if not approved
        step.status = 'skipped'
        continue
      }

      try {
        step.status = 'executing'

        // Execute based on path
        let result: any
        let proof: any

        switch (step.path) {
          case 'native':
            result = await this.executeNative(step)
            break
          case 'browser':
            result = await this.executeBrowser(step)
            break
          case 'assisted':
            result = await this.executeAssisted(step)
            break
          case 'delegated':
            result = await this.executeDelegated(step)
            break
          case 'cognitive':
            result = await this.executeCognitive(step)
            break
        }

        // Generate proof bundle
        proof = generateProofBundle(step.provider, step.action, {
          id: result.id,
          link: result.link,
          screenshot: result.screenshot,
          receipt: result.receipt,
          metadata: result.metadata,
        })

        // Store proof
        await storeExecutionProof(
          this.context.identityId,
          step.provider,
          step.action,
          proof,
          { runId: this.context.runId }
        )

        step.status = 'completed'
        step.result = result
        step.proof = proof
        stepsCompleted++

        proofs.push({ stepId: step.id, proof })
      } catch (error: any) {
        step.status = 'failed'
        step.error = error.message
        errors.push({ stepId: step.id, error: error.message })

        // Retry logic (exponential backoff)
        if (step.retries < 3) {
          step.retries++
          // Retry after delay
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, step.retries) * 1000))
          // Retry step (simplified - in production, would re-queue)
        }
      }
    }

    return {
      success: errors.length === 0,
      planId: plan.id,
      stepsCompleted,
      stepsTotal: plan.steps.length,
      proofs,
      errors,
    }
  }

  /**
   * Execute via native connector
   */
  private async executeNative(step: ExecutionStep): Promise<any> {
    // Get connected account
    const account = await getConnectedAccountByProvider(this.context.identityId, step.provider)
    if (!account || account.status !== 'connected') {
      throw new Error(`No connected account for ${step.provider}`)
    }

    // Route to appropriate connector
    // This would call the actual connector implementation
    // For now, return mock result
    return {
      id: `native-${Date.now()}`,
      link: `https://${step.provider}.com/action/${Date.now()}`,
      receipt: { status: 'completed' },
    }
  }

  /**
   * Execute via browser operator
   */
  private async executeBrowser(step: ExecutionStep): Promise<any> {
    const supabase = await createClient()

    // Create browser task
    const { data: task, error } = await supabase
      .from('browser_tasks')
      .insert({
        identity_id: this.context.identityId,
        url: step.params.url || 'https://example.com',
        steps: step.params.steps || [],
        requires_approval: step.requiresApproval || false,
        idempotency_key: `browser-${step.id}-${Date.now()}`,
        status: step.requiresApproval ? 'awaiting_approval' : 'pending',
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create browser task: ${error.message}`)
    }

    // Wait for task completion (in production, would poll or use SSE)
    // For now, return task ID
    return {
      id: task.id,
      link: `/browser/tasks/${task.id}`,
      screenshot: null, // Would be populated by extension
      receipt: { taskId: task.id, status: task.status },
    }
  }

  /**
   * Execute via assisted mode (user performs steps)
   */
  private async executeAssisted(step: ExecutionStep): Promise<any> {
    // Generate checklist and copy packets
    const checklist = this.generateChecklist(step)
    const copyPackets = this.generateCopyPackets(step)

    return {
      id: `assisted-${Date.now()}`,
      checklist,
      copyPackets,
      receipt: { mode: 'assisted', completedBy: 'user' },
    }
  }

  /**
   * Execute via delegated mode (webhooks/API spec)
   */
  private async executeDelegated(step: ExecutionStep): Promise<any> {
    // Generate API spec or webhook payload
    const apiSpec = this.generateApiSpec(step)

    return {
      id: `delegated-${Date.now()}`,
      apiSpec,
      receipt: { mode: 'delegated', requiresExternalSetup: true },
    }
  }

  /**
   * Execute via cognitive mode (answer + deliverables)
   */
  private async executeCognitive(step: ExecutionStep): Promise<any> {
    // Generate answer and deliverables
    return {
      id: `cognitive-${Date.now()}`,
      answer: `I cannot execute "${step.action}" directly, but here's what you need to do...`,
      deliverables: [],
      receipt: { mode: 'cognitive' },
    }
  }

  /**
   * Step 5: Verify - Confirm success + attach proof bundle
   */
  async verify(executionResult: ExecutionResult): Promise<{
    verified: boolean
    verificationMethod: string
    proofBundle: any
  }> {
    // Verify each step's proof
    const verifiedProofs = executionResult.proofs.filter(p => p.proof.id || p.proof.link)

    return {
      verified: verifiedProofs.length === executionResult.stepsCompleted,
      verificationMethod: 'proof_bundle',
      proofBundle: {
        proofs: verifiedProofs,
        timestamp: new Date().toISOString(),
      },
    }
  }

  /**
   * Step 6: Follow-through - Schedule check-in if user-verifiable
   */
  async followThrough(
    executionResult: ExecutionResult,
    plan: ExecutionPlan
  ): Promise<{
    checkInAt?: string
    verificationRequired?: boolean
    nextSteps?: string[]
  }> {
    // Determine if follow-through is needed
    const needsVerification = plan.riskLevel === 'high' || executionResult.errors.length > 0

    if (needsVerification) {
      // Schedule check-in in 1 hour
      const checkInAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()

      return {
        checkInAt,
        verificationRequired: true,
        nextSteps: ['Verify action completed', 'Check for errors', 'Confirm receipt'],
      }
    }

    return {}
  }

  // Helper methods

  private generateChecklist(step: ExecutionStep): string[] {
    // Generate step-by-step checklist for user
    return [
      `1. Navigate to ${step.params.url || 'the website'}`,
      `2. ${step.action}`,
      `3. Verify completion`,
    ]
  }

  private generateCopyPackets(step: ExecutionStep): Record<string, string> {
    // Generate copy-paste packets for user
    return {
      url: step.params.url || '',
      data: JSON.stringify(step.params, null, 2),
    }
  }

  private generateApiSpec(step: ExecutionStep): any {
    // Generate API specification for external automation
    return {
      endpoint: `https://api.example.com/${step.action}`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: step.params,
    }
  }
}

/**
 * Main entry point for universal execution
 */
export async function executeUniversal(
  objective: string,
  context: ExecutionContext,
  constraints?: Record<string, any>
): Promise<ExecutionResult> {
  const executor = new UniversalExecutor(context)

  // Parse action intents from objective (simplified - would use LLM in production)
  const actionIntents: ActionIntent[] = [
    // This would be parsed from objective
    {
      action: 'form.submit',
      provider: 'browser',
      params: { url: 'https://example.com/form' },
    },
  ]

  // Plan
  const plan = await executor.plan(objective, actionIntents, constraints)

  // Execute
  const result = await executor.execute(plan)

  // Verify
  const verification = await executor.verify(result)

  // Follow-through
  const followThrough = await executor.followThrough(result, plan)

  return {
    ...result,
    followThrough,
  }
}
