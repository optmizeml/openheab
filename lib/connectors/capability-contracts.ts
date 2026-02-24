/**
 * PHASE 6: Connector Framework & Reliability
 * 
 * Capability Contracts & Dry-Run Previews
 * 
 * Defines capability contracts for connectors and enables dry-run previews
 * before actual execution.
 */

import { ConnectorCapability, ConnectorProof } from './types'

export interface CapabilityContract {
  capabilityId: string
  connectorId: string
  action: string
  inputSchema: any // JSON Schema
  outputSchema: any // JSON Schema
  riskLevel: 'low' | 'medium' | 'high'
  requiresApproval: boolean
  rateLimit?: {
    requestsPerMinute: number
    requestsPerHour: number
    requestsPerDay: number
  }
  idempotent: boolean
  reversible: boolean
  estimatedDuration?: number // milliseconds
}

export interface DryRunPreview {
  contract: CapabilityContract
  input: any
  preview: {
    action: string
    payload: any
    expectedOutput?: any
    riskAssessment: {
      level: 'low' | 'medium' | 'high'
      reasons: string[]
    }
    estimatedDuration?: number
    requiresApproval: boolean
  }
  proofPreview?: {
    actionId: string
    timestamp: string
    action: string
    payload: any
    expectedResult: any
  }
}

/**
 * Generate dry-run preview for a capability
 */
export async function generateDryRunPreview(
  capability: ConnectorCapability,
  input: any,
  connectorId: string
): Promise<DryRunPreview> {
  const contract: CapabilityContract = {
    capabilityId: capability.id,
    connectorId,
    action: capability.name,
    inputSchema: capability.inputSchema,
    outputSchema: capability.outputSchema,
    riskLevel: capability.riskLevel,
    requiresApproval: capability.requiresApproval,
    idempotent: false, // Would be determined by capability
    reversible: false, // Would be determined by capability
  }

  // Validate input against schema
  const validationResult = validateInput(input, capability.inputSchema)
  if (!validationResult.valid) {
    throw new Error(`Input validation failed: ${validationResult.errors.join(', ')}`)
  }

  // Generate preview
  const preview: DryRunPreview['preview'] = {
    action: capability.name,
    payload: input,
    riskAssessment: {
      level: capability.riskLevel,
      reasons: getRiskReasons(capability, input),
    },
    requiresApproval: capability.requiresApproval,
  }

  // Generate proof preview
  const proofPreview: DryRunPreview['proofPreview'] = {
    actionId: `preview_${Date.now()}`,
    timestamp: new Date().toISOString(),
    action: capability.name,
    payload: input,
    expectedResult: generateExpectedOutput(capability, input),
  }

  return {
    contract,
    input,
    preview,
    proofPreview,
  }
}

/**
 * Validate input against schema
 */
function validateInput(input: any, schema: any): { valid: boolean; errors: string[] } {
  // Simplified validation - would use a proper JSON Schema validator in production
  const errors: string[] = []

  if (!schema || !schema.properties) {
    return { valid: true, errors: [] } // No schema to validate against
  }

  // Check required fields
  if (schema.required) {
    for (const field of schema.required) {
      if (input[field] === undefined || input[field] === null) {
        errors.push(`Missing required field: ${field}`)
      }
    }
  }

  // Check field types
  for (const [field, value] of Object.entries(input)) {
    const fieldSchema = schema.properties[field]
    if (fieldSchema) {
      if (fieldSchema.type === 'string' && typeof value !== 'string') {
        errors.push(`Field ${field} must be a string`)
      } else if (fieldSchema.type === 'number' && typeof value !== 'number') {
        errors.push(`Field ${field} must be a number`)
      } else if (fieldSchema.type === 'boolean' && typeof value !== 'boolean') {
        errors.push(`Field ${field} must be a boolean`)
      } else if (fieldSchema.type === 'array' && !Array.isArray(value)) {
        errors.push(`Field ${field} must be an array`)
      } else if (fieldSchema.type === 'object' && typeof value !== 'object') {
        errors.push(`Field ${field} must be an object`)
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}

/**
 * Get risk reasons for a capability and input
 */
function getRiskReasons(capability: ConnectorCapability, input: any): string[] {
  const reasons: string[] = []

  // High-risk actions
  if (capability.riskLevel === 'high') {
    reasons.push('High-risk action that may have significant consequences')
  }

  // Irreversible actions
  if (capability.name.includes('delete') || capability.name.includes('remove')) {
    reasons.push('This action is irreversible')
  }

  // Bulk actions
  if (input.count && input.count > 10) {
    reasons.push(`Bulk action affecting ${input.count} items`)
  }

  // Financial actions
  if (capability.name.includes('payment') || capability.name.includes('billing')) {
    reasons.push('Financial action requires extra caution')
  }

  // External communication
  if (capability.name.includes('send') || capability.name.includes('email') || capability.name.includes('message')) {
    reasons.push('External communication that will be visible to recipients')
  }

  return reasons.length > 0 ? reasons : ['Low-risk action']
}

/**
 * Generate expected output based on capability and input
 */
function generateExpectedOutput(capability: ConnectorCapability, input: any): any {
  // Generate a mock expected output based on the capability
  // This would be more sophisticated in production

  if (capability.outputSchema && capability.outputSchema.properties) {
    const output: any = {}
    for (const [field, schema] of Object.entries(capability.outputSchema.properties)) {
      const fieldSchema = schema as any
      if (fieldSchema.type === 'string') {
        output[field] = `Expected ${field} value`
      } else if (fieldSchema.type === 'number') {
        output[field] = 0
      } else if (fieldSchema.type === 'boolean') {
        output[field] = true
      } else if (fieldSchema.type === 'array') {
        output[field] = []
      } else if (fieldSchema.type === 'object') {
        output[field] = {}
      }
    }
    return output
  }

  return {
    success: true,
    message: 'Action would be executed successfully',
  }
}

/**
 * Compare dry-run preview with actual result
 */
export function comparePreviewWithResult(
  preview: DryRunPreview,
  actualResult: any,
  actualProof?: ConnectorProof
): {
  matches: boolean
  differences: Array<{ field: string; expected: any; actual: any }>
} {
  const differences: Array<{ field: string; expected: any; actual: any }> = []

  if (!preview.proofPreview) {
    return { matches: true, differences: [] }
  }

  const expected = preview.proofPreview.expectedResult
  const actual = actualResult

  // Compare top-level fields
  if (typeof expected === 'object' && typeof actual === 'object') {
    for (const [field, expectedValue] of Object.entries(expected)) {
      if (actual[field] !== undefined && actual[field] !== expectedValue) {
        differences.push({
          field,
          expected: expectedValue,
          actual: actual[field],
        })
      }
    }
  } else if (expected !== actual) {
    differences.push({
      field: 'result',
      expected,
      actual,
    })
  }

  return {
    matches: differences.length === 0,
    differences,
  }
}
