/**
 * Proof Requirement Enforcer
 * 
 * PHASE 2: Make proof system unskippable
 * Every external action MUST produce proof bundle
 */

export interface ProofRequirement {
  required: boolean
  proofType: 'id' | 'link' | 'screenshot' | 'timestamp' | 'hash'
  description: string
}

/**
 * Side-effect capabilities that MUST produce proof
 */
const PROOF_REQUIRED_CAPABILITIES = [
  'email.send',
  'browser.submit',
  'browser.fillForm',
  'calendar.create',
  'messaging.send',
  'sms.send',
  'slack.send',
  'notion.update',
  'sheets.write',
  'webhook.send',
]

/**
 * Check if capability requires proof
 */
export function requiresProof(capability: string): boolean {
  return PROOF_REQUIRED_CAPABILITIES.some(req => capability.includes(req))
}

/**
 * Get proof requirement for capability
 */
export function getProofRequirement(capability: string): ProofRequirement | null {
  if (!requiresProof(capability)) {
    return null
  }
  
  if (capability.includes('email.send')) {
    return {
      required: true,
      proofType: 'id',
      description: 'Gmail message ID or thread ID',
    }
  }
  
  if (capability.includes('calendar.create')) {
    return {
      required: true,
      proofType: 'id',
      description: 'Calendar event ID',
    }
  }
  
  if (capability.includes('browser.submit') || capability.includes('browser.fillForm')) {
    return {
      required: true,
      proofType: 'screenshot',
      description: 'Screenshot of submitted form or confirmation page',
    }
  }
  
  if (capability.includes('messaging.send') || capability.includes('slack.send')) {
    return {
      required: true,
      proofType: 'id',
      description: 'Message timestamp or thread ID',
    }
  }
  
  if (capability.includes('notion.update') || capability.includes('sheets.write')) {
    return {
      required: true,
      proofType: 'link',
      description: 'Link to updated page or spreadsheet',
    }
  }
  
  // Default proof requirement
  return {
    required: true,
    proofType: 'timestamp',
    description: 'Execution timestamp and result',
  }
}

/**
 * Validate proof for capability execution result
 */
export function validateProof(
  capability: string,
  result: any
): { valid: boolean; missing: string[]; proof?: any } {
  const requirement = getProofRequirement(capability)
  
  if (!requirement) {
    return { valid: true, missing: [] }
  }
  
  const missing: string[] = []
  let proof: any = null
  
  // Check for proof in result
  if (result.proof) {
    proof = result.proof
  } else if (result.messageId) {
    proof = { type: 'id', value: result.messageId }
  } else if (result.eventId) {
    proof = { type: 'id', value: result.eventId }
  } else if (result.link) {
    proof = { type: 'link', value: result.link }
  } else if (result.screenshot) {
    proof = { type: 'screenshot', value: result.screenshot }
  } else if (result.timestamp) {
    proof = { type: 'timestamp', value: result.timestamp }
  } else {
    missing.push(requirement.description)
  }
  
  return {
    valid: missing.length === 0,
    missing,
    proof: proof || undefined,
  }
}

/**
 * Generate proof anchor from execution result
 */
export function generateProofAnchor(
  capability: string,
  result: any
): {
  type: string
  value: string
  timestamp: string
  description: string
} | null {
  const validation = validateProof(capability, result)
  
  if (!validation.valid || !validation.proof) {
    return null
  }
  
  const proof = validation.proof
  
  return {
    type: proof.type || 'timestamp',
    value: proof.value || JSON.stringify(result),
    timestamp: new Date().toISOString(),
    description: `Proof for ${capability}`,
  }
}
