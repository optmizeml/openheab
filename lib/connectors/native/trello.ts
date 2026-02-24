/**
 * Trello Connector
 * 
 * Project management via Trello API
 */

import { ApiKeyConnector } from '../api-key-connector'
import { ConnectorActionResult } from '../types'

export class TrelloConnector extends ApiKeyConnector {
  constructor() {
    super(
      'trello',
      'Trello',
      'Project management',
      {
        provider: 'trello',
        baseUrl: 'https://api.trello.com/1',
        apiKeyField: 'key',
      }
    )
  }

  private async getApiCredentials(userId: string): Promise<{ key: string; token: string } | null> {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data } = await supabase
      .from('api_key_connections')
      .select('api_key, metadata')
      .eq('user_id', userId)
      .eq('provider', 'trello')
      .single()

    if (!data) {
      return null
    }

    // Trello uses key + token authentication
    const key = data.api_key
    const token = (data.metadata as any)?.token || data.api_key // Fallback to api_key if token not in metadata

    return { key, token }
  }

  protected async executeApiAction(apiKey: string, action: string, payload: any): Promise<any> {
    // For Trello, we need both key and token
    // This method signature expects only apiKey, so we'll need to get credentials differently
    // Override runAction instead
    throw new Error('Trello connector requires both key and token. Use runAction method.')
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: any; error?: string }> {
    const health = await this.healthCheck(userId)
    if (!health.healthy) {
      return { success: false, error: health.error || 'Connector not connected' }
    }

    const credentials = await this.getApiCredentials(userId)
    if (!credentials) {
      return { success: false, error: 'Trello credentials not found' }
    }

    try {
      let result: ConnectorActionResult
      switch (action) {
        case 'trello:create_card':
          result = await this.createCard(credentials.key, credentials.token, payload)
          break
        case 'trello:list_cards':
          result = await this.listCards(credentials.key, credentials.token, payload)
          break
        case 'trello:update_card':
          result = await this.updateCard(credentials.key, credentials.token, payload)
          break
        case 'trello:create_board':
          result = await this.createBoard(credentials.key, credentials.token, payload)
          break
        case 'trello:list_boards':
          result = await this.listBoards(credentials.key, credentials.token)
          break
        default:
          throw new Error(`Unknown action: ${action}`)
      }

      return {
        success: result.success,
        result: result.result,
        proof: result.proof,
        error: result.error,
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  private async createCard(key: string, token: string, params: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams({
      key,
      token,
      name: params.name,
      idList: params.idList,
    })
    if (params.desc) queryParams.set('desc', params.desc)
    if (params.dueDate) queryParams.set('due', params.dueDate)
    if (params.labels) queryParams.set('idLabels', params.labels.join(','))

    const response = await fetch(`https://api.trello.com/1/cards?${queryParams.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to create card: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        cardId: data.id,
        cardName: data.name,
        cardUrl: data.url,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ cardId: data.id, url: data.url }),
          timestamp: new Date().toISOString(),
          description: `Card created: ${params.name}`,
        },
      },
    }
  }

  private async listCards(key: string, token: string, params: any): Promise<ConnectorActionResult> {
    const endpoint = params.listId 
      ? `/lists/${params.listId}/cards`
      : `/boards/${params.boardId}/cards`
    
    const queryParams = new URLSearchParams({ key, token })
    const response = await fetch(`https://api.trello.com/1${endpoint}?${queryParams.toString()}`, {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list cards: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        cards: data || [],
      },
    }
  }

  private async updateCard(key: string, token: string, params: any): Promise<ConnectorActionResult> {
    const { cardId, ...updateData } = params
    const queryParams = new URLSearchParams({ key, token })
    if (updateData.name) queryParams.set('name', updateData.name)
    if (updateData.desc) queryParams.set('desc', updateData.desc)
    if (updateData.dueDate) queryParams.set('due', updateData.dueDate)
    if (updateData.idList) queryParams.set('idList', updateData.idList)

    const response = await fetch(`https://api.trello.com/1/cards/${cardId}?${queryParams.toString()}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to update card: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        cardId: data.id,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ cardId }),
          timestamp: new Date().toISOString(),
          description: `Card updated`,
        },
      },
    }
  }

  private async createBoard(key: string, token: string, params: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams({
      key,
      token,
      name: params.name,
    })
    if (params.desc) queryParams.set('desc', params.desc)
    if (params.defaultLists !== undefined) queryParams.set('defaultLists', params.defaultLists.toString())

    const response = await fetch(`https://api.trello.com/1/boards?${queryParams.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to create board: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        boardId: data.id,
        boardName: data.name,
        boardUrl: data.url,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ boardId: data.id, url: data.url }),
          timestamp: new Date().toISOString(),
          description: `Board created: ${params.name}`,
        },
      },
    }
  }

  private async listBoards(key: string, token: string): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams({ key, token })
    const response = await fetch(`https://api.trello.com/1/members/me/boards?${queryParams.toString()}`, {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list boards: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        boards: data || [],
      },
    }
  }
}
