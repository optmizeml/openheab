/**
 * Salesforce Connector
 * 
 * Native connector for Salesforce operations:
 * - Leads
 * - Contacts
 * - Opportunities
 * - Accounts
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'

export class SalesforceConnector extends OAuthConnector {
  constructor() {
    super(
      'salesforce',
      'Salesforce',
      'CRM: Leads, Contacts, Opportunities, Accounts',
      {
        provider: 'salesforce',
        scopes: [
          'api',
          'refresh_token',
          'offline_access',
        ],
        clientId: process.env.SALESFORCE_CLIENT_ID || '',
        clientSecret: process.env.SALESFORCE_CLIENT_SECRET || '',
        redirectUri: process.env.SALESFORCE_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return this.getCapabilities()
  }

  private getCapabilities(): ConnectorCapability[] {
    return [
      // Lead capabilities
      {
        id: 'create_lead',
        name: 'Create Lead',
        description: 'Create a new lead in Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            FirstName: { type: 'string', description: 'Lead first name' },
            LastName: { type: 'string', description: 'Lead last name' },
            Email: { type: 'string', description: 'Lead email' },
            Company: { type: 'string', description: 'Company name' },
            Phone: { type: 'string', description: 'Phone number' },
            Title: { type: 'string', description: 'Job title' },
            Industry: { type: 'string', description: 'Industry' },
            LeadSource: { type: 'string', description: 'Lead source' },
            Status: { type: 'string', description: 'Lead status' },
          },
          required: ['LastName', 'Company'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            success: { type: 'boolean' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_leads',
        name: 'List Leads',
        description: 'List leads from Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 20, description: 'Number of results' },
            offset: { type: 'number', default: 0, description: 'Offset for pagination' },
            where: { type: 'string', description: 'SOQL WHERE clause (optional)' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            totalSize: { type: 'number' },
            done: { type: 'boolean' },
            records: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'update_lead',
        name: 'Update Lead',
        description: 'Update an existing lead',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Lead ID' },
            FirstName: { type: 'string', description: 'Lead first name' },
            LastName: { type: 'string', description: 'Lead last name' },
            Email: { type: 'string', description: 'Lead email' },
            Company: { type: 'string', description: 'Company name' },
            Phone: { type: 'string', description: 'Phone number' },
            Status: { type: 'string', description: 'Lead status' },
          },
          required: ['id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            success: { type: 'boolean' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      // Contact capabilities
      {
        id: 'create_contact',
        name: 'Create Contact',
        description: 'Create a new contact in Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            FirstName: { type: 'string', description: 'Contact first name' },
            LastName: { type: 'string', description: 'Contact last name' },
            Email: { type: 'string', description: 'Contact email' },
            Phone: { type: 'string', description: 'Phone number' },
            Title: { type: 'string', description: 'Job title' },
            AccountId: { type: 'string', description: 'Account ID (optional)' },
          },
          required: ['LastName'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            success: { type: 'boolean' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_contacts',
        name: 'List Contacts',
        description: 'List contacts from Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 20, description: 'Number of results' },
            offset: { type: 'number', default: 0, description: 'Offset for pagination' },
            where: { type: 'string', description: 'SOQL WHERE clause (optional)' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            totalSize: { type: 'number' },
            done: { type: 'boolean' },
            records: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // Opportunity capabilities
      {
        id: 'create_opportunity',
        name: 'Create Opportunity',
        description: 'Create a new opportunity in Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            Name: { type: 'string', description: 'Opportunity name' },
            StageName: { type: 'string', description: 'Stage name (e.g., Prospecting, Qualification)' },
            Amount: { type: 'number', description: 'Opportunity amount' },
            CloseDate: { type: 'string', format: 'date', description: 'Close date (YYYY-MM-DD)' },
            AccountId: { type: 'string', description: 'Account ID' },
            ContactId: { type: 'string', description: 'Contact ID (optional)' },
            Type: { type: 'string', description: 'Opportunity type' },
            Probability: { type: 'number', description: 'Probability percentage' },
          },
          required: ['Name', 'StageName', 'CloseDate'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            success: { type: 'boolean' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_opportunities',
        name: 'List Opportunities',
        description: 'List opportunities from Salesforce',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 20, description: 'Number of results' },
            offset: { type: 'number', default: 0, description: 'Offset for pagination' },
            where: { type: 'string', description: 'SOQL WHERE clause (optional)' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            totalSize: { type: 'number' },
            done: { type: 'boolean' },
            records: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
    ]
  }

  protected async executeProviderAction(userId: string, action: string, payload: any): Promise<any> {
    const { accessToken, instanceUrl } = await this.getAccessTokenAndInstance(userId)
    if (!accessToken || !instanceUrl) {
      throw new Error('Salesforce not connected. Please connect in account settings.')
    }

    const apiBaseUrl = `${instanceUrl}/services/data/v58.0`

    switch (action) {
      case 'create_lead':
        return this.createLead(apiBaseUrl, accessToken, payload)
      case 'list_leads':
        return this.listLeads(apiBaseUrl, accessToken, payload)
      case 'update_lead':
        return this.updateLead(apiBaseUrl, accessToken, payload)
      case 'create_contact':
        return this.createContact(apiBaseUrl, accessToken, payload)
      case 'list_contacts':
        return this.listContacts(apiBaseUrl, accessToken, payload)
      case 'create_opportunity':
        return this.createOpportunity(apiBaseUrl, accessToken, payload)
      case 'list_opportunities':
        return this.listOpportunities(apiBaseUrl, accessToken, payload)
      default:
        throw new Error(`Action ${action} not implemented for Salesforce`)
    }
  }

  private async getAccessTokenAndInstance(userId: string): Promise<{ accessToken: string | null; instanceUrl: string | null }> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'salesforce')
      .single()

    if (!data || !data.access_token) {
      return { accessToken: null, instanceUrl: null }
    }

    // Extract instance_url from metadata (stored there since column doesn't exist)
    const instanceUrl = (data.metadata as any)?.instance_url || null

    // Check if token expired and refresh if needed
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      const refreshed = await this.refreshToken(userId, data.refresh_token, instanceUrl)
      if (refreshed) {
        return { accessToken: refreshed.accessToken, instanceUrl: refreshed.instanceUrl }
      }
      return { accessToken: null, instanceUrl: null }
    }

    return {
      accessToken: data.access_token,
      instanceUrl,
    }
  }

  private async refreshToken(userId: string, refreshToken: string, instanceUrl: string | null): Promise<{ accessToken: string; instanceUrl: string } | null> {
    try {
      // Salesforce uses instance URL for token refresh
      const tokenUrl = instanceUrl 
        ? `${instanceUrl}/services/oauth2/token`
        : 'https://login.salesforce.com/services/oauth2/token'

      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          refresh_token: refreshToken,
        }),
      })

      if (!response.ok) {
        return null
      }

      const data = await response.json()
      const expiresAt = new Date(Date.now() + (data.expires_in || 7200) * 1000).toISOString()

      const supabase = await createClient()
      // Update with instance_url in metadata
      const { data: existing } = await supabase
        .from('oauth_connections')
        .select('metadata')
        .eq('user_id', userId)
        .eq('provider', 'salesforce')
        .single()

      const metadata = existing?.metadata || {}
      if (data.instance_url) {
        metadata.instance_url = data.instance_url
      } else if (instanceUrl) {
        metadata.instance_url = instanceUrl
      }

      await supabase
        .from('oauth_connections')
        .update({
          access_token: data.access_token,
          expires_at: expiresAt,
          token_expires_at: expiresAt,
          last_refreshed_at: new Date().toISOString(),
          metadata,
        })
        .eq('user_id', userId)
        .eq('provider', 'salesforce')

      return {
        accessToken: data.access_token,
        instanceUrl: data.instance_url || instanceUrl || '',
      }
    } catch (error) {
      console.error('Failed to refresh Salesforce token:', error)
      return null
    }
  }

  private async createLead(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiBaseUrl}/sobjects/Lead`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create lead: ${error[0]?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      success: result.success !== false,
    }
  }

  private async listLeads(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = payload.limit || 20
    const offset = payload.offset || 0
    const where = payload.where ? ` WHERE ${payload.where}` : ''
    
    const query = `SELECT Id, FirstName, LastName, Email, Company, Phone, Title, Industry, LeadSource, Status, CreatedDate FROM Lead${where} LIMIT ${limit} OFFSET ${offset}`

    const response = await fetch(`${apiBaseUrl}/query?q=${encodeURIComponent(query)}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list leads: ${response.statusText}`)
    }

    return await response.json()
  }

  private async updateLead(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const { id, ...updateData } = payload

    const response = await fetch(`${apiBaseUrl}/sobjects/Lead/${id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updateData),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update lead: ${error[0]?.message || response.statusText}`)
    }

    return {
      id,
      success: true,
    }
  }

  private async createContact(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiBaseUrl}/sobjects/Contact`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create contact: ${error[0]?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      success: result.success !== false,
    }
  }

  private async listContacts(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = payload.limit || 20
    const offset = payload.offset || 0
    const where = payload.where ? ` WHERE ${payload.where}` : ''
    
    const query = `SELECT Id, FirstName, LastName, Email, Phone, Title, AccountId, CreatedDate FROM Contact${where} LIMIT ${limit} OFFSET ${offset}`

    const response = await fetch(`${apiBaseUrl}/query?q=${encodeURIComponent(query)}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list contacts: ${response.statusText}`)
    }

    return await response.json()
  }

  private async createOpportunity(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiBaseUrl}/sobjects/Opportunity`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create opportunity: ${error[0]?.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      success: result.success !== false,
    }
  }

  private async listOpportunities(apiBaseUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = payload.limit || 20
    const offset = payload.offset || 0
    const where = payload.where ? ` WHERE ${payload.where}` : ''
    
    const query = `SELECT Id, Name, StageName, Amount, CloseDate, AccountId, ContactId, Type, Probability, CreatedDate FROM Opportunity${where} LIMIT ${limit} OFFSET ${offset}`

    const response = await fetch(`${apiBaseUrl}/query?q=${encodeURIComponent(query)}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list opportunities: ${response.statusText}`)
    }

    return await response.json()
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    try {
      const result = await this.executeProviderAction(userId, action, payload)
      
      // Generate proof bundle with Salesforce record link
      const { instanceUrl } = await this.getAccessTokenAndInstance(userId)
      const recordType = action.includes('lead') ? 'Lead' 
        : action.includes('contact') ? 'Contact'
        : action.includes('opportunity') ? 'Opportunity'
        : 'Lead'
      const externalLink = instanceUrl && result.id 
        ? `${instanceUrl}/lightning/r/${recordType}/${result.id}/view`
        : undefined
      
      const proof = this.generateProof(
        `salesforce_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.id,
        externalLink
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
