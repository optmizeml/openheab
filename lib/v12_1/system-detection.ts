/**
 * V12.1 — System Detection Engine
 * Auto-detects connected systems from command keywords
 * Reduces clarifications and improves first-command success rate
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

export type SystemCategory = 'email_system' | 'billing_system' | 'support_system' | 'dev_workspace' | 'deploy_system' | null

export interface ConnectedSystem {
  id: string
  displayName: string
  type: string
}

export interface SystemDetectionResult {
  category: SystemCategory
  connectedSystems: ConnectedSystem[]
}

// Keyword mapping to system categories
const KEYWORD_MAPPINGS: Array<{ keywords: string[]; category: SystemCategory }> = [
  { keywords: ['inbox', 'email', 'gmail', 'outlook', 'mail', 'messages', 'unread'], category: 'email_system' },
  { keywords: ['billing', 'invoice', 'payment', 'stripe', 'charge', 'subscription', 'reconcile'], category: 'billing_system' },
  { keywords: ['tickets', 'support', 'zendesk', 'helpdesk', 'close tickets'], category: 'support_system' },
  { keywords: ['tests', 'test', 'repo', 'build', 'lint', 'type check', 'failing tests'], category: 'dev_workspace' },
  { keywords: ['deploy', 'deployment', 'production', 'release', 'ship'], category: 'deploy_system' },
]

// System type to display name mapping
const SYSTEM_DISPLAY_NAMES: Record<string, string> = {
  gmail: 'Gmail',
  outlook: 'Outlook',
  stripe: 'Stripe',
  zendesk: 'Zendesk',
  github: 'GitHub',
  local_runtime: 'Dev Workspace',
  browser: 'Browser',
}

/**
 * Detect system category from command text (exported for tests and callers).
 */
export function detectCategory(text: string): SystemCategory {
  const normalizedText = text.toLowerCase().trim()

  for (const mapping of KEYWORD_MAPPINGS) {
    if (mapping.keywords.some((keyword) => normalizedText.includes(keyword))) {
      return mapping.category
    }
  }

  return null
}

/**
 * Get connected systems for category
 */
async function getConnectedSystemsForCategory(
  service: SupabaseClient,
  organizationId: string,
  category: SystemCategory
): Promise<ConnectedSystem[]> {
  if (!category) {
    return []
  }

  // Map category to system types (provider names in org_connections table)
  const systemTypesForCategory: Record<Exclude<SystemCategory, null>, string[]> = {
    email_system: ['gmail', 'outlook'],
    billing_system: ['stripe'],
    support_system: ['zendesk'],
    dev_workspace: ['github', 'local_runtime'],
    deploy_system: ['github', 'vercel'],
  }

  const systemTypes = systemTypesForCategory[category] ?? []

  if (systemTypes.length === 0) {
    return []
  }

  // Query active connections
  const { data: connections } = await service
    .from('org_connections')
    .select('id, provider, status')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .in('provider', systemTypes)

  if (!connections || connections.length === 0) {
    return []
  }

  // Map to ConnectedSystem format
  return connections.map((conn) => ({
    id: (conn as { id: string }).id,
    displayName: SYSTEM_DISPLAY_NAMES[(conn as { provider: string }).provider] || (conn as { provider: string }).provider,
    type: (conn as { provider: string }).provider,
  }))
}

/**
 * Detect candidate systems from command text
 */
export async function detectCandidateSystems(
  supabase: SupabaseClient,
  commandText: string,
  organizationId: string
): Promise<SystemDetectionResult> {
  const service = createServiceClient()

  // Detect category from keywords
  const category = detectCategory(commandText)

  if (!category) {
    return {
      category: null,
      connectedSystems: [],
    }
  }

  // Get connected systems for category
  const connectedSystems = await getConnectedSystemsForCategory(service, organizationId, category)

  return {
    category,
    connectedSystems,
  }
}

/**
 * Get connect options for category (when no systems connected)
 */
export function getConnectOptionsForCategory(category: SystemCategory): Array<{ type: string; label: string }> {
  if (!category) {
    return []
  }

  const connectOptionsMap: Record<Exclude<SystemCategory, null>, Array<{ type: string; label: string }>> = {
    email_system: [
      { type: 'gmail', label: 'Connect Gmail' },
      { type: 'outlook', label: 'Connect Outlook' },
    ],
    billing_system: [
      { type: 'stripe', label: 'Connect Stripe' },
    ],
    support_system: [
      { type: 'zendesk', label: 'Connect Zendesk' },
    ],
    dev_workspace: [
      { type: 'github', label: 'Connect GitHub' },
    ],
    deploy_system: [
      { type: 'github', label: 'Connect GitHub' },
      { type: 'vercel', label: 'Connect Vercel' },
    ],
  }

  return connectOptionsMap[category] ?? []
}
