/**
 * Connector Types
 * 
 * Unified abstraction for all integrations (OAuth, API Key, Webhook, File, Browser)
 */

export type ConnectorType = 
  | 'oauth'
  | 'api_key'
  | 'webhook'
  | 'file'
  | 'browser'

export type ConnectorStatus = 
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'expired'

export interface ConnectorCapability {
  id: string
  name: string
  description: string
  inputSchema: any // Zod schema
  outputSchema: any // Zod schema
  riskLevel: 'low' | 'medium' | 'high'
  requiresApproval: boolean
}

export interface ConnectorProof {
  actionId: string
  timestamp: string
  action: string
  payload: any
  result: any
  externalId?: string // ID from external system
  externalLink?: string // Link to external resource
  screenshot?: string // Base64 screenshot if browser
  error?: string
}

export interface Connector {
  id: string
  type: ConnectorType
  name: string
  description: string
  status: ConnectorStatus
  lastCheck?: string
  capabilities: ConnectorCapability[]
  
  // Core methods
  connect(userId: string, config?: any): Promise<{ success: boolean; error?: string }>
  healthCheck(userId: string): Promise<{ healthy: boolean; error?: string }>
  listCapabilities(): ConnectorCapability[]
  runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }>
  getProof(actionId: string): Promise<ConnectorProof | null>
  disconnect(userId: string): Promise<{ success: boolean; error?: string }>
}

export interface ConnectorConfig {
  oauth?: {
    clientId: string
    clientSecret: string
    scopes: string[]
    redirectUri: string
  }
  apiKey?: {
    key: string
    baseUrl?: string
  }
  webhook?: {
    url: string
    secret?: string
  }
  file?: {
    allowedTypes: string[]
    maxSize: number
  }
  browser?: {
    headless: boolean
    timeout: number
  }
}

export interface ConnectorActionResult {
  success: boolean
  result?: any
  proof?: ConnectorProof
  error?: string
}

export type ConnectorAction = string
