/**
 * Google Sheets Capabilities
 * Phase 1: Office Work Pack
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import { createClient } from '@/lib/supabase/server'

// Sheets Create Sheet
export const sheetsCreateSheet = defineCapability({
  id: 'sheets.create_sheet',
  description: 'Create Google Sheet',
  inputSchema: z.object({
    title: z.string(),
    headers: z.array(z.string()).optional(),
  }),
  outputSchema: z.object({
    sheetId: z.string(),
    sheetUrl: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_sheets',
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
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
        reason: 'Google Sheets not connected',
        requiresIntegration: 'google_sheets',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create spreadsheet: ${input.title}`,
      description: input.headers ? `Headers: ${input.headers.join(', ')}` : 'New spreadsheet',
      riskLevel: 'low',
      actionType: 'file',
      editable: true,
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Sheets not connected')
    }

    const sheets = google.sheets({ version: 'v4', auth: oauth2Client })
    const drive = google.drive({ version: 'v3', auth: oauth2Client })

    // Create spreadsheet
    const spreadsheet = await sheets.spreadsheets.create({
      requestBody: {
        properties: {
          title: input.title,
        },
        sheets: [{
          properties: {
            title: 'Sheet1',
          },
        }],
      },
    })

    const sheetId = spreadsheet.data.spreadsheetId || ''

    // Add headers if provided
    if (input.headers && input.headers.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: sheetId,
        range: 'Sheet1!A1',
        valueInputOption: 'RAW',
        requestBody: {
          values: [input.headers],
        },
      })
    }

    // Get sheet URL
    const file = await drive.files.get({
      fileId: sheetId,
      fields: 'webViewLink',
    })

    return {
      sheetId,
      sheetUrl: file.data.webViewLink || `https://docs.google.com/spreadsheets/d/${sheetId}/edit`,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `sheets_create_${input.title}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'sheets.create_sheet',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Sheets Append Rows
export const sheetsAppendRows = defineCapability({
  id: 'sheets.append_rows',
  description: 'Append rows to sheet',
  inputSchema: z.object({
    sheetId: z.string(),
    range: z.string().optional(), // e.g., "Sheet1!A1"
    rows: z.array(z.array(z.union([z.string(), z.number()]))),
  }),
  outputSchema: z.object({
    sheetId: z.string(),
    appended: z.number(),
    updatedRange: z.string().optional(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_sheets',
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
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
        reason: 'Google Sheets not connected',
        requiresIntegration: 'google_sheets',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Append ${input.rows.length} row${input.rows.length !== 1 ? 's' : ''} to sheet`,
      description: `Sheet: ${input.sheetId}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Sheets not connected')
    }

    const sheets = google.sheets({ version: 'v4', auth: oauth2Client })

    const range = input.range || 'Sheet1!A1'

    const result = await sheets.spreadsheets.values.append({
      spreadsheetId: input.sheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: {
        values: input.rows,
      },
    })

    return {
      sheetId: input.sheetId,
      appended: input.rows.length,
      updatedRange: result.data.updates?.updatedRange || undefined,
    }
  },

  idempotencyKey(context, input) {
    return `sheets_append_${input.sheetId}_${input.rows.length}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'sheets.append_rows',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        sheetId: input.sheetId,
        rowCount: input.rows.length,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Sheets Update Cells
export const sheetsUpdateCells = defineCapability({
  id: 'sheets.update_cells',
  description: 'Update cells in sheet',
  inputSchema: z.object({
    sheetId: z.string(),
    range: z.string(), // e.g., "Sheet1!A1:B2"
    values: z.array(z.array(z.union([z.string(), z.number()]))),
  }),
  outputSchema: z.object({
    sheetId: z.string(),
    updated: z.number(),
    updatedRange: z.string().optional(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_sheets',
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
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
        reason: 'Google Sheets not connected',
        requiresIntegration: 'google_sheets',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Update cells in sheet`,
      description: `Range: ${input.range}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Sheets not connected')
    }

    const sheets = google.sheets({ version: 'v4', auth: oauth2Client })

    const result = await sheets.spreadsheets.values.update({
      spreadsheetId: input.sheetId,
      range: input.range,
      valueInputOption: 'RAW',
      requestBody: {
        values: input.values,
      },
    })

    const updatedCount = input.values.reduce((sum, row) => sum + row.length, 0)

    return {
      sheetId: input.sheetId,
      updated: updatedCount,
      updatedRange: result.data.updatedRange || undefined,
    }
  },

  idempotencyKey(context, input) {
    return `sheets_update_${input.sheetId}_${input.range}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'sheets.update_cells',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        sheetId: input.sheetId,
        range: input.range,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Sheets Export CSV
export const sheetsExportCsv = defineCapability({
  id: 'sheets.export_csv',
  description: 'Export sheet as CSV',
  inputSchema: z.object({
    sheetId: z.string(),
    range: z.string().optional(),
  }),
  outputSchema: z.object({
    sheetId: z.string(),
    csvData: z.string(),
    exported: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'google_sheets',
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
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
        reason: 'Google Sheets not connected',
        requiresIntegration: 'google_sheets',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Export sheet as CSV`,
      description: `Sheet: ${input.sheetId}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      throw new Error('Google Sheets not connected')
    }

    const sheets = google.sheets({ version: 'v4', auth: oauth2Client })

    const range = input.range || 'Sheet1'

    const result = await sheets.spreadsheets.values.get({
      spreadsheetId: input.sheetId,
      range,
    })

    // Convert to CSV
    const rows = result.data.values || []
    const csvData = rows.map(row => 
      row.map(cell => {
        const str = String(cell)
        // Escape quotes and wrap in quotes if contains comma, quote, or newline
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`
        }
        return str
      }).join(',')
    ).join('\n')

    return {
      sheetId: input.sheetId,
      csvData,
      exported: true,
    }
  },

  idempotencyKey(context, input) {
    return `sheets_export_${input.sheetId}_${input.range || 'all'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'sheets.export_csv',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        sheetId: input.sheetId,
      },
      result: output ? {
        exported: output.exported,
        csvLength: output.csvData?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
