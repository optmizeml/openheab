/**
 * OPERATIONS INBOX LAYER - Ingestion Pipelines
 * 
 * PHASE 2: How work arrives
 */

import { createClient } from '@/lib/supabase/server'
import { createOperationItem, type OperationSource, type OperationCategory } from './operation-item'
import { autoTriageOperationItem } from './triage-engine'

/**
 * Ingest from email
 */
export async function ingestFromEmail(
  organizationId: string,
  email: {
    from: string
    subject: string
    body: string
    attachments?: Array<{ name: string; url: string }>
  }
): Promise<string> {
  const supabase = await createClient()

  // Check email ingestion rules
  const { data: rules } = await supabase
    .from('email_ingestion_rules')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('enabled', true)

  let category: OperationCategory = 'unknown'
  let priority: 'low' | 'medium' | 'high' | 'critical' = 'medium'
  let autoTriage: 'system_auto' | 'system_with_approval' | 'human_operator' | 'human_owner' | null = null

  // Match against rules
  for (const rule of rules || []) {
    let matches = false

    switch (rule.pattern_type) {
      case 'subject':
        matches = email.subject.toLowerCase().includes(rule.pattern.toLowerCase())
        break
      case 'from':
        matches = email.from.toLowerCase().includes(rule.pattern.toLowerCase())
        break
      case 'body':
        matches = email.body.toLowerCase().includes(rule.pattern.toLowerCase())
        break
    }

    if (matches) {
      category = rule.category as OperationCategory
      priority = rule.priority as 'low' | 'medium' | 'high' | 'critical'
      autoTriage = rule.auto_triage_decision as any
      break
    }
  }

  // Create operation item
  const item = await createOperationItem(organizationId, {
    source: 'email',
    category,
    summary: email.subject,
    details: {
      from: email.from,
      body: email.body,
      attachments: email.attachments,
    },
    priority,
  })

  // Auto-triage if rule specifies
  if (autoTriage) {
    await supabase
      .from('operation_items')
      .update({
        handled_by: autoTriage.startsWith('system') ? 'system' : 'human',
        status: autoTriage === 'system_auto' ? 'executing' : 'assigned',
      })
      .eq('id', item.id)
  } else {
    // Auto-triage
    await autoTriageOperationItem(item.id)
  }

  return item.id
}

/**
 * Ingest from webhook
 */
export async function ingestFromWebhook(
  organizationId: string,
  endpointPath: string,
  payload: Record<string, any>
): Promise<string> {
  const supabase = await createClient()

  // Verify endpoint exists
  const { data: endpoint } = await supabase
    .from('webhook_ingestion_endpoints')
    .select('*')
    .eq('endpoint_path', endpointPath)
    .eq('organization_id', organizationId)
    .eq('enabled', true)
    .single()

  if (!endpoint) {
    throw new Error('Webhook endpoint not found or disabled')
  }

  // Map webhook event to category
  const categoryMapping = endpoint.category_mapping as Record<string, OperationCategory> || {}
  const eventType = payload.type || payload.event_type || 'unknown'
  const category = categoryMapping[eventType] || 'unknown'

  // Create operation item
  const item = await createOperationItem(organizationId, {
    source: 'webhook',
    category,
    summary: payload.summary || payload.title || `Webhook event: ${eventType}`,
    details: payload,
    priority: payload.priority || 'medium',
  })

  // Auto-triage
  await autoTriageOperationItem(item.id)

  return item.id
}

/**
 * Ingest from ExecutionOS internal (blocked runs)
 */
export async function ingestFromBlockedRun(
  organizationId: string,
  runId: string,
  reason: string
): Promise<string> {
  const supabase = await createClient()

  // Get run details
  const { data: run } = await supabase
    .from('execution_runs')
    .select('goals!inner(intent_text, organization_id)')
    .eq('id', runId)
    .single()

  if (!run) {
    throw new Error('Run not found')
  }

  // Infer category from intent
  const intentText = (run.goals as any)?.intent_text || ''
  let category: OperationCategory = 'unknown'
  
  if (intentText.toLowerCase().includes('invoice') || intentText.toLowerCase().includes('billing')) {
    category = 'billing'
  } else if (intentText.toLowerCase().includes('refund')) {
    category = 'refund'
  } else if (intentText.toLowerCase().includes('access') || intentText.toLowerCase().includes('permission')) {
    category = 'access'
  }

  // Create operation item
  const item = await createOperationItem(organizationId, {
    source: 'executionos',
    category,
    summary: `Blocked run: ${intentText}`,
    details: {
      runId,
      reason,
      intentText,
    },
    priority: 'high', // Blocked runs are high priority
  })

  // Link to run
  await supabase
    .from('operation_items')
    .update({ related_run_id: runId })
    .eq('id', item.id)

  // Auto-triage
  await autoTriageOperationItem(item.id)

  return item.id
}

/**
 * Ingest from vendor portal detection
 */
export async function ingestFromPortalDetection(
  organizationId: string,
  portal: {
    domain: string
    signal: string
    details: Record<string, any>
  }
): Promise<string> {
  // Infer category from signal
  let category: OperationCategory = 'vendor'
  if (portal.signal.includes('invoice') || portal.signal.includes('billing')) {
    category = 'billing'
  } else if (portal.signal.includes('refund')) {
    category = 'refund'
  }

  // Create operation item
  const item = await createOperationItem(organizationId, {
    source: 'portal',
    category,
    summary: `Portal signal: ${portal.signal}`,
    details: {
      domain: portal.domain,
      signal: portal.signal,
      ...portal.details,
    },
    priority: 'medium',
  })

  // Auto-triage
  await autoTriageOperationItem(item.id)

  return item.id
}

/**
 * Ingest manual creation
 */
export async function ingestManual(
  organizationId: string,
  userId: string,
  item: {
    summary: string
    category?: OperationCategory
    details?: Record<string, any>
    priority?: 'low' | 'medium' | 'high' | 'critical'
    dueAt?: Date
  }
): Promise<string> {
  const operationItem = await createOperationItem(organizationId, {
    source: 'manual',
    category: item.category,
    summary: item.summary,
    details: item.details,
    priority: item.priority,
    dueAt: item.dueAt,
  })

  // Auto-triage
  await autoTriageOperationItem(operationItem.id)

  return operationItem.id
}
