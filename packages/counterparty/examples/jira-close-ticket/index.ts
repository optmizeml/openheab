/**
 * Reference: deny/review unless verified (Jira close ticket).
 * Gate mode: when X-ExecutionOS-Gate-Mode = true, enforce authorizeExecution + token propagation.
 */
import { ExecutionOSCounterpartyClient } from '../../src/executionosCounterpartyClient'
import { verifyExecutionOSWebhook } from '../../src/verifyWebhook'

const client = new ExecutionOSCounterpartyClient({
  baseUrl: process.env.EXECUTIONOS_BASE_URL!,
  apiKey: process.env.EXECUTIONOS_API_KEY!,
  orgId: process.env.EXECUTIONOS_ORG_ID,
})

export async function requireVerifiedToClose(
  ticketId: string,
  fingerprint: string,
  orgId?: string
): Promise<
  | { allowed: true; result: any; gateToken?: string }
  | { allowed: false; status: 202 | 403; reason_code: string }
> {
  const { requirementState } = await client.getRequirementState({
    system: 'jira',
    workflow: 'close-ticket',
    orgId,
  })
  if (client.shouldUseGateMode(requirementState)) {
    const { token } = await client.authorizeExecution({
      system: 'jira',
      workflow: 'close-ticket',
      orgId,
      subjectType: 'service_access',
      subjectFingerprint: fingerprint,
      intendedAction: 'close_ticket',
    })
    return { allowed: true, result: {}, gateToken: token }
  }
  const result = await client.check({
    intendedAction: 'close_ticket',
    subjectType: 'service_access',
    subjectFingerprint: fingerprint,
    externalSystem: 'jira',
  })
  console.log('decision:', result.decision, 'reason_code:', result.reason_code)
  if (result.decision === 'deny') return { allowed: false, status: 403, reason_code: result.reason_code }
  if (result.decision === 'review') return { allowed: false, status: 202, reason_code: result.reason_code }
  return { allowed: true, result }
}

export function handleWebhook(headers: Record<string, string | undefined>, rawBody: string) {
  const verified = verifyExecutionOSWebhook(headers, rawBody, process.env.WEBHOOK_SECRET!)
  if (!verified.valid) throw new Error(`Webhook invalid: ${verified.error}`)
  return JSON.parse(rawBody)
}
