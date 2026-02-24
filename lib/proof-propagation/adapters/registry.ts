/**
 * PROOF PROPAGATION ADAPTERS — Registry
 * 
 * Adapters for publishing proof references to external systems.
 */

import { createClient } from '@/lib/supabase/server'

export interface ProofAdapter {
  systemName: string
  supports(type: string): boolean
  publish(params: {
    organizationId: string
    target: {
      type: string
      fingerprint: string
      configRef?: string
    }
    publication: {
      type: 'comment' | 'field_update' | 'attachment' | 'message'
      renderedBody: string
      executionEventId: string
      verifyUrl: string
    }
    payload: Record<string, unknown> & { idempotency_key?: string }
  }): Promise<{
    status: 'sent' | 'skipped_idempotent' | 'failed'
    externalReceiptId?: string
    error?: string
  }>
}

/**
 * Jira Adapter
 */
export class JiraAdapter implements ProofAdapter {
  systemName = 'jira'

  supports(type: string): boolean {
    return type === 'ticket' || type === 'issue'
  }

  async publish(params: {
    organizationId: string
    target: { type: string; fingerprint: string; configRef?: string }
    publication: { type: 'comment' | 'field_update' | 'attachment' | 'message'; renderedBody: string; executionEventId: string; verifyUrl: string }
    payload: Record<string, unknown> & { idempotency_key?: string }
  }): Promise<{ status: 'sent' | 'skipped_idempotent' | 'failed'; externalReceiptId?: string; error?: string }> {
    // Check idempotency
    const supabase = await createClient()
    const { data: existing } = await supabase
      .from('proof_publications')
      .select('status, external_receipt_id')
      .eq('idempotency_key', (params.payload as any).idempotency_key || '')
      .maybeSingle()

    if (existing && existing.status === 'sent') {
      return {
        status: 'skipped_idempotent',
        externalReceiptId: existing.external_receipt_id || undefined,
      }
    }

    try {
      // For default publications, configRef is connection_id; load from org_connections
      let jiraUrl: string | undefined
      let jiraToken: string | undefined
      const issueKey = params.target.fingerprint

      if (params.target.configRef) {
        // Try loading from org_connection (default publication)
        const { data: connection } = await supabase
          .from('org_connections')
          .select('metadata')
          .eq('id', params.target.configRef)
          .eq('system_name', 'jira')
          .eq('status', 'active')
          .maybeSingle()

        if (connection) {
          const metadata = (connection.metadata || {}) as Record<string, unknown>
          jiraUrl = metadata.base_url as string | undefined
          // Load token from connection_secrets
          const { getConnectorSecret } = await import('@/lib/execution-connectors/secrets')
          const { data: connRow } = await supabase
            .from('org_connections')
            .select('organization_id, id')
            .eq('id', params.target.configRef)
            .single()
          if (connRow) {
            const secretData = await getConnectorSecret(params.target.configRef, {
              organizationId: connRow.organization_id,
              systemName: 'jira',
              connectionId: params.target.configRef,
            })
            if (secretData) {
              const secrets = JSON.parse(secretData)
              jiraToken = secrets.accessToken
            }
          }
        }
      }

      // Fallback to env vars
      if (!jiraUrl) jiraUrl = process.env.JIRA_URL || process.env.JIRA_BASE_URL
      if (!jiraToken) jiraToken = process.env.JIRA_API_TOKEN

      if (!jiraUrl || !jiraToken || !issueKey) {
        return {
          status: 'failed',
          error: 'Jira configuration missing',
        }
      }

      // Use closure block if present, otherwise use rendered body + receipt hash + APN line
      const closureBlock = (params.payload as any).data?.closure_block
      let commentBody: string
      
      if (closureBlock) {
        // Closure block includes everything (statement, action, references, receipt hash, APN)
        commentBody = closureBlock
      } else {
        // Fallback to existing behavior
        commentBody = params.publication.renderedBody
        const receiptHash = (params.payload as any).data?.receipt_hash
        if (receiptHash) {
          commentBody += `\n\nReceipt hash: ${receiptHash}`
        }
        const apnLine = (params.payload as any).data?.apn_line
        if (apnLine) {
          commentBody += `\n\n${apnLine}`
        }
      }

      // Publish as comment or custom field
      if (params.publication.type === 'comment') {
        const response = await fetch(`${jiraUrl}/rest/api/3/issue/${issueKey}/comment`, {
          method: 'POST',
          headers: {
            'Authorization': `Basic ${Buffer.from(`${process.env.JIRA_EMAIL || ''}:${jiraToken}`).toString('base64')}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({
            body: {
              type: 'doc',
              version: 1,
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: commentBody,
                    },
                  ],
                },
              ],
            },
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          return {
            status: 'failed',
            error: `Jira API error: ${response.status} ${errorText}`,
          }
        }

        const result = await response.json()
        return {
          status: 'sent',
          externalReceiptId: result.id,
        }
      } else if (params.publication.type === 'field_update') {
        // Update custom field if configured
        const customFieldId = process.env.JIRA_EXECUTION_EVENT_FIELD_ID
        if (!customFieldId) {
          return {
            status: 'failed',
            error: 'Jira custom field not configured',
          }
        }

        const response = await fetch(`${jiraUrl}/rest/api/3/issue/${issueKey}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Basic ${Buffer.from(`${process.env.JIRA_EMAIL || ''}:${jiraToken}`).toString('base64')}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              [customFieldId]: params.publication.executionEventId,
            },
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          return {
            status: 'failed',
            error: `Jira API error: ${response.status} ${errorText}`,
          }
        }

        return {
          status: 'sent',
          externalReceiptId: issueKey,
        }
      }

      return {
        status: 'failed',
        error: `Unsupported publication type: ${params.publication.type}`,
      }
    } catch (error: any) {
      return {
        status: 'failed',
        error: error.message || 'Jira adapter error',
      }
    }
  }
}

/**
 * Zendesk Adapter
 */
export class ZendeskAdapter implements ProofAdapter {
  systemName = 'zendesk'

