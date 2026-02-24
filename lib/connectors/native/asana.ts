/**
 * Asana Connector
 * 
 * Project management via Asana API
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorActionResult } from '../types'

export class AsanaConnector extends OAuthConnector {
  constructor() {
    super(
      'asana',
      'Asana',
      'Project management',
      {
        provider: 'asana',
        scopes: ['default'],
        clientId: process.env.ASANA_CLIENT_ID || '',
        clientSecret: process.env.ASANA_CLIENT_SECRET || '',
        redirectUri: process.env.ASANA_REDIRECT_URI || '',
      }
    )
  }

  private async getAccessToken(userId: string): Promise<string | null> {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'asana')
      .single()

    if (!data || !data.access_token) {
      return null
    }

    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      const refreshed = await this.refreshToken(userId, data.refresh_token)
      return refreshed || null
    }

    return data.access_token
  }

  private async refreshToken(userId: string, refreshToken: string): Promise<string | null> {
    try {
      const response = await fetch('https://app.asana.com/-/oauth_token', {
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
      const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString()

      const { createClient } = await import('@/lib/supabase/server')
      const supabase = await createClient()
      await supabase
        .from('oauth_connections')
        .update({
          access_token: data.access_token,
          refresh_token: data.refresh_token || refreshToken,
          expires_at: expiresAt,
          last_refreshed_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('provider', 'asana')

      return data.access_token
    } catch (error) {
      console.error('Failed to refresh Asana token:', error)
      return null
    }
  }

  protected async executeProviderAction(
    userId: string,
    action: string,
    payload: any
  ): Promise<any> {
    const accessToken = await this.getAccessToken(userId)
    if (!accessToken) {
      throw new Error('Asana not connected. Please connect in account settings.')
    }

    switch (action) {
      case 'asana:create_task':
        return await this.createTask(accessToken, payload)
      case 'asana:list_tasks':
        return await this.listTasks(accessToken, payload)
      case 'asana:update_task':
        return await this.updateTask(accessToken, payload)
      case 'asana:create_project':
        return await this.createProject(accessToken, payload)
      case 'asana:list_projects':
        return await this.listProjects(accessToken, payload)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async createTask(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://app.asana.com/api/1.0/tasks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: params,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create task: ${error.errors?.[0]?.message || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        taskId: data.data?.gid,
        taskName: data.data?.name,
        taskUrl: `https://app.asana.com/0/${params.projects?.[0] || ''}/${data.data?.gid}`,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ taskId: data.data?.gid }),
          timestamp: new Date().toISOString(),
          description: `Task created: ${params.name}`,
        },
      },
    }
  }

  private async listTasks(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams()
    if (params.project) queryParams.set('project', params.project)
    if (params.assignee) queryParams.set('assignee', params.assignee)
    if (params.workspace) queryParams.set('workspace', params.workspace)
    if (params.limit) queryParams.set('limit', params.limit.toString())

    const response = await fetch(`https://app.asana.com/api/1.0/tasks?${queryParams.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list tasks: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        tasks: data.data || [],
      },
    }
  }

  private async updateTask(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const { taskId, ...updateData } = params
    const response = await fetch(`https://app.asana.com/api/1.0/tasks/${taskId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: updateData,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update task: ${error.errors?.[0]?.message || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        taskId: data.data?.gid,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ taskId }),
          timestamp: new Date().toISOString(),
          description: `Task updated`,
        },
      },
    }
  }

  private async createProject(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://app.asana.com/api/1.0/projects', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: params,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create project: ${error.errors?.[0]?.message || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        projectId: data.data?.gid,
        projectName: data.data?.name,
        projectUrl: `https://app.asana.com/0/${data.data?.gid}`,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ projectId: data.data?.gid }),
          timestamp: new Date().toISOString(),
          description: `Project created: ${params.name}`,
        },
      },
    }
  }

  private async listProjects(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams()
    if (params.workspace) queryParams.set('workspace', params.workspace)
    if (params.team) queryParams.set('team', params.team)

    const response = await fetch(`https://app.asana.com/api/1.0/projects?${queryParams.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list projects: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        projects: data.data || [],
      },
    }
  }
}
