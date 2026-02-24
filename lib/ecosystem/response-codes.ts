/**
 * ECOSYSTEM CONVERSION LAYER - Standard Response Codes
 * 
 * PHASE 4: Machine-readable operational codes
 */

export type ExecutionOSResponseCode = 
  | 'EOV-100' // Verified Fulfillment
  | 'EOV-200' // Verified Cancellation
  | 'EOV-300' // Verified Non-Occurrence
  | 'EOV-400' // Under Investigation
  | 'EOV-500' // Revoked

export interface ResponseCodeDetails {
  code: ExecutionOSResponseCode
  meaning: string
  description: string
  action: string
}

export const RESPONSE_CODES: Record<ExecutionOSResponseCode, ResponseCodeDetails> = {
  'EOV-100': {
    code: 'EOV-100',
    meaning: 'Verified Fulfillment',
    description: 'The attested action has been verified as successfully completed',
    action: 'Proceed with confidence - action verified',
  },
  'EOV-200': {
    code: 'EOV-200',
    meaning: 'Verified Cancellation',
    description: 'The attested cancellation has been verified',
    action: 'Proceed - cancellation verified',
  },
  'EOV-300': {
    code: 'EOV-300',
    meaning: 'Verified Non-Occurrence',
    description: 'Verified that the expected event did not occur',
    action: 'Proceed - non-occurrence verified',
  },
  'EOV-400': {
    code: 'EOV-400',
    meaning: 'Under Investigation',
    description: 'The attestation is being investigated or requires review',
    action: 'Review required before proceeding',
  },
  'EOV-500': {
    code: 'EOV-500',
    meaning: 'Revoked',
    description: 'The attestation has been revoked and should not be trusted',
    action: 'Do not proceed - attestation invalid',
  },
}

/**
 * Get response code details
 */
export function getResponseCodeDetails(code: ExecutionOSResponseCode): ResponseCodeDetails {
  return RESPONSE_CODES[code]
}

/**
 * Determine response code from attestation status
 */
export function getResponseCodeFromStatus(
  status: 'valid' | 'expired' | 'revoked',
  subjectType: string,
  outcome?: 'fulfillment' | 'cancellation' | 'non_occurrence'
): ExecutionOSResponseCode {
  if (status === 'revoked') {
    return 'EOV-500'
  }

  if (status === 'expired') {
    return 'EOV-400'
  }

  // Valid status
  if (outcome === 'cancellation') {
    return 'EOV-200'
  }
  if (outcome === 'non_occurrence') {
    return 'EOV-300'
  }

  return 'EOV-100' // Default: verified fulfillment
}
