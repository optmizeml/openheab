/**
 * Google Drive/Docs Capabilities
 * Phase 1: Office Work Pack
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { createClient } from '@/lib/supabase/server'

// Drive Create Doc from Template
export const driveCreateDocFromTemplate = defineCapability({
  id: 'drive.create_doc_from_template',
  description: 'Create Google Doc from template',
  inputSchema: z.object({
    templateId: z.string().optional(),
    title: z.string(),
    content: z.string().optional(),
  }),
  outputSchema: z.object({
    docId: z.string(),
    docUrl: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_drive',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Google Drive not connected',
        requiresIntegration: 'google_drive',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create document: ${input.title}`,
      description: input.content ? `Content: ${input.content.substring(0, 100)}...` : 'New document',
      riskLevel: 'low',
      actionType: 'file',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Drive not connected')
    }

    const drive = google.drive({ version: 'v3', auth: oauth2Client })
    const docs = google.docs({ version: 'v1', auth: oauth2Client })

    // Create new document
    const doc = await docs.documents.create({
      requestBody: {
        title: input.title,
      },
    })

    const docId = doc.data.documentId || ''

    // If content provided, insert it
    if (input.content) {
      await docs.documents.batchUpdate({
        documentId: docId,
        requestBody: {
          requests: [{
            insertText: {
              location: { index: 1 },
              text: input.content,
            },
          }],
        },
      })
    }

    // Get document URL
    const docUrl = `https://docs.google.com/document/d/${docId}/edit`

    return {
      docId,
      docUrl,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `drive_create_doc_${input.title}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'drive.create_doc_from_template',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
      },
      result: output ? {
        docId: output.docId,
        created: output.created,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// Drive Update Doc
export const driveUpdateDoc = defineCapability({
  id: 'drive.update_doc',
  description: 'Update Google Doc',
  inputSchema: z.object({
    docId: z.string(),
    action: z.enum(['append', 'replace']),
    content: z.string(),
    section: z.string().optional(),
  }),
  outputSchema: z.object({
    docId: z.string(),
    updated: z.boolean(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'google_drive',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Google Drive not connected',
        requiresIntegration: 'google_drive',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Update document: ${input.docId}`,
      description: `${input.action === 'append' ? 'Append' : 'Replace'} content`,
      content: input.content.substring(0, 200),
      riskLevel: 'medium',
      actionType: 'file',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Drive not connected')
    }

    const docs = google.docs({ version: 'v1', auth: oauth2Client })

    if (input.action === 'append') {
      // Get document to find end index
      const doc = await docs.documents.get({ documentId: input.docId })
      const endIndex = doc.data.body?.content?.[doc.data.body.content.length - 1]?.endIndex || 1

      await docs.documents.batchUpdate({
        documentId: input.docId,
        requestBody: {
          requests: [{
            insertText: {
              location: { index: endIndex - 1 },
              text: '\n' + input.content,
            },
          }],
        },
      })
    } else {
      // Replace: clear and insert
      const doc = await docs.documents.get({ documentId: input.docId })
      const endIndex = doc.data.body?.content?.[doc.data.body.content.length - 1]?.endIndex || 1

      await docs.documents.batchUpdate({
        documentId: input.docId,
        requestBody: {
          requests: [
            {
              deleteContentRange: {
                range: {
                  startIndex: 1,
                  endIndex: endIndex - 1,
                },
              },
            },
            {
              insertText: {
                location: { index: 1 },
                text: input.content,
              },
            },
          ],
        },
      })
    }

    return {
      docId: input.docId,
      updated: true,
    }
  },

  idempotencyKey(context, input) {
    return `drive_update_doc_${input.docId}_${input.action}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'drive.update_doc',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        docId: input.docId,
        action: input.action,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Drive Upload File
export const driveUploadFile = defineCapability({
  id: 'drive.upload_file',
  description: 'Upload file to Google Drive',
  inputSchema: z.object({
    filepath: z.string(),
    filename: z.string(),
    folderId: z.string().optional(),
    mimeType: z.string().optional(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    fileUrl: z.string(),
    uploaded: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_drive',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Google Drive not connected',
        requiresIntegration: 'google_drive',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Upload file: ${input.filename}`,
      description: `From: ${input.filepath}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Drive not connected')
    }

    const drive = google.drive({ version: 'v3', auth: oauth2Client })

    // Read file (this would need to be implemented based on where file is stored)
    // For now, assume file is accessible via filepath
    const fs = await import('fs/promises')
    const fileContent = await fs.readFile(input.filepath)

    const fileMetadata = {
      name: input.filename,
      parents: input.folderId ? [input.folderId] : undefined,
    }

    const media = {
      mimeType: input.mimeType || 'application/octet-stream',
      body: fileContent,
    }

    const result = await drive.files.create({
      requestBody: fileMetadata,
      media,
      fields: 'id, webViewLink',
    })

    return {
      fileId: result.data.id || '',
      fileUrl: result.data.webViewLink || '',
      uploaded: true,
    }
  },

  idempotencyKey(context, input) {
    return `drive_upload_${input.filename}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'drive.upload_file',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        filename: input.filename,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Drive Share File Permissions
export const driveShareFilePermissions = defineCapability({
  id: 'drive.share_file_permissions',
  description: 'Share file with permissions',
  inputSchema: z.object({
    fileId: z.string(),
    email: z.string().email(),
    role: z.enum(['reader', 'writer', 'commenter']),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    shared: z.boolean(),
    permissionId: z.string().optional(),
  }),
  riskLevel: 'medium',
  requires: [{
    provider: 'google_drive',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Google Drive not connected',
        requiresIntegration: 'google_drive',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Share file with ${input.email}`,
      description: `Role: ${input.role}`,
      recipient: input.email,
      riskLevel: 'medium',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Drive not connected')
    }

    const drive = google.drive({ version: 'v3', auth: oauth2Client })

    const result = await drive.permissions.create({
      fileId: input.fileId,
      requestBody: {
        role: input.role,
        type: 'user',
        emailAddress: input.email,
      },
      fields: 'id',
    })

    return {
      fileId: input.fileId,
      shared: true,
      permissionId: result.data.id || undefined,
    }
  },

  idempotencyKey(context, input) {
    return `drive_share_${input.fileId}_${input.email}_${input.role}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'drive.share_file_permissions',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
        email: input.email,
        role: input.role,
      },
      result: output,
      error,
      riskLevel: 'medium',
    }
  },
})

// Drive Create Folder
export const driveCreateFolder = defineCapability({
  id: 'drive.create_folder',
  description: 'Create folder in Google Drive',
  inputSchema: z.object({
    name: z.string(),
    parentFolderId: z.string().optional(),
  }),
  outputSchema: z.object({
    folderId: z.string(),
    folderUrl: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_drive',
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: oauth } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'google')
      .eq('status', 'connected')
      .single()

    if (!oauth || !oauth.refresh_token) {
      return {
        allowed: false,
        reason: 'Google Drive not connected',
        requiresIntegration: 'google_drive',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create folder: ${input.name}`,
      description: input.parentFolderId ? `In folder: ${input.parentFolderId}` : 'In root',
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Drive not connected')
    }

    const drive = google.drive({ version: 'v3', auth: oauth2Client })

    const result = await drive.files.create({
      requestBody: {
        name: input.name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: input.parentFolderId ? [input.parentFolderId] : undefined,
      },
      fields: 'id, webViewLink',
    })

    return {
      folderId: result.data.id || '',
      folderUrl: result.data.webViewLink || '',
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `drive_create_folder_${input.name}_${input.parentFolderId || 'root'}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'drive.create_folder',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        name: input.name,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})
