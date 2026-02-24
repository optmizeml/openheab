/**
 * GitHub Connector
 * 
 * Native connector for GitHub operations:
 * - Repository management
 * - Issues
 * - Pull Requests
 * - Actions
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'

export class GitHubConnector extends OAuthConnector {
  constructor() {
    super(
      'github',
      'GitHub',
      'Repository, Issues, Pull Requests, Actions',
      {
        provider: 'github',
        scopes: ['repo', 'issues', 'pull_requests', 'workflow'],
        clientId: process.env.GITHUB_CLIENT_ID || '',
        clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
        redirectUri: process.env.GITHUB_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return this.getCapabilities()
  }

  private getCapabilities(): ConnectorCapability[] {
    return [
      // Repository capabilities
      {
        id: 'create_repository',
        name: 'Create Repository',
        description: 'Create a new GitHub repository',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Repository name' },
            description: { type: 'string', description: 'Repository description' },
            private: { type: 'boolean', default: false, description: 'Make repository private' },
            autoInit: { type: 'boolean', default: true, description: 'Initialize with README' },
          },
          required: ['name'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            fullName: { type: 'string' },
            htmlUrl: { type: 'string' },
            cloneUrl: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_repositories',
        name: 'List Repositories',
        description: 'List user repositories',
        inputSchema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['all', 'owner', 'member'], default: 'all' },
            sort: { type: 'string', enum: ['created', 'updated', 'pushed', 'full_name'], default: 'updated' },
            direction: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
            perPage: { type: 'number', default: 30, maximum: 100 },
          },
        },
        outputSchema: {
          type: 'array',
          items: { type: 'object' },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // Issue capabilities
      {
        id: 'create_issue',
        name: 'Create Issue',
        description: 'Create a new issue',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            title: { type: 'string', description: 'Issue title' },
            body: { type: 'string', description: 'Issue body' },
            labels: { type: 'array', items: { type: 'string' }, description: 'Issue labels' },
            assignees: { type: 'array', items: { type: 'string' }, description: 'Assignee usernames' },
          },
          required: ['owner', 'repo', 'title'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            number: { type: 'number' },
            htmlUrl: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: true,
      },
      {
        id: 'list_issues',
        name: 'List Issues',
        description: 'List issues in a repository',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            state: { type: 'string', enum: ['open', 'closed', 'all'], default: 'open' },
            labels: { type: 'string', description: 'Comma-separated label names' },
            perPage: { type: 'number', default: 30, maximum: 100 },
          },
          required: ['owner', 'repo'],
        },
        outputSchema: {
          type: 'array',
          items: { type: 'object' },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // Pull Request capabilities
      {
        id: 'create_pull_request',
        name: 'Create Pull Request',
        description: 'Create a new pull request',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            title: { type: 'string', description: 'PR title' },
            body: { type: 'string', description: 'PR body' },
            head: { type: 'string', description: 'Branch to merge from' },
            base: { type: 'string', description: 'Branch to merge into', default: 'main' },
            draft: { type: 'boolean', default: false, description: 'Create as draft' },
          },
          required: ['owner', 'repo', 'title', 'head', 'base'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            number: { type: 'number' },
            htmlUrl: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_pull_requests',
        name: 'List Pull Requests',
        description: 'List pull requests in a repository',
        inputSchema: {
          type: 'object',
          properties: {
            owner: { type: 'string', description: 'Repository owner' },
            repo: { type: 'string', description: 'Repository name' },
            state: { type: 'string', enum: ['open', 'closed', 'all'], default: 'open' },
            perPage: { type: 'number', default: 30, maximum: 100 },
          },
          required: ['owner', 'repo'],
        },
        outputSchema: {
          type: 'array',
          items: { type: 'object' },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
    ]
  }

  protected async executeProviderAction(userId: string, action: string, payload: any): Promise<any> {
    const accessToken = await this.getAccessToken(userId)
    if (!accessToken) {
      throw new Error('GitHub not connected. Please connect in account settings.')
    }

    const apiUrl = 'https://api.github.com'

    switch (action) {
      case 'create_repository':
        return this.createRepository(apiUrl, accessToken, payload)
      case 'list_repositories':
        return this.listRepositories(apiUrl, accessToken, payload)
      case 'create_issue':
        return this.createIssue(apiUrl, accessToken, payload)
      case 'list_issues':
        return this.listIssues(apiUrl, accessToken, payload)
      case 'create_pull_request':
        return this.createPullRequest(apiUrl, accessToken, payload)
      case 'list_pull_requests':
        return this.listPullRequests(apiUrl, accessToken, payload)
      default:
        throw new Error(`Action ${action} not implemented for GitHub`)
    }
  }

  private async getAccessToken(userId: string): Promise<string | null> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'github')
      .single()

    if (!data || !data.access_token) {
      return null
    }

    // GitHub tokens don't expire, but check if revoked
    return data.access_token
  }

  private async createRepository(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/user/repos`, {
      method: 'POST',
      headers: {
        Authorization: `token ${accessToken}`,
        Accept: 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: payload.name,
        description: payload.description,
        private: payload.private || false,
        auto_init: payload.autoInit !== false,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create repository: ${error.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      fullName: result.full_name,
      htmlUrl: result.html_url,
      cloneUrl: result.clone_url,
    }
  }

  private async listRepositories(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const type = payload.type || 'all'
    const sort = payload.sort || 'updated'
    const direction = payload.direction || 'desc'
    const perPage = Math.min(payload.perPage || 30, 100)

    const response = await fetch(
      `${apiUrl}/user/repos?type=${type}&sort=${sort}&direction=${direction}&per_page=${perPage}`,
      {
        headers: {
          Authorization: `token ${accessToken}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Failed to list repositories: ${response.statusText}`)
    }

    return await response.json()
  }

  private async createIssue(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/repos/${payload.owner}/${payload.repo}/issues`, {
      method: 'POST',
      headers: {
        Authorization: `token ${accessToken}`,
        Accept: 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: payload.title,
        body: payload.body,
        labels: payload.labels,
        assignees: payload.assignees,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create issue: ${error.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      number: result.number,
      htmlUrl: result.html_url,
    }
  }

  private async listIssues(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const state = payload.state || 'open'
    const perPage = Math.min(payload.perPage || 30, 100)
    const labels = payload.labels ? `&labels=${encodeURIComponent(payload.labels)}` : ''

    const response = await fetch(
      `${apiUrl}/repos/${payload.owner}/${payload.repo}/issues?state=${state}&per_page=${perPage}${labels}`,
      {
        headers: {
          Authorization: `token ${accessToken}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Failed to list issues: ${response.statusText}`)
    }

    return await response.json()
  }

  private async createPullRequest(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/repos/${payload.owner}/${payload.repo}/pulls`, {
      method: 'POST',
      headers: {
        Authorization: `token ${accessToken}`,
        Accept: 'application/vnd.github.v3+json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: payload.title,
        body: payload.body,
        head: payload.head,
        base: payload.base || 'main',
        draft: payload.draft || false,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create pull request: ${error.message || response.statusText}`)
    }

    const result = await response.json()
    return {
      id: result.id,
      number: result.number,
      htmlUrl: result.html_url,
    }
  }

  private async listPullRequests(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const state = payload.state || 'open'
    const perPage = Math.min(payload.perPage || 30, 100)

    const response = await fetch(
      `${apiUrl}/repos/${payload.owner}/${payload.repo}/pulls?state=${state}&per_page=${perPage}`,
      {
        headers: {
          Authorization: `token ${accessToken}`,
          Accept: 'application/vnd.github.v3+json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Failed to list pull requests: ${response.statusText}`)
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
      const proof = this.generateProof(
        `github_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.id?.toString() || result.number?.toString(),
        result.htmlUrl
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
