/**
 * Office File Capabilities (DOCX/PPTX/XLSX)
 * 
 * PHASE 5: File actions for Microsoft Office formats
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../engine'

// Parse DOCX
export const fileParseDocx = defineCapability({
  id: 'file.parse_docx',
  description: 'Extract text and structure from DOCX file',
  inputSchema: z.object({
    fileId: z.string(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    text: z.string(),
    paragraphs: z.array(z.string()).optional(),
    metadata: z.object({
      title: z.string().optional(),
      author: z.string().optional(),
      created: z.string().optional(),
    }).optional(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    // Requires: npm install mammoth or docx
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract text from DOCX`,
      description: `File: ${input.fileId}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    // Download file from storage
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('user-files')
      .download(input.fileId)

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file: ${downloadError?.message}`)
    }

    // Parse DOCX (requires: npm install mammoth)
    try {
      // @ts-expect-error - mammoth may not be installed
      const mammoth = await import('mammoth')
      const arrayBuffer = await fileData.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      
      const result = await mammoth.extractRawText({ buffer })
      const htmlResult = await mammoth.convertToHtml({ buffer })

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Extracted text from DOCX`,
        data: { stepId: context.stepId, fileId: input.fileId },
      })

      return {
        fileId: input.fileId,
        text: result.value,
        paragraphs: result.value.split('\n\n').filter((p: string) => p.trim()),
        metadata: htmlResult.messages.length > 0 ? undefined : undefined, // Metadata extraction would go here
      }
    } catch (error: any) {
      if (error.message?.includes('mammoth')) {
        throw new Error('DOCX parsing requires mammoth library. Install with: npm install mammoth')
      }
      throw new Error(`DOCX parsing failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `file_parse_docx_${input.fileId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.parse_docx',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
      },
      result: output ? {
        textLength: output.text?.length || 0,
        paragraphCount: output.paragraphs?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// Parse PPTX
export const fileParsePptx = defineCapability({
  id: 'file.parse_pptx',
  description: 'Extract text from PPTX presentation',
  inputSchema: z.object({
    fileId: z.string(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    slides: z.array(z.object({
      slideNumber: z.number(),
      text: z.string(),
      notes: z.string().optional(),
    })),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    // Requires: npm install pptxgenjs or similar
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract text from PPTX`,
      description: `File: ${input.fileId}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('user-files')
      .download(input.fileId)

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file: ${downloadError?.message}`)
    }

    // Parse PPTX (requires: npm install pptxgenjs or officegen)
    // For now, use OpenAI vision as fallback
    try {
      const arrayBuffer = await fileData.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      const base64 = buffer.toString('base64')

      // Use OpenAI vision to extract text from PPTX
      const { getOpenAIClient } = await import('@/lib/openai')
      const openai = getOpenAIClient()

      // Note: This is a fallback. For production, use a proper PPTX parser
      throw new Error('PPTX parsing requires officegen or similar library. Install with: npm install officegen')
    } catch (error: any) {
      throw new Error(`PPTX parsing failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `file_parse_pptx_${input.fileId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.parse_pptx',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
      },
      result: output ? {
        slideCount: output.slides?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// Parse XLSX
export const fileParseXlsx = defineCapability({
  id: 'file.parse_xlsx',
  description: 'Parse XLSX spreadsheet',
  inputSchema: z.object({
    fileId: z.string(),
    sheetName: z.string().optional(), // Specific sheet to parse
  }),
  outputSchema: z.object({
    fileId: z.string(),
    sheets: z.array(z.object({
      name: z.string(),
      rows: z.array(z.record(z.any())),
      headers: z.array(z.string()).optional(),
    })),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    // Requires: npm install xlsx
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Parse XLSX spreadsheet`,
      description: `File: ${input.fileId}${input.sheetName ? `, Sheet: ${input.sheetName}` : ''}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()

    const { data: fileData, error: downloadError } = await supabase.storage
      .from('user-files')
      .download(input.fileId)

    if (downloadError || !fileData) {
      throw new Error(`Failed to download file: ${downloadError?.message}`)
    }

    // Parse XLSX (requires: npm install xlsx)
    try {
      // @ts-expect-error - xlsx may not be installed
      const XLSX = await import('xlsx')
      const arrayBuffer = await fileData.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      
      const workbook = XLSX.read(buffer, { type: 'buffer' })
      const sheets: Array<{ name: string; rows: Array<Record<string, any>>; headers?: string[] }> = []

      for (const sheetName of workbook.SheetNames) {
        if (input.sheetName && sheetName !== input.sheetName) {
          continue
        }

        const worksheet = workbook.Sheets[sheetName]
        const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][]

        if (jsonData.length === 0) {
          continue
        }

        // First row as headers
        const headers = jsonData[0] as string[]
        const rows = jsonData.slice(1).map(row => {
          const record: Record<string, any> = {}
          headers.forEach((header, i) => {
            record[header] = row[i] || ''
          })
          return record
        })

        sheets.push({
          name: sheetName,
          rows,
          headers,
        })
      }

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Parsed XLSX file`,
        data: { stepId: context.stepId, fileId: input.fileId, sheetCount: sheets.length },
      })

      return {
        fileId: input.fileId,
        sheets,
      }
    } catch (error: any) {
      if (error.message?.includes('xlsx')) {
        throw new Error('XLSX parsing requires xlsx library. Install with: npm install xlsx')
      }
      throw new Error(`XLSX parsing failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `file_parse_xlsx_${input.fileId}_${input.sheetName || 'all'}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.parse_xlsx',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
        sheetName: input.sheetName,
      },
      result: output ? {
        sheetCount: output.sheets?.length || 0,
        totalRows: output.sheets?.reduce((sum, sheet) => sum + (sheet.rows?.length || 0), 0) || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
