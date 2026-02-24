/**
 * API Key Connector
 * 
 * Handles API key-based integrations (HubSpot, Pipedrive, Salesforce, Jira, Asana)
 */

import { BaseConnector } from './base-connector'
import { ConnectorType, ConnectorCapability, ConnectorProof } from './types'
import { createClient } from '@/lib/supabase/server'

export interface ApiKeyConnectorConfig {
  provider: string // 'hubspot', 'pipedrive', 'salesforce', 'jira', 'asana'
  baseUrl: string
  apiKeyField: string // 'api_key', 'access_token', etc.
}

export class ApiKeyConnector extends BaseConnector {
  type: ConnectorType = 'api_key'
  capabilities: ConnectorCapability[] = []

  constructor(
    public id: string,
    public name: string,
    public description: string,
    private config: ApiKeyConnectorConfig
  ) {
    super()
    this.capabilities = this.getProviderCapabilities()
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    // Return capabilities based on provider
    // Override in subclasses
    return []
  }

  async connect(userId: string, config?: any): Promise<{ success: boolean; error?: string }> {
    try {
      const supabase = await createClient()
      
      // Check if API key exists
      const { data, error } = await supabase
        .from('api_key_connections')
        .select('*')
        .eq('user_id', userId)
        .eq('provider', this.config.provider)
        .single()

      if (error || !data) {
        return { success: false, error: 'API key not configured. Please add in account settings.' }
      }

      // Test API key with health check
      const health = await this.healthCheck(userId)
      if (!health.healthy) {
        return { success: false, error: health.error || 'API key invalid' }
      }

      this.status = 'connected'
      this.lastCheck = new Date().toISOString()
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  async healthCheck(userId: string): Promise<{ healthy: boolean; error?: string }> {
    try {
      const supabase = await createClient()
      const { data } = await supabase
        .from('api_key_connections')
        .select('*')
        .eq('user_id', userId)
        .eq('provider', this.config.provider)
        .single()

      if (!data) {
        return { healthy: false, error: 'API key not found' }
      }

      // Test API key by making a test request
      const testResult = await this.testApiKey(data.api_key)
      if (!testResult.success) {
        this.status = 'error'
        return { healthy: false, error: testResult.error }
      }

      this.status = 'connected'
      this.lastCheck = new Date().toISOString()
      return { healthy: true }
    } catch (error: any) {
      this.status = 'error'
      return { healthy: false, error: error.message }
    }
  }

  protected async testApiKey(apiKey: string): Promise<{ success: boolean; error?: string }> {
    // Make a test API call to verify key works
    // Provider-specific implementation
    try {
      const response = await fetch(`${this.config.baseUrl}/health`, {
        headers: {
          [this.config.apiKeyField]: apiKey,
        },
      })

      if (!response.ok) {
        return { success: false, error: 'API key invalid or expired' }
      }

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    const health = await this.healthCheck(userId)
    if (!health.healthy) {
      return { success: false, error: health.error || 'Connector not connected' }
    }

    try {
      const supabase = await createClient()
      const { data } = await supabase
        .from('api_key_connections')
        .select('*')
        .eq('user_id', userId)
        .eq('provider', this.config.provider)
        .single()

      if (!data) {
        return { success: false, error: 'API key not found' }
      }

      const result = await this.executeApiAction(data.api_key, action, payload)
      const proof = this.generateProof(
        `action_${Date.now()}`,
        action,
        payload,
        result,
        result.id,
        result.link
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  protected async executeApiAction(apiKey: string, action: string, payload: any): Promise<any> {
    // Route to provider-specific API implementation
    // Override in subclasses
    throw new Error(`Action ${action} not implemented for provider ${this.config.provider}`)
  }

  async getProof(actionId: string): Promise<ConnectorProof | null> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('connector_proofs')
      .select('*')
      .eq('action_id', actionId)
      .single()

    return data || null
  }

  async disconnect(userId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const supabase = await createClient()
      await supabase
        .from('api_key_connections')
        .delete()
        .eq('user_id', userId)
        .eq('provider', this.config.provider)

      this.status = 'disconnected'
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
