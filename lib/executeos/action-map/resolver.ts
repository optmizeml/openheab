/**
 * Action Map + Connector Resolution
 * 
 * Resolves action intents to execution paths:
 * 1. Native connector (if available and authorized)
 * 2. Browser operator (if paired)
 * 3. Assisted mode (checklist with verification)
 * 4. Delegated mode (API spec/exportable bundle)
 * 
 * Ensures planner outputs ONLY actions that resolver can satisfy.
 * Ensures "unknown tasks" go through CRE and ALWAYS produce a completion path.
 */

import { checkPermission } from '@/lib/executeos/permissions/engine'
import { getConnectedAccountByProvider } from '@/lib/executeos/identity/vault'
import { createClient } from '@/lib/supabase/server'

export type ExecutionPath = 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'

export interface ActionIntent {
  action: string // 'email.send', 'calendar.create', 'form.submit', etc.
  provider: string // 'gmail', 'calendar', 'browser', etc.
  params: Record<string, any>
  context?: {
    identityId?: string
    threadId?: string
    taskId?: string
  }
}

export interface ResolutionResult {
  path: ExecutionPath
  connector?: string // Connector ID or name
  recipe?: any // Browser recipe, assisted checklist, or delegated spec
  requiresApproval?: boolean
  reason?: string
  proofRequired?: boolean
}

export interface ActionMapEntry {
  action: string
  provider: string
  nativeConnector?: string // e.g., 'gmail', 'google-calendar'
  browserRecipe?: {
    url: string
    steps: Array<{
      type: 'navigate' | 'click' | 'type' | 'select' | 'wait' | 'extract' | 'press' | 'upload' | 'fill'
      selector?: string
      value?: string
      options?: Record<string, any>
    }>
  }
  assistedChecklist?: Array<{
    step: string
    verification?: string
  }>
  delegatedSpec?: {
    apiEndpoint?: string
    method?: string
    headers?: Record<string, string>
    bodyTemplate?: string
    exportable?: boolean
  }
  requiredPermission: 'READ' | 'WRITE' | 'SEND' | 'SUBMIT' | 'PAY' | 'ADMIN'
  riskLevel?: 'low' | 'medium' | 'high'
}

/**
 * Action Map Registry
 * Maps action intents to execution paths
 */
export const ACTION_MAP: Record<string, ActionMapEntry> = {
  // Email actions
  'email.send': {
    action: 'email.send',
    provider: 'gmail',
    nativeConnector: 'gmail',
    requiredPermission: 'SEND',
    riskLevel: 'medium',
  },
  'email.read': {
    action: 'email.read',
    provider: 'gmail',
    nativeConnector: 'gmail',
    requiredPermission: 'READ',
    riskLevel: 'low',
  },
  'email.draft': {
    action: 'email.draft',
    provider: 'gmail',
    nativeConnector: 'gmail',
    requiredPermission: 'WRITE',
    riskLevel: 'low',
  },

  // Calendar actions
  'calendar.create': {
    action: 'calendar.create',
    provider: 'google-calendar',
    nativeConnector: 'google-calendar',
    requiredPermission: 'WRITE',
    riskLevel: 'low',
  },
  'calendar.read': {
    action: 'calendar.read',
    provider: 'google-calendar',
    nativeConnector: 'google-calendar',
    requiredPermission: 'READ',
    riskLevel: 'low',
  },

  // Slack actions
  'slack.send': {
    action: 'slack.send',
    provider: 'slack',
    nativeConnector: 'slack',
    requiredPermission: 'SEND',
    riskLevel: 'low',
  },
  'slack.read': {
    action: 'slack.read',
    provider: 'slack',
    nativeConnector: 'slack',
    requiredPermission: 'READ',
    riskLevel: 'low',
  },

  // Browser actions (fallback for everything)
  'form.submit': {
    action: 'form.submit',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'type', selector: '{{formFields}}', value: '{{values}}' },
        { type: 'click', selector: 'button[type="submit"]' },
        { type: 'wait', value: '3000' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'SUBMIT',
    riskLevel: 'high',
  },
  'form.fill': {
    action: 'form.fill',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'type', selector: '{{formFields}}', value: '{{values}}' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'WRITE',
    riskLevel: 'medium',
  },

  // Generic browser actions (universal fallback)
  'browser.login': {
    action: 'browser.login',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'type', selector: 'input[type="email"], input[name="email"], #email', value: '{{email}}' },
        { type: 'type', selector: 'input[type="password"], input[name="password"], #password', value: '{{password}}' },
        { type: 'click', selector: 'button[type="submit"], button:has-text("Log in"), button:has-text("Sign in")' },
        { type: 'wait', value: '3000' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'READ',
    riskLevel: 'low',
  },
  'browser.search': {
    action: 'browser.search',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'type', selector: 'input[type="search"], input[name="q"], input[name="search"], #search', value: '{{query}}' },
        { type: 'type', selector: 'input[type="search"]', value: '{{query}}' }, // Press Enter simulated by submit
        { type: 'wait', value: '3000' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'READ',
    riskLevel: 'low',
  },
  'browser.fill': {
    action: 'browser.fill',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'fill', selector: '{{fields}}', value: '{{values}}' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'WRITE',
    riskLevel: 'medium',
  },
  'browser.upload': {
    action: 'browser.upload',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'upload', selector: 'input[type="file"]', value: '{{filePath}}' },
        { type: 'wait', value: '3000' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'WRITE',
    riskLevel: 'medium',
  },
  'browser.checkout': {
    action: 'browser.checkout',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'fill', selector: '{{checkoutFields}}', value: '{{values}}' },
        { type: 'click', selector: 'button:has-text("Checkout"), button:has-text("Pay"), button:has-text("Purchase")' },
        { type: 'wait', value: '5000' }, // Longer wait for payment processing
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'PAY',
    riskLevel: 'high',
  },
  'browser.post': {
    action: 'browser.post',
    provider: 'browser',
    browserRecipe: {
      url: '{{url}}',
      steps: [
        { type: 'navigate', value: '{{url}}' },
        { type: 'wait', value: '2000' },
        { type: 'type', selector: 'textarea, [contenteditable], input[type="text"]', value: '{{content}}' },
        { type: 'click', selector: 'button:has-text("Post"), button:has-text("Publish"), button:has-text("Share")' },
        { type: 'wait', value: '3000' },
        { type: 'extract', selector: 'body' },
      ],
    },
    requiredPermission: 'SEND',
    riskLevel: 'medium',
  },
}

