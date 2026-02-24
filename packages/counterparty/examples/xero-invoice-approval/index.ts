/**
 * Reference: pre-check before pay (Xero-style invoice approval).
 * Gate mode: when X-ExecutionOS-Gate-Mode = true, call authorizeExecution and pass token (e.g. X-ExecutionOS-Authorization).
 */
import { ExecutionOSCounterpartyClient } from '../../src/executionosCounterpartyClient'
import { verifyExecutionOSWebhook } from '../../src/verifyWebhook'

const client = new ExecutionOSCounterpartyClient({
  baseUrl: process.env.EXECUTIONOS_BASE_URL!,
  apiKey: process.env.EXECUTIONOS_API_KEY!,
  webhookSecret: process.env.WEBHOOK_SECRET,
  orgId: process.env.EXECUTIONOS_ORG_ID,
})

export async function preCheckBeforePay(invoiceId: string, fingerprint: string, orgId?: string) {
  const { requirementState } = await client.getRequirementState({
    system: 'xero',
    workflow: 'invoice-approval',
    orgId,
  })
  if (client.shouldUseGateMode(requirementState)) {
    const { token } = await client.authorizeExecution({
      system: 'xero',
      workflow: 'invoice-approval',
      orgId,
      subjectType: 'invoice',
      subjectFingerprint: fingerprint,
      intendedAction: 'pay',
    })
    return { gateToken: token, mustSendHeader: true }
  }
  const result = await client.preCheck({
    externalSystem: 'xero',
    intendedAction: 'pay',
    subjectType: 'invoice',
    subjectFingerprint: fingerprint,
  })
  console.log('decision:', result.decision, 'reason_code:', result.reason_code)
  return result
}

export function handleWebhook(headers: Record<string, string | undefined>, rawBody: string) {
  const secret = process.env.WEBHOOK_SECRET!
  const verified = verifyExecutionOSWebhook(headers, rawBody, secret)
  if (!verified.valid) {
    throw new Error(`Webhook invalid: ${verified.error}`)
  }
  return JSON.parse(rawBody)
}
