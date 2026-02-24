/**
 * Plan Verifier - Capability-Contract Planning
 * 
 * Verifies that execution plans are:
 * - Contract-driven (only uses registered capabilities)
 * - Deterministic (required inputs exist or requested)
 * - Safe (risk gating flags correct)
 * - Idempotent (idempotency keys defined for real actions)
 */

import { type PlanStep, type ExecutionPlan } from './planner'
import { resolveCapability } from './capability-resolution'
import { capabilityRegistry } from './capability-registry'
import { type RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { toCanonicalPlan } from './types/adapters'

export interface PlanVerificationResult {
  valid: boolean
  errors: string[]
  warnings: string[]
  missingInputs: string[]
  suggestions: string[]
}

/**
 * Verify execution plan against capability contracts
 */
export async function verifyPlan(
  plan: ExecutionPlan | ExecutionPlanCanonical,
  routerOutput?: RouterOutput | null,
  userId?: string
): Promise<PlanVerificationResult> {
  // Convert to canonical if needed (for backward compatibility)
  const canonicalPlan = 'steps' in plan && plan.steps.length > 0 && 'kind' in plan.steps[0]
    ? plan as ExecutionPlanCanonical
    : toCanonicalPlan(plan as ExecutionPlan)
  const errors: string[] = []
  const warnings: string[] = []
  const missingInputs: string[] = []
  const suggestions: string[] = []

  // PHASE 4: Ensure plan verifier doesn't block safe THINK/PREPARE outputs
  // If router says THINK/PREPARE, only block if plan tries to execute real actions
  const isThinkOrPrepare = routerOutput && (routerOutput.mode === 'THINK' || routerOutput.mode === 'PREPARE')
  
  // Check each step
  for (const step of canonicalPlan.steps) {
    // Extract capability IDs from step (canonical uses action.type)
    const capabilityIds = step.action?.type 
      ? [step.action.type] 
      : (step.title || step.description ? [step.title || step.description] : [])
    
    // 1. Verify step has valid capabilities (or resolve via CRE)
    for (const capabilityId of capabilityIds) {
      if (!capabilityId) continue
      
      const capability = capabilityRegistry.get(capabilityId)
      
      if (!capability) {
        // CRE: Resolve unknown capability instead of erroring
        try {
          const taskDescription = (step.description || step.title || capabilityId || 'unknown') as string
          const resolution = await resolveCapability(
            taskDescription,
            userId || 'anonymous'
          )
          
          // If resolved to non-native, suggest alternative
          if (resolution.method !== 'native') {
            suggestions.push(
              `Step ${step.id}: Capability "${capabilityId}" not found. ` +
              `Resolved to ${resolution.method}. Consider: ${resolution.method}`
            )
            
            // Note: Canonical steps don't have executionMode - it's determined by mode
            // The resolution method is informational only
          }
        } catch (error) {
          // If CRE fails, still allow but warn
          warnings.push(`Step ${step.id}: Unknown capability "${capabilityId}" - will attempt resolution`)
        }
        continue
      }

      // PHASE 4: Don't block THINK/PREPARE plans that only use content generation
      if (isThinkOrPrepare && capabilityId === 'content.generate') {
        // Content generation is always safe for THINK/PREPARE
        continue
      }

      // PHASE 4: Block THINK/PREPARE plans that try to execute real actions
      // Canonical steps use 'kind' instead of 'executionMode'
      // 'external_action' kind means real execution, 'cognitive' means content generation
      if (isThinkOrPrepare && step.kind === 'external_action' && capabilityId) {
        const isRealExecutionCapability = capabilityId.includes('email.send') || 
                                          capabilityId.includes('browser.submit') ||
                                          capabilityId.includes('calendar.create') ||
                                          capabilityId.includes('messaging.send') ||
                                          capabilityId.includes('sms.send')
        
        if (isRealExecutionCapability) {
          errors.push(`Step ${step.id}: Cannot execute "${capabilityId}" in ${routerOutput?.mode} mode. Use cognitive or research kind instead.`)
        }
      }

      // 2. Verify risk level matches capability
      if (step.risk && capability.riskLevel) {
        const stepRisk = step.risk
        const capabilityRisk = capability.riskLevel
        
        // Map to comparable levels
        const riskOrder: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 }
        const stepRiskNum = riskOrder[stepRisk] || 1
        const capabilityRiskNum = riskOrder[capabilityRisk] || 1
        
        if (stepRiskNum < capabilityRiskNum) {
          warnings.push(
            `Step ${step.id}: Risk level "${stepRisk}" is lower than capability "${capabilityId}" risk "${capabilityRisk}"`
          )
        }
      }

      // 3. Check if step requires real execution and has idempotency
      // Canonical steps: 'external_action' kind means real execution
      if (step.kind === 'external_action') {
        // Verify idempotency key can be generated
        // (We can't fully verify without actual input, but we can check the function exists)
        if (!capability.idempotencyKey) {
          warnings.push(
            `Step ${step.id}: Capability "${capabilityId}" does not define idempotency key (duplicate prevention may fail)`
          )
        }
      }

      // 4. Check required integrations
      if (capability.requires && capability.requires.length > 0) {
        const requiredIntegrations = capability.requires.map(r => r.provider)
        const stepIntegrations = step.integration ? [step.integration] : []
        const planIntegrations = canonicalPlan.requiredIntegrations || []
        const allStepIntegrations = [...stepIntegrations, ...planIntegrations]
        
        for (const required of requiredIntegrations) {
          if (!allStepIntegrations.includes(required)) {
            warnings.push(
              `Step ${step.id}: Capability "${capabilityId}" requires integration "${required}" but step doesn't list it`
            )
          }
        }
      }

      // 5. Check if inputs can be validated (basic check)
      // We can't fully validate without actual input, but we can check schema exists
      if (!capability.inputSchema) {
        errors.push(`Step ${step.id}: Capability "${capabilityId}" does not define input schema`)
      }
    }

    // 6. Verify dependencies
    if (step.dependencies && step.dependencies.length > 0) {
      const stepIds = canonicalPlan.steps.map(s => s.id)
      for (const dep of step.dependencies) {
        if (!stepIds.includes(dep)) {
          errors.push(`Step ${step.id}: Dependency "${dep}" does not exist in plan`)
        }
      }
    }

    // 7. Check for missing critical inputs (domain-specific)
    if (routerOutput) {
      // Convert canonical step to legacy format for detectDomainMissingInputs
      const legacyStep: PlanStep = {
        id: step.id,
        description: step.description || step.title || '',
        requiredCapabilities: step.action?.type ? [step.action.type] : [],
        executionMode: 'execute', // Default for verification purposes
      }
      const domain = routerOutput.domain || 'other'
      const domainMissing = detectDomainMissingInputs(legacyStep, domain)
      missingInputs.push(...domainMissing)
    }
  }

  // 8. Verify plan structure
  if (canonicalPlan.steps.length === 0) {
    errors.push('Plan has no steps')
  }

  // 9. Check for circular dependencies
  // Convert canonical steps to legacy format for detectCircularDependencies
  const legacySteps: PlanStep[] = canonicalPlan.steps.map(step => ({
    id: step.id,
    description: step.description || step.title || '',
    requiredCapabilities: step.action?.type ? [step.action.type] : [],
    executionMode: 'execute', // Default for verification purposes
    dependencies: step.dependencies,
  }))
  const circularDeps = detectCircularDependencies(legacySteps)
  if (circularDeps.length > 0) {
    errors.push(`Circular dependencies detected: ${circularDeps.join(', ')}`)
  }

  // 10. Verify execution mode matches router output
  if (routerOutput) {
    // Canonical steps: 'external_action' kind means real execution
    const hasRealExecution = canonicalPlan.steps.some(s => s.kind === 'external_action')
    
    if (routerOutput.mode !== 'EXECUTE' && hasRealExecution) {
      errors.push(
        `Plan contains real execution steps but router output mode is "${routerOutput.mode}" (execution not allowed)`
      )
    }
  }

  // Generate suggestions
  if (errors.length === 0 && warnings.length > 0) {
    suggestions.push('Plan has warnings but is valid. Review warnings before execution.')
  }

  if (missingInputs.length > 0) {
    suggestions.push(`Missing inputs detected. Consider asking user for: ${missingInputs.join(', ')}`)
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    missingInputs,
    suggestions,
  }
}

