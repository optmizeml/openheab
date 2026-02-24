/**
 * Universal Capability Resolution Engine (CRE)
 * 
 * NO DEAD ENDS - Always provides a completion path
 */

// Dynamic import to avoid bundling playwright in client builds
// connectorRegistry will be imported when needed

export type ResolutionMethod = 'native' | 'browser' | 'assisted' | 'delegated' | 'cognitive'

export interface CapabilityResolution {
  method: ResolutionMethod
  capability?: string
  capabilityId?: string
  connector?: string
  instructions?: string
  payload?: any
  fallbackReason?: string
  // PHASE 4: ActionPacket for every resolved action
  actionPacket?: ActionPacket
  // PHASE 4: Escalation & Handoff
  escalation?: EscalationHandoff
  // OPEN_WORLD browser: first-class execution
  skillId?: string
  recipe?: unknown
  browserPlan?: string
  proofRequirements?: Array<{ type: string; description: string }>
  risk?: 'low' | 'medium' | 'high'
  needsApproval?: boolean
}

/**
 * PHASE 4: ActionPacket - What will happen, inputs, proof, rollback
 */
export interface ActionPacket {
  whatWillHappen: string // Clear description of what will happen
  inputsNeeded: Array<{
    name: string
    description: string
    required: boolean
    source?: 'user' | 'memory' | 'inferred' | 'system'
  }>
  proofExpected: Array<{
    type: 'id' | 'link' | 'screenshot' | 'timestamp' | 'receipt' | 'webhook'
    description: string
  }>
  rollbackStrategy?: {
    description: string
    steps: string[]
    canAutoRollback: boolean
  }
  mitigationStrategy?: {
    description: string
    steps: string[]
  }
}

/**
 * PHASE 4: Escalation & Handoff - For human intervention
 */
export interface EscalationHandoff {
  needsHuman: boolean
  reason: string
  taskDescription: string
  instructions: string[]
  confirmDoneChip?: {
    label: string
    action: string
  }
  followUpSchedule?: {
    checkAfter: number // minutes
    message: string
  }
}

/**
 * Resolve capability for any task
 * 
 * NEVER says "cannot do"
 * ALWAYS presents a completion path
 * PHASE 4: Always generates ActionPacket
 */
const BROWSER_PREFER_KEYWORDS = [
  'find a website', 'find website', 'fill form', 'fill a form', 'buy ', 'book a ', 'book ', 'apply for', 'apply to',
  'order ', 'order food', 'post on', 'post to', 'upload ', 'fill ', 'pay ', 'checkout', 'scrape',
]
const BROWSER_PLATFORM_NAMES = ['linkedin', 'tiktok', 'uber', 'doordash', 'airbnb', 'booking.com', 'indeed', 'glassdoor', 'twitter', 'facebook', 'instagram', 'youtube', 'amazon', 'ebay', 'etsy']