  supports(type: string): boolean {
    return type === 'ticket'
  }

  async publish(params: {
    organizationId: string
    target: { type: string; fingerprint: string; configRef?: string }
    publication: { type: 'comment' | 'field_update' | 'attachment' | 'message'; renderedBody: string; executionEventId: string; verifyUrl: string }
    payload: Record<string, unknown> & { idempotency_key?: string }
  }): Promise<{ status: 'sent' | 'skipped_idempotent' | 'failed'; externalReceiptId?: string; error?: string }> {
    // Check idempotency
    const supabase = await createClient()
    const { data: existing } = await supabase
      .from('proof_publications')
      .select('status, external_receipt_id')
      .eq('idempotency_key', (params.payload as any).idempotency_key || '')
      .maybeSingle()

    if (existing && existing.status === 'sent') {
      return {
        status: 'skipped_idempotent',
        externalReceiptId: existing.external_receipt_id || undefined,
      }
    }

    try {
      let zendeskUrl: string | undefined
      let zendeskEmail: string | undefined
      let zendeskToken: string | undefined
      const ticketId = params.target.fingerprint

      if (params.target.configRef) {
        const { data: connection } = await supabase
          .from('org_connections')
          .select('metadata')
          .eq('id', params.target.configRef)
          .eq('system_name', 'zendesk')
          .eq('status', 'active')
          .maybeSingle()

        if (connection) {
          const metadata = (connection.metadata || {}) as Record<string, unknown>
          zendeskUrl = metadata.base_url as string | undefined
          const { getConnectorSecret } = await import('@/lib/execution-connectors/secrets')
          const { data: connRow } = await supabase
            .from('org_connections')
            .select('organization_id, id')
            .eq('id', params.target.configRef)
            .single()
          if (connRow) {
            const secretData = await getConnectorSecret(params.target.configRef, {
              organizationId: connRow.organization_id,
              systemName: 'zendesk',
              connectionId: params.target.configRef,
            })
            if (secretData) {
              const secrets = JSON.parse(secretData)
              zendeskToken = secrets.accessToken
            }
          }
        }
      }

      if (!zendeskUrl) zendeskUrl = process.env.ZENDESK_URL || process.env.ZENDESK_BASE_URL
      if (!zendeskEmail) zendeskEmail = process.env.ZENDESK_EMAIL
      if (!zendeskToken) zendeskToken = process.env.ZENDESK_API_TOKEN

      if (!zendeskUrl || !zendeskEmail || !zendeskToken || !ticketId) {
        return {
          status: 'failed',
          error: 'Zendesk configuration missing',
        }
      }

      // Use closure block if present, otherwise use rendered body + APN line
      const closureBlock = (params.payload as any).data?.closure_block
      let commentBody: string
      
      if (closureBlock) {
        // Closure block includes everything (statement, action, references, receipt hash, APN)
        commentBody = closureBlock
      } else {
        // Fallback to existing behavior
        commentBody = params.publication.renderedBody
        const apnLine = (params.payload as any).data?.apn_line
        if (apnLine) {
          commentBody += `\n\n${apnLine}`
        }
      }

      // Add internal note
      const response = await fetch(`${zendeskUrl}/api/v2/tickets/${ticketId}.json`, {
        method: 'PUT',
        headers: {
          'Authorization': `Basic ${Buffer.from(`${zendeskEmail}/token:${zendeskToken}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ticket: {
            comment: {
              body: commentBody,
              public: false, // Internal note
            },
          },
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        return {
          status: 'failed',
          error: `Zendesk API error: ${response.status} ${errorText}`,
        }
      }

      const result = await response.json()
      return {
        status: 'sent',
        externalReceiptId: result.ticket?.id?.toString(),
      }
    } catch (error: any) {
      return {
        status: 'failed',
        error: error.message || 'Zendesk adapter error',
      }
    }
  }
}

/**
 * Slack Adapter
 */
export class SlackAdapter implements ProofAdapter {
  systemName = 'slack'

  supports(type: string): boolean {
    return type === 'message' || type === 'channel'
  }

  async publish(params: {
    organizationId: string
    target: { type: string; fingerprint: string; configRef?: string }
    publication: { type: 'comment' | 'field_update' | 'attachment' | 'message'; renderedBody: string; executionEventId: string; verifyUrl: string }
    payload: Record<string, unknown> & { idempotency_key?: string }
  }): Promise<{ status: 'sent' | 'skipped_idempotent' | 'failed'; externalReceiptId?: string; error?: string }> {
    // Check idempotency
    const supabase = await createClient()
    const { data: existing } = await supabase
      .from('proof_publications')
      .select('status, external_receipt_id')
      .eq('idempotency_key', (params.payload as any).idempotency_key || '')
      .maybeSingle()

    if (existing && existing.status === 'sent') {
      return {
        status: 'skipped_idempotent',
        externalReceiptId: existing.external_receipt_id || undefined,
      }
    }

    try {
      let slackToken: string | undefined
      const channelId = params.target.fingerprint

      if (params.target.configRef) {
        // Load from org_connection (default publication)
        const { getConnectorSecret } = await import('@/lib/execution-connectors/secrets')
        const { data: connRow } = await supabase
          .from('org_connections')
          .select('organization_id, id')
          .eq('id', params.target.configRef)
          .eq('system_name', 'slack')
          .eq('status', 'active')
          .single()
        if (connRow) {
          const secretData = await getConnectorSecret(params.target.configRef, {
            organizationId: connRow.organization_id,
            systemName: 'slack',
            connectionId: params.target.configRef,
          })
          if (secretData) {
            const secrets = JSON.parse(secretData)
            slackToken = secrets.accessToken
          }
        }
      }

      // Fallback to env (webhook)
      const slackWebhookUrl = process.env.SLACK_WEBHOOK_URL

      if (!slackToken && !slackWebhookUrl) {
        return {
          status: 'failed',
          error: 'Slack configuration missing',
        }
      }

      // Use closure block if present, otherwise use rendered body + APN line
      const closureBlock = (params.payload as any).data?.closure_block
      let messageText: string
      
      if (closureBlock) {
        // Closure block includes everything (statement, action, references, receipt hash, APN)
        messageText = closureBlock
      } else {
        // Fallback to existing behavior
        messageText = params.publication.renderedBody
        const apnLine = (params.payload as any).data?.apn_line
        if (apnLine) {
          messageText += `\n\n${apnLine}`
        }
      }

      // Post message via OAuth API or webhook
      let response: Response
      let externalReceiptId: string | undefined

      if (slackToken) {
        // Use OAuth API (chat.postMessage)
        response = await fetch('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${slackToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            channel: channelId,
            text: messageText,
            unfurl_links: true,
          }),
        })
        const result = await response.json()
        if (!result.ok) {
          return {
            status: 'failed',
            error: `Slack API error: ${result.error || response.status}`,
          }
        }
        externalReceiptId = result.ts
      } else if (slackWebhookUrl) {
        // Use webhook (legacy)
        response = await fetch(slackWebhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            channel: channelId,
            text: messageText,
            unfurl_links: true,
          }),
        })
        if (!response.ok) {
          const errorText = await response.text()
          return {
            status: 'failed',
            error: `Slack webhook error: ${response.status} ${errorText}`,
          }
        }
        externalReceiptId = 'slack-msg-' + Date.now()
      } else {
        return {
          status: 'failed',
          error: 'Slack configuration missing',
        }
      }

      return {
        status: 'sent',
        externalReceiptId,
      }
    } catch (error: any) {
      return {
        status: 'failed',
        error: error.message || 'Slack adapter error',
      }
    }
  }
}

/**
 * Adapter Registry
 */
const adapters: ProofAdapter[] = [
  new JiraAdapter(),
  new ZendeskAdapter(),
  new SlackAdapter(),
]

export function getAdapter(systemName: string): ProofAdapter | null {
  return adapters.find((a) => a.systemName === systemName) || null
}

export function getAllAdapters(): ProofAdapter[] {
  return adapters
}