/**
 * Resolve action intent to execution path
 */
export async function resolveAction(
  intent: ActionIntent,
  identityId: string
): Promise<ResolutionResult> {
  const { action, provider, params, context } = intent

  // Find action map entry
  const mapEntry = ACTION_MAP[action]
  if (!mapEntry) {
    // Unknown action - return delegated/cognitive path
    return {
      path: 'cognitive',
      reason: `Unknown action: ${action}. Will generate completion path via CRE.`,
      proofRequired: true,
    }
  }

  // Check permission
  const permissionCheck = await checkPermission(
    identityId,
    provider,
    mapEntry.requiredPermission,
    {
      service: provider,
      account: context?.identityId,
      task: context?.taskId,
    }
  )

  if (!permissionCheck.allowed) {
    return {
      path: 'cognitive',
      reason: permissionCheck.reason || 'Permission denied',
      requiresApproval: true,
    }
  }

  // Try native connector first
  if (mapEntry.nativeConnector) {
    const connectedAccount = await getConnectedAccountByProvider(identityId, provider)
    if (connectedAccount && connectedAccount.status === 'connected') {
      return {
        path: 'native',
        connector: mapEntry.nativeConnector,
        requiresApproval: permissionCheck.requiresApproval || mapEntry.riskLevel === 'high',
        proofRequired: true,
      }
    }
  }

  // Try browser operator
  if (mapEntry.browserRecipe) {
    const hasBrowserSession = await checkBrowserSession(identityId)
    if (hasBrowserSession) {
      return {
        path: 'browser',
        recipe: mapEntry.browserRecipe,
        requiresApproval: permissionCheck.requiresApproval || mapEntry.riskLevel === 'high',
        proofRequired: true,
      }
    }
  }

  // Try assisted mode
  if (mapEntry.assistedChecklist) {
    return {
      path: 'assisted',
      recipe: mapEntry.assistedChecklist,
      requiresApproval: false, // User does it themselves
      proofRequired: false,
    }
  }

  // Fallback to delegated
  if (mapEntry.delegatedSpec) {
    return {
      path: 'delegated',
      recipe: mapEntry.delegatedSpec,
      requiresApproval: false,
      proofRequired: false,
    }
  }

  // Last resort: cognitive (generate completion path)
  return {
    path: 'cognitive',
    reason: 'No execution path available. Will generate completion path.',
    proofRequired: false,
  }
}

/**
 * Check if browser session exists for identity
 */
async function checkBrowserSession(identityId: string): Promise<boolean> {
  const supabase = await createClient()

  const { data: session } = await supabase
    .from('browser_sessions')
    .select('id')
    .eq('identity_id', identityId)
    .eq('status', 'paired')
    .limit(1)
    .maybeSingle()

  return !!session
}

/**
 * Register a new action in the action map
 */
export function registerAction(entry: ActionMapEntry): void {
  const key = `${entry.action}`
  ACTION_MAP[key] = entry
}

/**
 * Get all available actions for a provider
 */
export function getActionsForProvider(provider: string): ActionMapEntry[] {
  return Object.values(ACTION_MAP).filter((entry) => entry.provider === provider)
}

/**
 * Validate action intent before planning
 * Ensures planner only outputs actions that can be resolved
 */
export async function validateActionIntent(
  intent: ActionIntent,
  identityId: string
): Promise<{ valid: boolean; reason?: string; resolution?: ResolutionResult }> {
  const resolution = await resolveAction(intent, identityId)

  // Cognitive path is always valid (will generate completion path)
  if (resolution.path === 'cognitive') {
    return { valid: true, resolution }
  }

  // All other paths are valid if they have a recipe/connector
  if (resolution.path === 'native' && resolution.connector) {
    return { valid: true, resolution }
  }

  if (resolution.path === 'browser' && resolution.recipe) {
    return { valid: true, resolution }
  }

  if (resolution.path === 'assisted' && resolution.recipe) {
    return { valid: true, resolution }
  }

  if (resolution.path === 'delegated' && resolution.recipe) {
    return { valid: true, resolution }
  }

  return {
    valid: false,
    reason: resolution.reason || 'No execution path available',
    resolution,
  }
}
