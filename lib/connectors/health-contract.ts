/**
 * Connector Health Contract (server truth)
 * Single source of truth for connector status. Used by JIT permission cards and engine.
 * Status: connected | expired | missing_scopes | error | not_connected
 */

import { createClient } from '@/lib/supabase/server'
import { connectorRegistry } from '@/lib/connectors/registry'
import { ConnectorErrorCode } from './connector-health'

export type ConnectorHealthStatus =
  | 'connected'
  | 'expired'
  | 'missing_scopes'
  | 'error'
  | 'not_connected'

export interface ConnectorHealthEntry {
  connectorId: string
  connectorName: string
  status: ConnectorHealthStatus
  lastCheckedAt: string | null
  lastSuccessAt: string | null
  lastErrorCode: string | null
  lastErrorMessage: string | null // redacted for UI
  requiredScopes: string[]
}

/** Action → required connector (and optional scope key). Source of truth in code. */
const ACTION_CONNECTOR_MAP: Record<string, { connectorId: string; scopeKey?: string }> = {
  send_email: { connectorId: 'google', scopeKey: 'gmail.send' },
  gmail_send: { connectorId: 'google', scopeKey: 'gmail' },
  calendar_create: { connectorId: 'google', scopeKey: 'calendar' },
  slack_post: { connectorId: 'slack' },
  notion_create: { connectorId: 'notion' },
}

/** Map step/capability action type (e.g. gmail.send, email.send) to health contract action key. */
export function stepActionTypeToHealthAction(stepActionType: string): string | null {
  const t = (stepActionType || '').toLowerCase()
  if (t.includes('gmail.send') || t === 'gmail_send') return 'gmail_send'
  if (t.includes('email.send') || t === 'send_email') return 'send_email'
  if (t.includes('calendar.create') || t === 'calendar_create') return 'calendar_create'
  if (t.includes('slack') && (t.includes('send') || t.includes('post'))) return 'slack_post'
  if (t.includes('notion') && t.includes('create')) return 'notion_create'
  return null
}

/** Required scopes per connector (source of truth). */
const CONNECTOR_SCOPES: Record<string, string[]> = {
  google: ['gmail.readonly', 'gmail.send', 'gmail.modify', 'calendar.readonly', 'calendar.events', 'drive.file', 'drive.appdata', 'spreadsheets'],
  slack: ['chat:write', 'channels:write'],
  notion: ['read', 'write'],
}

function redactMessage(msg: string | null): string | null {
  if (!msg) return null
  // Redact tokens and emails from error messages
  return msg
    .replace(/\b(eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, '[token]')
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/g, '[email]')
    .slice(0, 200)
}

export async function getConnectorsHealthSummary(userId: string): Promise<ConnectorHealthEntry[]> {
  const connectors = connectorRegistry.getAll().filter((c) => c.id !== 'browser')
  const supabase = await createClient()
  const entries: ConnectorHealthEntry[] = []

  for (const connector of connectors) {
    const id = connector.id
    const provider = id === 'google' ? 'google' : id // map connector id to oauth provider
    const requiredScopes = CONNECTOR_SCOPES[id] || []

    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('id, token_expires_at, refresh_token, scopes, updated_at')
      .eq('user_id', userId)
      .eq('provider', provider)
      .maybeSingle()

    const { data: lastHealth } = await supabase
      .from('connector_health_checks')
      .select('healthy, status, error, error_code, created_at')
      .eq('connector_id', id)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    let status: ConnectorHealthStatus = 'not_connected'
    let lastSuccessAt: string | null = null
    let lastErrorCode: string | null = null
    let lastErrorMessage: string | null = null
    let lastCheckedAt: string | null = lastHealth?.created_at ?? null

    if (!oauth) {
      status = 'not_connected'
    } else {
      const expiresAt = oauth.token_expires_at ? new Date(oauth.token_expires_at) : null
      const now = new Date()
      if (expiresAt && expiresAt < now && !oauth.refresh_token) {
        status = 'expired'
        lastErrorCode = ConnectorErrorCode.TOKEN_EXPIRED
        lastErrorMessage = 'Token expired. Reconnect to continue.'
      } else if (lastHealth && !lastHealth.healthy) {
        if (lastHealth.error_code === ConnectorErrorCode.SCOPE_MISSING) status = 'missing_scopes'
        else if (lastHealth.status === 'expired') status = 'expired'
        else status = 'error'
        lastErrorCode = lastHealth.error_code ?? null
        lastErrorMessage = redactMessage(lastHealth.error ?? null)
      } else if (oauth.updated_at) {
        status = 'connected'
        lastSuccessAt = oauth.updated_at
      } else {
        status = 'connected'
      }
    }

    entries.push({
      connectorId: id,
      connectorName: connector.name || id,
      status,
      lastCheckedAt,
      lastSuccessAt,
      lastErrorCode,
      lastErrorMessage,
      requiredScopes,
    })
  }

  return entries
}

export async function getConnectorHealth(
  userId: string,
  connectorId: string
): Promise<ConnectorHealthEntry | null> {
  const all = await getConnectorsHealthSummary(userId)
  return all.find((e) => e.connectorId === connectorId) ?? null
}

/** Check if user can perform action (connector connected and healthy). */
export async function canPerformAction(userId: string, action: string): Promise<{
  allowed: boolean
  connectorId?: string
  status?: ConnectorHealthStatus
  suggestedNextAction?: string
}> {
  const mapping = ACTION_CONNECTOR_MAP[action]
  if (!mapping) return { allowed: true }
  const entry = await getConnectorHealth(userId, mapping.connectorId)
  if (!entry) return { allowed: false, connectorId: mapping.connectorId, status: 'not_connected', suggestedNextAction: `Connect ${mapping.connectorId}` }
  if (entry.status === 'connected') return { allowed: true }
  const suggested =
    entry.status === 'expired' || entry.status === 'error'
      ? `Reconnect ${entry.connectorName}`
      : `Connect ${entry.connectorName}`
  return {
    allowed: false,
    connectorId: entry.connectorId,
    status: entry.status,
    suggestedNextAction: suggested,
  }
}
