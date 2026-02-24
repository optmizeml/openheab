/**
 * Jira Connector
 * 
 * Project management via Jira API
 * Supports OAuth authentication
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorActionResult, ConnectorCapability } from '../types'

export class JiraConnector extends OAuthConnector {
  constructor() {
    super(
      'jira',
      'Jira',
      'Project management: Issues, Projects, Sprints',
      {
        provider: 'jira',
        scopes: ['read:jira-work', 'write:jira-work', 'read:jira-user', 'manage:jira-project'],
        clientId: process.env.JIRA_CLIENT_ID || '',
        clientSecret: process.env.JIRA_CLIENT_SECRET || '',
        redirectUri: process.env.JIRA_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return [
      {
        id: 'jira:create_issue',
        name: 'Create Issue',
        description: 'Create a new Jira issue',
        inputSchema: {
          type: 'object',
          properties: {
            projectKey: { type: 'string', description: 'Project key (e.g., PROJ)' },
            summary: { type: 'string', description: 'Issue summary/title' },
            description: { type: 'string', description: 'Issue description' },
            issueType: { type: 'string', description: 'Issue type (Bug, Story, Task, etc.)' },
            assignee: { type: 'string', description: 'Assignee account ID' },
            priority: { type: 'string', description: 'Priority (Highest, High, Medium, Low, Lowest)' },
            labels: { type: 'array', items: { type: 'string' } },
          },
          required: ['projectKey', 'summary', 'issueType'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            issueId: { type: 'string' },
            issueKey: { type: 'string' },
            issueUrl: { type: 'string' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'jira:update_issue',
        name: 'Update Issue',
        description: 'Update an existing Jira issue',
        inputSchema: {
          type: 'object',
          properties: {
            issueKey: { type: 'string', description: 'Issue key (e.g., PROJ-123)' },
            summary: { type: 'string' },
            description: { type: 'string' },
            status: { type: 'string' },
            assignee: { type: 'string' },
            priority: { type: 'string' },
            labels: { type: 'array', items: { type: 'string' } },
          },
          required: ['issueKey'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            issueId: { type: 'string' },
            issueKey: { type: 'string' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'jira:get_issue',
        name: 'Get Issue',
        description: 'Retrieve issue details',
        inputSchema: {
          type: 'object',
          properties: {
            issueKey: { type: 'string', description: 'Issue key (e.g., PROJ-123)' },
          },
          required: ['issueKey'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            issue: { type: 'object' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'jira:list_issues',
        name: 'List Issues',
        description: 'List issues in a project or by JQL query',
        inputSchema: {
          type: 'object',
          properties: {
            projectKey: { type: 'string' },
            jql: { type: 'string', description: 'JQL query string' },
            maxResults: { type: 'number', default: 50 },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            issues: { type: 'array' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'jira:create_project',
        name: 'Create Project',
        description: 'Create a new Jira project',
        inputSchema: {
          type: 'object',
          properties: {
            key: { type: 'string', description: 'Project key (e.g., PROJ)' },
            name: { type: 'string', description: 'Project name' },
            projectTypeKey: { type: 'string', description: 'Project type (software, business, service_desk)' },
            leadAccountId: { type: 'string', description: 'Project lead account ID' },
          },
          required: ['key', 'name', 'projectTypeKey'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            projectId: { type: 'string' },
            projectKey: { type: 'string' },
            projectUrl: { type: 'string' },
          },
        },
        riskLevel: 'medium' as const,
        requiresApproval: true,
      },
      {
        id: 'jira:list_projects',
        name: 'List Projects',
        description: 'List all accessible projects',
        inputSchema: {
          type: 'object',
          properties: {
            expand: { type: 'string' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            projects: { type: 'array' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
    ]
  }

  private async getAccessToken(userId: string): Promise<string | null> {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'jira')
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
      const response = await fetch('https://auth.atlassian.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        .eq('provider', 'jira')

      return data.access_token
    } catch (error) {
      console.error('Failed to refresh Jira token:', error)
      return null
    }
  }

  private async getBaseUrl(userId: string): Promise<string> {
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('metadata')
      .eq('user_id', userId)
      .eq('provider', 'jira')
      .single()

    return (data?.metadata as any)?.site_url || process.env.JIRA_BASE_URL || 'https://your-domain.atlassian.net'
  }

  protected async executeProviderAction(
    userId: string,
    action: string,
    payload: any
  ): Promise<any> {
    const accessToken = await this.getAccessToken(userId)
    if (!accessToken) {
      throw new Error('Jira not connected. Please connect in account settings.')
    }

    const baseUrl = await this.getBaseUrl(userId)

    switch (action) {
      case 'jira:create_issue':
        return await this.createIssue(baseUrl, accessToken, payload)
      case 'jira:update_issue':
        return await this.updateIssue(baseUrl, accessToken, payload)
      case 'jira:get_issue':
        return await this.getIssue(baseUrl, accessToken, payload)
      case 'jira:list_issues':
        return await this.listIssues(baseUrl, accessToken, payload)
      case 'jira:create_project':
        return await this.createProject(baseUrl, accessToken, payload)
      case 'jira:list_projects':
        return await this.listProjects(baseUrl, accessToken, payload)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async createIssue(baseUrl: string, accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`${baseUrl}/rest/api/3/issue`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          project: { key: params.projectKey },
          summary: params.summary,
          description: params.description ? {
            type: 'doc',
            version: 1,
            content: [{ type: 'paragraph', content: [{ type: 'text', text: params.description }] }],
          } : undefined,
          issuetype: { name: params.issueType },
          ...(params.assignee ? { assignee: { accountId: params.assignee } } : {}),
          ...(params.priority ? { priority: { name: params.priority } } : {}),
          ...(params.labels ? { labels: params.labels } : {}),
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create issue: ${error.errorMessages?.join(', ') || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        issueId: data.id,
        issueKey: data.key,
        issueUrl: `${baseUrl}/browse/${data.key}`,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ issueKey: data.key, issueId: data.id }),
          timestamp: new Date().toISOString(),
          description: `Issue created: ${data.key}`,
        },
      },
    }
  }

  private async updateIssue(baseUrl: string, accessToken: string, params: any): Promise<ConnectorActionResult> {
    const { issueKey, ...updateFields } = params
    const fields: any = {}
    
    if (updateFields.summary) fields.summary = updateFields.summary
    if (updateFields.description) {
      fields.description = {
        type: 'doc',
        version: 1,
        content: [{ type: 'paragraph', content: [{ type: 'text', text: updateFields.description }] }],
      }
    }
    if (updateFields.assignee) fields.assignee = { accountId: updateFields.assignee }
    if (updateFields.priority) fields.priority = { name: updateFields.priority }
    if (updateFields.labels) fields.labels = updateFields.labels

    const response = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update issue: ${error.errorMessages?.join(', ') || response.statusText}`)
    }

    if (updateFields.status) {
      await this.transitionIssue(baseUrl, accessToken, issueKey, updateFields.status)
    }
    
    return {
      success: true,
      result: {
        issueKey,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ issueKey }),
          timestamp: new Date().toISOString(),
          description: `Issue updated: ${issueKey}`,
        },
      },
    }
  }

  private async getIssue(baseUrl: string, accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`${baseUrl}/rest/api/3/issue/${params.issueKey}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to get issue: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        issue: data,
      },
    }
  }

  private async listIssues(baseUrl: string, accessToken: string, params: any): Promise<ConnectorActionResult> {
    let jql = params.jql || ''
    if (params.projectKey && !jql) {
      jql = `project = ${params.projectKey}`
    }
    
    const queryParams = new URLSearchParams()
    queryParams.set('jql', jql)
    if (params.maxResults) {
      queryParams.set('maxResults', params.maxResults.toString())
    }

    const response = await fetch(`${baseUrl}/rest/api/3/search?${queryParams.toString()}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list issues: ${response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        issues: data.issues || [],
        total: data.total || 0,
      },
    }
  }

  private async createProject(baseUrl: string, accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch(`${baseUrl}/rest/api/3/project`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        key: params.key,
        name: params.name,
        projectTypeKey: params.projectTypeKey,
        leadAccountId: params.leadAccountId,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create project: ${error.errorMessages?.join(', ') || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        projectId: data.id,
        projectKey: data.key,
        projectUrl: `${baseUrl}/browse/${data.key}`,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ projectId: data.id, projectKey: data.key }),
          timestamp: new Date().toISOString(),
          description: `Project created: ${params.name}`,
        },
      },
    }
  }

  private async listProjects(baseUrl: string, accessToken: string, params?: any): Promise<ConnectorActionResult> {
    const queryParams = new URLSearchParams()
    if (params?.expand) {
      queryParams.set('expand', params.expand)
    }

    const url = queryParams.toString() 
      ? `${baseUrl}/rest/api/3/project?${queryParams.toString()}`
      : `${baseUrl}/rest/api/3/project`

    const response = await fetch(url, {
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
        projects: Array.isArray(data) ? data : [],
      },
    }
  }

  private async transitionIssue(baseUrl: string, accessToken: string, issueKey: string, statusName: string): Promise<void> {
    const transitionsResponse = await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}/transitions`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!transitionsResponse.ok) {
      return
    }

    const transitionsData = await transitionsResponse.json()
    const transitions = transitionsData.transitions || []
    
    const transition = transitions.find((t: any) => 
      t.to.name.toLowerCase() === statusName.toLowerCase()
    )
    
    if (transition) {
      await fetch(`${baseUrl}/rest/api/3/issue/${issueKey}/transitions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transition: { id: transition.id },
        }),
      })
    }
  }
}
