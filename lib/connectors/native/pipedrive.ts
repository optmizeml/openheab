/**
 * Pipedrive Connector
 * 
 * CRM operations via Pipedrive API
 */

import { ApiKeyConnector } from '../api-key-connector'
import { ConnectorActionResult } from '../types'

export class PipedriveConnector extends ApiKeyConnector {
  constructor() {
    super(
      'pipedrive',
      'Pipedrive',
      'CRM operations',
      {
        provider: 'pipedrive',
        baseUrl: 'https://api.pipedrive.com/v1',
        apiKeyField: 'api_token',
      }
    )
  }

  private async getApiKey(userId: string): Promise<string | null> {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data } = await supabase
      .from('api_key_connections')
      .select('api_key')
      .eq('user_id', userId)
      .eq('provider', 'pipedrive')
      .single()

    return data?.api_key || null
  }

  protected async executeApiAction(apiKey: string, action: string, payload: any): Promise<any> {
    switch (action) {
      case 'pipedrive:create_deal':
        return await this.createDeal(apiKey, payload)
      case 'pipedrive:list_deals':
        return await this.listDeals(apiKey, payload)
      case 'pipedrive:create_person':
        return await this.createPerson(apiKey, payload)
      case 'pipedrive:list_persons':
        return await this.listPersons(apiKey, payload)
      case 'pipedrive:update_deal_stage':
        return await this.updateDealStage(apiKey, payload)
      case 'pipedrive:get_deal_stages':
        return await this.getDealStages(apiKey)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async createDeal(apiKey: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`https://api.pipedrive.com/v1/deals?api_token=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create deal: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        dealId: data.data?.id,
        dealTitle: data.data?.title,
        dealValue: data.data?.value,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ dealId: data.data?.id }),
          timestamp: new Date().toISOString(),
          description: `Deal created: ${params.title}`,
        },
      },
    }
  }

  private async listDeals(apiKey: string, params?: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams({ api_token: apiKey })
    if (params?.limit) queryParams.set('limit', params.limit.toString())
    if (params?.start) queryParams.set('start', params.start.toString())
    if (params?.status) queryParams.set('status', params.status)

    const response = await fetch(`https://api.pipedrive.com/v1/deals?${queryParams.toString()}`, {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list deals: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        deals: data.data || [],
        totalCount: data.additional_data?.pagination?.total_count || 0,
      },
    }
  }

  private async createPerson(apiKey: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`https://api.pipedrive.com/v1/persons?api_token=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(params),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create person: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        personId: data.data?.id,
        personName: data.data?.name,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ personId: data.data?.id }),
          timestamp: new Date().toISOString(),
          description: `Person created: ${params.name}`,
        },
      },
    }
  }

  private async listPersons(apiKey: string, params?: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams({ api_token: apiKey })
    if (params?.limit) queryParams.set('limit', params.limit.toString())
    if (params?.start) queryParams.set('start', params.start.toString())

    const response = await fetch(`https://api.pipedrive.com/v1/persons?${queryParams.toString()}`, {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list persons: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        persons: data.data || [],
        totalCount: data.additional_data?.pagination?.total_count || 0,
      },
    }
  }

  private async updateDealStage(apiKey: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`https://api.pipedrive.com/v1/deals/${params.dealId}?api_token=${apiKey}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        stage_id: params.stageId,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update deal stage: ${error.error || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        dealId: data.data?.id,
        stageId: data.data?.stage_id,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ dealId: params.dealId, stageId: params.stageId }),
          timestamp: new Date().toISOString(),
          description: `Deal stage updated`,
        },
      },
    }
  }

  private async getDealStages(apiKey: string): Promise<ConnectorActionResult> {
    const response = await fetch(`https://api.pipedrive.com/v1/stages?api_token=${apiKey}`, {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to get deal stages: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        stages: data.data || [],
      },
    }
  }
}