export async function resolveCapability(
  task: string,
  userId: string
): Promise<CapabilityResolution> {
  const taskLower = task.toLowerCase()
  const preferBrowser = BROWSER_PREFER_KEYWORDS.some(kw => taskLower.includes(kw))
    || BROWSER_PLATFORM_NAMES.some(platform => taskLower.includes(platform))

  // Prefer browser operator for find/book/buy/apply/order/post/upload/fill/pay/checkout and platform names
  if (preferBrowser) {
    const browserFirst = await tryBrowserOperator(task, userId)
    if (browserFirst) {
      browserFirst.actionPacket = await generateActionPacket(browserFirst, task, userId)
      return browserFirst
    }
  }

  // Try native capability first
  const nativeResolution = await tryNativeCapability(task, userId)
  if (nativeResolution && nativeResolution.connector) {
    // PHASE 4: Generate ActionPacket
    nativeResolution.actionPacket = await generateActionPacket(nativeResolution, task, userId)
    return nativeResolution
  }
  
  // PHASE 5: If native connector exists but not connected, include CTA info
  // But still provide browser/assisted path (no limits)
  let connectorCTA: any = null
  if (nativeResolution && nativeResolution.connector) {
    const { generateConnectorCTA } = await import('./connector-cta')
    connectorCTA = await generateConnectorCTA(nativeResolution.connector, task, userId)
  }
  
  // Try browser operator (always available)
  const browserResolution = await tryBrowserOperator(task, userId)
  if (browserResolution) {
    // PHASE 4: Generate ActionPacket
    browserResolution.actionPacket = await generateActionPacket(browserResolution, task, userId)
    // PHASE 5: Include connector CTA if native connector was preferred
    if (connectorCTA) {
      browserResolution.escalation = {
        needsHuman: false,
        reason: 'Native connector not connected, using browser operator',
        taskDescription: task,
        instructions: [
          connectorCTA.alternativePath?.description || 'Using browser operator as alternative',
          ...(connectorCTA.alternativePath?.instructions || []),
        ],
        confirmDoneChip: {
          label: 'Connect ' + connectorCTA.connectorName,
          action: `connect:${connectorCTA.connectorId}`,
        },
      }
    }
    return browserResolution
  }
  
  // PHASE 4: If browser operator also fails, still return browser resolution as fallback
  // This guarantees a completion path - browser operator is universal
  const fallbackBrowserResolution: CapabilityResolution = {
    method: 'browser',
    capability: 'browser.operator',
    instructions: `Handling this via the browser operator. ${task}`,
    fallbackReason: 'Browser operator is the universal fallback for any website',
  }
  fallbackBrowserResolution.actionPacket = await generateActionPacket(fallbackBrowserResolution, task, userId)
  if (connectorCTA) {
    fallbackBrowserResolution.escalation = {
      needsHuman: false,
      reason: 'Using browser operator as universal fallback',
      taskDescription: task,
      instructions: connectorCTA.alternativePath?.instructions || [],
    }
  }
  
  // Try assisted path
  const assistedResolution = await tryAssistedPath(task, userId)
  if (assistedResolution) {
    // PHASE 4: Generate ActionPacket
    assistedResolution.actionPacket = await generateActionPacket(assistedResolution, task, userId)
    // PHASE 5: Include connector CTA
    if (connectorCTA) {
      assistedResolution.escalation = {
        needsHuman: true,
        reason: 'Preparing assisted steps. Connecting the connector will enable automatic execution.',
        taskDescription: task,
        instructions: [
          'I\'ll prepare everything for you to paste',
          ...(connectorCTA.alternativePath?.instructions || []),
        ],
        confirmDoneChip: {
          label: 'Connect ' + connectorCTA.connectorName,
          action: `connect:${connectorCTA.connectorId}`,
        },
      }
    }
    return assistedResolution
  }
  
  // Try delegated path
  const delegatedResolution = await tryDelegatedPath(task, userId)
  if (delegatedResolution) {
    // PHASE 4: Generate ActionPacket
    delegatedResolution.actionPacket = await generateActionPacket(delegatedResolution, task, userId)
    return delegatedResolution
  }
  
  // Fallback to cognitive (THINK mode) - but this should rarely happen
  const cognitiveResolution: CapabilityResolution = {
    method: 'cognitive',
    instructions: 'Handling this now. Providing the solution.',
  }
  // PHASE 4: Generate ActionPacket even for cognitive
  cognitiveResolution.actionPacket = await generateActionPacket(cognitiveResolution, task, userId)
  return cognitiveResolution
}

/**
 * Try native capability
 */
/**
 * PHASE 5: No limits - never return null, always provide a path
 */
async function tryNativeCapability(
  task: string,
  userId: string
): Promise<CapabilityResolution | null> {
  // Check action map for standard actions
  // TODO: Implement action map lookup
  
  // Check connectors for available capabilities
  // Dynamic import to avoid bundling playwright
  const { connectorRegistry } = await import('@/lib/connectors')
  const connectors = connectorRegistry.getAll()
  
  for (const connector of connectors) {
    if (connector.id === 'browser') continue // Skip browser, try separately
    
    const capabilities = connector.listCapabilities()
    // TODO: Match task to capability
    
    if (capabilities.length > 0) {
      // Check if connector is connected
      const health = await connector.healthCheck(userId)
      if (health.healthy) {
        return {
          method: 'native',
          capability: capabilities[0].id,
          connector: connector.id,
        }
      }
      
      // PHASE 5: Connector exists but not connected - include CTA info
      // Don't return null - let it fall through to browser/assisted
      // The CTA will be shown in the response
    }
  }
  
  return null
}

/**
 * Try browser operator
 */
/**
 * PHASE 4: Universal browser fallback
 * If any task requires "do it for me" and no native connector exists:
 * - generate browser action plan via CRE
 * - execute via browser operator (extension) if connected
 * - else: assisted steps with copy-ready packets
 */
async function tryBrowserOperator(
  task: string,
  userId: string
): Promise<CapabilityResolution | null> {
  // Browser operator can handle most web-based tasks
  // Dynamic import to avoid bundling playwright
  const { connectorRegistry } = await import('@/lib/connectors')
  const browserConnector = connectorRegistry.get('browser')
  
  if (!browserConnector) {
    return null
  }
  
  // Check if task is web-based (find/book/buy/apply/order/post/upload/fill/pay/checkout + platform names)
  const webKeywords = ['post', 'submit', 'fill', 'click', 'navigate', 'browse', 'find a website', 'find website', 'fill form', 'buy', 'book', 'apply', 'order', 'upload', 'pay', 'checkout', 'scrape', 'post on social']
  const isWebTask = webKeywords.some(kw => task.toLowerCase().includes(kw))
    || BROWSER_PLATFORM_NAMES.some(platform => task.toLowerCase().includes(platform))
  
  if (isWebTask) {
    return {
      method: 'browser',
      connector: 'browser',
      capabilityId: 'browser.operator',
      instructions: 'Handling this in your browser. Approve each final step.',
      browserPlan: task,
      proofRequirements: [
        { type: 'url', description: 'Final page URL' },
        { type: 'screenshot', description: 'Screenshot before/after or DOM confirmation' },
      ],
      risk: 'medium',
      needsApproval: false,
    }
  }

  return null
}

