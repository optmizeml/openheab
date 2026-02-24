/**
 * Reference: require trust tier + attestation (Okta access grant).
 * Gate mode: when X-ExecutionOS-Gate-Mode = true, enforce authorizeExecution + token propagation.
 */
import { ExecutionOSCounterpartyClient } from '../../src/executionosCounterpartyClient'

const client = new ExecutionOSCounterpartyClient({
  baseUrl: process.env.EXECUTIONOS_BASE_URL!,
  apiKey: process.env.EXECUTIONOS_API_KEY!,
  orgId: process.env.EXECUTIONOS_ORG_ID,
})

export async function requireTrustAndAttestation(
  subjectFingerprint: string,
  attestationId?: string,
  orgId?: string
) {
  if (attestationId) {
    const att = await client.verifyAttestation(attestationId)
    if (!att.valid) return { allowed: false, reason_code: 'EOV-INVALID_ATTESTATION' }
  }
  const { requirementState } = await client.getRequirementState({
    system: 'okta',
    workflow: 'access-grant',
    orgId,
  })
  if (client.shouldUseGateMode(requirementState)) {
    const { token } = await client.authorizeExecution({
      system: 'okta',
      workflow: 'access-grant',
      orgId,
      subjectType: 'account_status',
      subjectFingerprint,
      intendedAction: 'grant_access',
    })
    return { gateToken: token, mustSendHeader: true }
  }
  const result = await client.preCheck({
    externalSystem: 'okta',
    intendedAction: 'grant_access',
    subjectType: 'account_status',
    subjectFingerprint,
  })
  console.log('decision:', result.decision, 'reason_code:', result.reason_code)
  return result
}