/**
 * Detect missing inputs based on domain
 */
function detectDomainMissingInputs(step: PlanStep, domain: string): string[] {
  const missing: string[] = []
  const stepDesc = step.description.toLowerCase()

  // Sales/client acquisition domain
  if (domain === 'sales' || domain === 'client_acquisition') {
    if (step.requiredCapabilities.includes('email.send')) {
      if (!stepDesc.includes('target') && !stepDesc.includes('audience') && !stepDesc.includes('recipient')) {
        missing.push('target_audience')
      }
      if (!stepDesc.includes('offer') && !stepDesc.includes('service') && !stepDesc.includes('product')) {
        missing.push('offer_details')
      }
    }
  }

  // Admin/scheduling domain
  if (domain === 'admin') {
    if (step.requiredCapabilities.includes('calendar.create_event')) {
      if (!stepDesc.includes('time') && !stepDesc.includes('when') && !stepDesc.includes('date')) {
        missing.push('time_window')
      }
    }
  }

  // Recruiting domain
  if (domain === 'recruiting') {
    if (step.requiredCapabilities.includes('browser.fillForm') || step.requiredCapabilities.includes('browser.submit')) {
      if (!stepDesc.includes('role') && !stepDesc.includes('position') && !stepDesc.includes('job')) {
        missing.push('job_criteria')
      }
    }
  }

  return missing
}

/**
 * Detect circular dependencies in plan steps
 */
function detectCircularDependencies(steps: PlanStep[]): string[] {
  const visited = new Set<string>()
  const recursionStack = new Set<string>()
  const circular: string[] = []

  function visit(stepId: string): void {
    if (recursionStack.has(stepId)) {
      circular.push(stepId)
      return
    }

    if (visited.has(stepId)) {
      return
    }

    visited.add(stepId)
    recursionStack.add(stepId)

    const step = steps.find(s => s.id === stepId)
    if (step && step.dependencies) {
      for (const dep of step.dependencies) {
        visit(dep)
      }
    }

    recursionStack.delete(stepId)
  }

  for (const step of steps) {
    if (!visited.has(step.id)) {
      visit(step.id)
    }
  }

  return circular
}

/**
 * Get rationale for why a step is blocked
 */
export function getBlockedStepRationale(
  step: PlanStep,
  capabilityId: string,
  canExecuteResult: any
): string {
  if (!canExecuteResult.allowed) {
    if (canExecuteResult.requiresIntegration) {
      return `Step blocked: Integration "${canExecuteResult.requiresIntegration}" is required but not connected`
    }
    if (canExecuteResult.requiresUpgrade) {
      return `Step blocked: Plan upgrade required (${canExecuteResult.planTier})`
    }
    if (canExecuteResult.capExceeded) {
      return `Step blocked: ${canExecuteResult.capExceeded.type} cap exceeded (${canExecuteResult.capExceeded.current}/${canExecuteResult.capExceeded.limit})`
    }
    return `Step blocked: ${canExecuteResult.reason || 'Cannot execute'}`
  }
  return ''
}
