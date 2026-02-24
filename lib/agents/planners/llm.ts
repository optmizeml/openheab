/**
 * LLM PLANNER ADAPTER (Optional, OFF by default)
 * 
 * This planner is disabled unless env LLM_PLANNER_ENABLED=1.
 * It must NOT send PII: only subject type, sanitized state labels, allowed action keys, and reference IDs.
 */

import type { Planner, PlannerInput, PlannerOutput, PlannerStep } from '../planner'

export class LLMPlanner implements Planner {
  name = 'llm'
  version = '1.0.0'

  async plan(input: PlannerInput): Promise<PlannerOutput> {
    // Check if LLM planner is enabled
    if (process.env.LLM_PLANNER_ENABLED !== '1') {
      throw new Error('LLM planner is disabled. Set LLM_PLANNER_ENABLED=1 to enable.')
    }

    // Sanitize input (remove PII)
    const sanitizedInput = this.sanitizeInput(input)

    // Call LLM (placeholder - implement actual LLM call)
    // TODO: Implement LLM call with sanitized input only
    // Must NOT send: emails, long numbers, currency, invoice ids, user text

    // For now, return empty plan (planner disabled)
    return {
      proposedSteps: [],
      confidence: 0.0,
      explanation: 'LLM planner not yet implemented',
      plannerName: this.name,
      plannerVersion: this.version,
    }
  }

  private sanitizeInput(input: PlannerInput): {
    subjectType: string
    stateLabel: string
    allowedActionKeys: string[]
    referenceIds: string[]
  } {
    // Extract only non-PII information
    const stateLabel = input.operationalState.state
    const allowedActionKeys = this.getAllowedActionKeys(input)
    const referenceIds: string[] = []

    // Extract reference IDs (execution_event_id, etc.) - these are safe
    if (input.operationalState.proof?.execution_event_id) {
      referenceIds.push(input.operationalState.proof.execution_event_id)
    }

    return {
      subjectType: input.subject.type,
      stateLabel,
      allowedActionKeys,
      referenceIds,
    }
  }

  private getAllowedActionKeys(input: PlannerInput): string[] {
    // Return allowed action keys based on scopes and planes
    // This is a simplified version - actual implementation would check scopes
    const commonActions = ['read', 'get', 'list', 'observe', 'notify']

    if (!input.nonDestructiveOnly) {
      commonActions.push('update', 'set', 'repair_drift')
    }

    return commonActions
  }
}
