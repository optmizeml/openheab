/**
 * Dropbox Connector
 * 
 * File storage and management via Dropbox API
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorActionResult, ConnectorCapability } from '../types'

export class DropboxConnector extends OAuthConnector {
  constructor() {
    super(
      'dropbox',
      'Dropbox',
      'File storage: Upload, Download, Share, Manage files',
      {
        provider: 'dropbox',
        scopes: ['files.content.read', 'files.content.write', 'files.metadata.read', 'files.metadata.write', 'sharing.write'],
        clientId: process.env.DROPBOX_CLIENT_ID || '',
        clientSecret: process.env.DROPBOX_CLIENT_SECRET || '',
        redirectUri: process.env.DROPBOX_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return [
      {
        id: 'dropbox:upload_file',
        name: 'Upload File',
        description: 'Upload a file to Dropbox',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Destination path (e.g., /folder/file.txt)' },
            content: { type: 'string', description: 'File content (base64 or text)' },
            mode: { type: 'string', enum: ['add', 'overwrite', 'update'], default: 'add' },
          },
          required: ['path', 'content'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            fileId: { type: 'string' },
            path: { type: 'string' },
            fileUrl: { type: 'string' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
      {
        id: 'dropbox:download_file',
        name: 'Download File',
        description: 'Download a file from Dropbox',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File path (e.g., /folder/file.txt)' },
          },
          required: ['path'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            content: { type: 'string' },
            metadata: { type: 'object' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
      {
        id: 'dropbox:list_files',
        name: 'List Files',
        description: 'List files and folders in a directory',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Directory path (default: /)', default: '/' },
            recursive: { type: 'boolean', default: false },
            limit: { type: 'number', default: 100 },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            entries: { type: 'array' },
            hasMore: { type: 'boolean' },
            cursor: { type: 'string' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
      {
        id: 'dropbox:create_folder',
        name: 'Create Folder',
        description: 'Create a new folder',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Folder path (e.g., /folder/new-folder)' },
            autorename: { type: 'boolean', default: false },
          },
          required: ['path'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            folderId: { type: 'string' },
            path: { type: 'string' },
          },
        },
        riskLevel: 'low' as const,
        requiresApproval: false,
      },
      {
        id: 'dropbox:delete_file',
        name: 'Delete File/Folder',
        description: 'Delete a file or folder',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File or folder path' },
          },
          required: ['path'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            deleted: { type: 'boolean' },
            path: { type: 'string' },
          },
        },
        riskLevel: 'high' as const,
        requiresApproval: true,
      },
      {
        id: 'dropbox:share_file',
        name: 'Share File/Folder',
        description: 'Create a shareable link for a file or folder',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File or folder path' },
            settings: {
              type: 'object',
              properties: {
                requested_visibility: { type: 'string', enum: ['public', 'team_only', 'password'], default: 'public' },
                link_password: { type: 'string' },
                expires: { type: 'string', description: 'Expiration date (ISO 8601)' },
              },
            },
          },
          required: ['path'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            url: { type: 'string' },
            path: { type: 'string' },
          },
        },
        riskLevel: 'medium' as const,
        requiresApproval: false,
      },
      {
        id: 'dropbox:get_metadata',
        name: 'Get File Metadata',
        description: 'Get metadata for a file or folder',
        inputSchema: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'File or folder path' },
            includeMediaInfo: { type: 'boolean', default: false },
          },
          required: ['path'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            metadata: { type: 'object' },
          },
        },
        riskLevel: 'low' as const,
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
      .eq('provider', 'dropbox')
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
      const response = await fetch('https://api.dropbox.com/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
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
        .eq('provider', 'dropbox')

      return data.access_token
    } catch (error) {
      console.error('Failed to refresh Dropbox token:', error)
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
      throw new Error('Dropbox not connected. Please connect in account settings.')
    }

    switch (action) {
      case 'dropbox:upload_file':
        return await this.uploadFile(accessToken, payload)
      case 'dropbox:download_file':
        return await this.downloadFile(accessToken, payload)
      case 'dropbox:list_files':
        return await this.listFiles(accessToken, payload)
      case 'dropbox:create_folder':
        return await this.createFolder(accessToken, payload)
      case 'dropbox:delete_file':
        return await this.deleteFile(accessToken, payload)
      case 'dropbox:share_file':
        return await this.shareFile(accessToken, payload)
      case 'dropbox:get_metadata':
        return await this.getMetadata(accessToken, payload)
      default:
        throw new Error(`Unknown action: ${action}`)
    }
  }

  private async uploadFile(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const mode = params.mode || 'add'
    const modeMap: Record<string, string> = {
      add: 'add',
      overwrite: 'overwrite',
      update: 'update',
    }

    const fileContent = Buffer.from(params.content, params.content.includes('base64') ? 'base64' : 'utf-8')

    const response = await fetch('https://content.dropboxapi.com/2/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': JSON.stringify({
          path: params.path,
          mode: modeMap[mode],
          autorename: true,
          mute: false,
        }),
      },
      body: fileContent,
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to upload file: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    const shareUrl = await this.getShareableLink(accessToken, params.path)
    
    return {
      success: true,
      result: {
        fileId: data.id,
        path: data.path_display || params.path,
        fileUrl: shareUrl,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ path: params.path, fileId: data.id }),
          timestamp: new Date().toISOString(),
          description: `File uploaded: ${params.path}`,
        },
      },
    }
  }

  private async downloadFile(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Dropbox-API-Arg': JSON.stringify({
          path: params.path,
        }),
      },
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to download file: ${error.error_summary || response.statusText}`)
    }

    const content = await response.arrayBuffer()
    const metadataHeader = response.headers.get('dropbox-api-result')
    const metadata = metadataHeader ? JSON.parse(metadataHeader) : {}
    
    return {
      success: true,
      result: {
        content: Buffer.from(content).toString('base64'),
        metadata,
      },
    }
  }

  private async listFiles(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: params.path || '',
        recursive: params.recursive || false,
        limit: params.limit || 100,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to list files: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        entries: data.entries || [],
        hasMore: data.has_more || false,
        cursor: data.cursor || '',
      },
    }
  }

  private async createFolder(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://api.dropboxapi.com/2/files/create_folder_v2', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: params.path,
        autorename: params.autorename || false,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create folder: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        folderId: data.metadata?.id,
        path: data.metadata?.path_display || params.path,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ path: params.path, folderId: data.metadata?.id }),
          timestamp: new Date().toISOString(),
          description: `Folder created: ${params.path}`,
        },
      },
    }
  }

  private async deleteFile(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://api.dropboxapi.com/2/files/delete_v2', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: params.path,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to delete file: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        deleted: true,
        path: data.metadata?.path_display || params.path,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ path: params.path }),
          timestamp: new Date().toISOString(),
          description: `File/folder deleted: ${params.path}`,
        },
      },
    }
  }

  private async shareFile(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://api.dropboxapi.com/2/sharing/create_shared_link_with_settings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: params.path,
        settings: params.settings || {},
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to share file: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        url: data.url || '',
        path: params.path,
        proof: {
          type: 'action_result',
          value: JSON.stringify({ url: data.url, path: params.path }),
          timestamp: new Date().toISOString(),
          description: `Shareable link created: ${params.path}`,
        },
      },
    }
  }

  private async getMetadata(accessToken: string, params: any): Promise<ConnectorActionResult> {
    const response = await fetch('https://api.dropboxapi.com/2/files/get_metadata', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        path: params.path,
        include_media_info: params.includeMediaInfo || false,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to get metadata: ${error.error_summary || response.statusText}`)
    }

    const data = await response.json()
    
    return {
      success: true,
      result: {
        metadata: data,
      },
    }
  }

  private async getShareableLink(accessToken: string, path: string): Promise<string> {
    try {
      const shareResult = await this.shareFile(accessToken, { path })
      return shareResult.result?.url || ''
    } catch {
      return ''
    }
  }
}