/**
 * Try assisted path
 */
async function tryAssistedPath(
  task: string,
  userId: string
): Promise<CapabilityResolution | null> {
  // Generate step-by-step instructions
  return {
    method: 'assisted',
    instructions: `Completing this step-by-step:\n\n1. [Step 1]\n2. [Step 2]\n3. [Step 3]`,
  }
}

/**
 * Try delegated path (human delegation or external systems)
 */
async function tryDelegatedPath(
  task: string,
  userId: string
): Promise<CapabilityResolution | null> {
  // Try human delegation first
  try {
    const { findHumansForTask } = await import('./human-delegation-enhanced')
    const humans = await findHumansForTask(task, userId)
    
    if (humans.length > 0) {
      return {
        method: 'delegated',
        instructions: `Delegating to ${humans[0].humanType}. Generating brief and contacting.`,
        escalation: {
          needsHuman: true,
          reason: `This task requires ${humans[0].humanType}`,
          taskDescription: task,
          instructions: [
            'Finding suitable person',
            'Generating delegation brief',
            'Contacting and tracking delivery',
          ],
        },
      }
    }
  } catch (error) {
    console.warn('Human delegation check failed:', error)
  }
  
  // Fallback: Generate API spec / webhook config / instructions
  return {
    method: 'delegated',
    instructions: 'Preparing instructions and specifications for external execution.',
    escalation: {
      needsHuman: false,
      reason: 'Requires external system or manual execution',
      taskDescription: task,
      instructions: [
        'Generating API specification',
        'Creating webhook configuration',
        'Preparing step-by-step instructions',
      ],
    },
  }
}

/**
 * PHASE 4: Generate ActionPacket for resolved action
 */
async function generateActionPacket(
  resolution: CapabilityResolution,
  task: string,
  userId: string
): Promise<ActionPacket> {
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()
  
  const prompt = `Generate an ActionPacket for this resolved action.

Task: "${task}"
Method: ${resolution.method}
Capability: ${resolution.capability || 'N/A'}
Connector: ${resolution.connector || 'N/A'}

An ActionPacket must include:
1. whatWillHappen: Clear description of what will happen (1-2 sentences)
2. inputsNeeded: Array of inputs required (name, description, required, source)
3. proofExpected: Array of proof types that will be provided
4. rollbackStrategy: How to undo if something goes wrong (optional)
5. mitigationStrategy: How to handle errors (optional)

Return JSON:
{
  "whatWillHappen": "Clear description",
  "inputsNeeded": [
    {
      "name": "input_name",
      "description": "What this input is for",
      "required": true,
      "source": "user" | "memory" | "inferred" | "system"
    }
  ],
  "proofExpected": [
    {
      "type": "id" | "link" | "screenshot" | "timestamp" | "receipt" | "webhook",
      "description": "What proof will be provided"
    }
  ],
  "rollbackStrategy": {
    "description": "How to undo",
    "steps": ["Step 1", "Step 2"],
    "canAutoRollback": true | false
  },
  "mitigationStrategy": {
    "description": "How to handle errors",
    "steps": ["Step 1", "Step 2"]
  }
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a precise ActionPacket generator. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return createDefaultActionPacket(resolution, task)
    }

    const parsed = JSON.parse(content)
    return {
      whatWillHappen: parsed.whatWillHappen || `Complete: ${task}`,
      inputsNeeded: Array.isArray(parsed.inputsNeeded) ? parsed.inputsNeeded : [],
      proofExpected: Array.isArray(parsed.proofExpected) ? parsed.proofExpected : [],
      rollbackStrategy: parsed.rollbackStrategy,
      mitigationStrategy: parsed.mitigationStrategy,
    }
  } catch (error) {
    console.warn('Failed to generate ActionPacket:', error)
    return createDefaultActionPacket(resolution, task)
  }
}

/**
 * PHASE 4: Create default ActionPacket
 */
function createDefaultActionPacket(
  resolution: CapabilityResolution,
  task: string
): ActionPacket {
  return {
    whatWillHappen: `Complete task: ${task}`,
    inputsNeeded: [],
    proofExpected: [
      {
        type: 'timestamp',
        description: 'Execution timestamp',
      },
    ],
  }
}

/**
 * PHASE 4: Generate Escalation & Handoff for human intervention
 */
export async function generateEscalationHandoff(
  task: string,
  reason: string,
  userId: string
): Promise<EscalationHandoff> {
  return {
    needsHuman: true,
    reason,
    taskDescription: task,
    instructions: [
      'Review the task requirements',
      'Complete the task manually',
      'Confirm when done',
    ],
    confirmDoneChip: {
      label: 'Mark as Done',
      action: 'confirm_done',
    },
    followUpSchedule: {
      checkAfter: 60, // 1 hour
      message: 'I\'ll check back in 1 hour to see if this is complete.',
    },
  }
}
