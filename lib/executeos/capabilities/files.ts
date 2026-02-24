/**
 * File Capabilities
 * Phase 3: Files & Document Processing
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../engine'

// File Upload
export const fileUpload = defineCapability({
  id: 'file.upload',
  description: 'Upload file to storage',
  inputSchema: z.object({
    filepath: z.string(),
    filename: z.string(),
    folder: z.string().optional(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    fileUrl: z.string(),
    uploaded: z.boolean(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Always available (uses Supabase Storage)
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
    const supabase = await createClient()
    const fs = await import('fs/promises')

    // Read file
    const fileBuffer = await fs.readFile(input.filepath)
    const fileBlob = new Blob([fileBuffer])

    // Upload to Supabase Storage
    const storagePath = input.folder ? `${input.folder}/${input.filename}` : input.filename

    const { data, error } = await supabase.storage
      .from('user-files')
      .upload(`${context.userId}/${storagePath}`, fileBlob, {
        contentType: 'application/octet-stream',
        upsert: true,
      })

    if (error) {
      throw new Error(`Upload failed: ${error.message}`)
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('user-files')
      .getPublicUrl(`${context.userId}/${storagePath}`)

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `File uploaded: ${input.filename}`,
      data: { stepId: context.stepId, fileId: data.path },
    })

    return {
      fileId: data.path,
      fileUrl: urlData.publicUrl,
      uploaded: true,
    }
  },

  idempotencyKey(context, input) {
    return `file_upload_${input.filename}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.upload',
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

// File Parse PDF Text
export const fileParsePdfText = defineCapability({
  id: 'file.parse_pdf_text',
  description: 'Extract text from PDF',
  inputSchema: z.object({
    fileId: z.string(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    text: z.string(),
    pageCount: z.number().optional(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Uses PDF parsing library
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract text from PDF`,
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

    // Parse PDF (using OpenAI vision or fallback)
    // For now, use OpenAI to extract text from PDF
    // In production, use pdf-parse library: npm install pdf-parse
    try {
      // Convert to base64 for OpenAI
      const arrayBuffer = await fileData.arrayBuffer()
      const buffer = Buffer.from(arrayBuffer)
      const base64 = buffer.toString('base64')

      // Use OpenAI vision to extract text
      const { getOpenAIClient } = await import('@/lib/openai')
      const openai = getOpenAIClient()

      // For now, return placeholder - in production, use pdf-parse
      // const pdfParse = await import('pdf-parse')
      // const pdfData = await pdfParse.default(buffer)
      
      // Fallback: Use OpenAI to extract text (if PDF is image-based)
      // For text-based PDFs, we'd need pdf-parse
      throw new Error('PDF parsing requires pdf-parse library. Install: npm install pdf-parse')
    } catch (error: any) {
      // If pdf-parse is not available, try OpenAI vision as fallback
      if (error.message.includes('pdf-parse')) {
        // In production, install pdf-parse and use it
        throw new Error('PDF parsing not yet implemented. Install pdf-parse library.')
      }
      throw new Error(`PDF parsing failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `file_parse_pdf_${input.fileId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.parse_pdf_text',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
      },
      result: output ? {
        textLength: output.text?.length || 0,
        pageCount: output.pageCount,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// File Parse CSV  
export const fileParseCsv = defineCapability({
  id: 'file.parse_csv',
  description: 'Parse CSV file',
  inputSchema: z.object({
    fileId: z.string(),
    hasHeaders: z.boolean().optional(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    rows: z.array(z.record(z.any())),
    headers: z.array(z.string()).optional(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Uses CSV parsing library
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Parse CSV file`,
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

    // Parse CSV (simple parser - can be enhanced with csv-parse library)
    const text = await fileData.text()
    const lines = text.split('\n').filter(l => l.trim())
    
    if (lines.length === 0) {
      throw new Error('CSV file is empty')
    }

    // Simple CSV parser (for production, use csv-parse: npm install csv-parse)
    const parseLine = (line: string): string[] => {
      const result: string[] = []
      let current = ''
      let inQuotes = false

      for (let i = 0; i < line.length; i++) {
        const char = line[i]
        if (char === '"') {
          inQuotes = !inQuotes
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim())
          current = ''
        } else {
          current += char
        }
      }
      result.push(current.trim())
      return result
    }

    const parsedLines = lines.map(parseLine)
    const headers = input.hasHeaders !== false && parsedLines.length > 0
      ? parsedLines[0]
      : undefined

    const dataLines = input.hasHeaders !== false && parsedLines.length > 1
      ? parsedLines.slice(1)
      : parsedLines

    const records = dataLines.map(line => {
      if (headers) {
        const record: Record<string, any> = {}
        headers.forEach((header, i) => {
          record[header] = line[i] || ''
        })
        return record
      }
      // No headers - return array indices
      const record: Record<string, any> = {}
      line.forEach((value, i) => {
        record[`column_${i}`] = value
      })
      return record
    })

    return {
      fileId: input.fileId,
      rows: records,
      headers,
    }
  },

  idempotencyKey(context, input) {
    return `file_parse_csv_${input.fileId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.parse_csv',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
      },
      result: output ? {
        rowCount: output.rows?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})

// File Extract Entities
export const fileExtractEntities = defineCapability({
  id: 'file.extract_entities',
  description: 'Extract entities (tasks, dates, invoices, contacts) from file',
  inputSchema: z.object({
    fileId: z.string(),
    entityTypes: z.array(z.enum(['tasks', 'dates', 'invoices', 'contacts'])),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    entities: z.object({
      tasks: z.array(z.object({
        text: z.string(),
        dueDate: z.string().optional(),
      })).optional(),
      dates: z.array(z.object({
        text: z.string(),
        date: z.string(),
      })).optional(),
      invoices: z.array(z.object({
        amount: z.number(),
        dueDate: z.string(),
      })).optional(),
      contacts: z.array(z.object({
        name: z.string(),
        email: z.string().optional(),
        phone: z.string().optional(),
      })).optional(),
    }),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true } // Uses OpenAI for entity extraction
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract entities from file`,
      description: `Types: ${input.entityTypes.join(', ')}`,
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

    // Extract text (assume it's text-based for now)
    const text = await fileData.text()

    // Use OpenAI to extract entities
    const { getOpenAIClient } = await import('@/lib/openai')
    const openai = getOpenAIClient()

    const prompt = `Extract the following entities from this text:
${input.entityTypes.map(t => `- ${t}`).join('\n')}

Text:
${text.substring(0, 8000)} // Limit to avoid token limits

Return JSON with the extracted entities.`

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an entity extraction expert. Extract structured data from text and return valid JSON only.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })

    const extracted = JSON.parse(response.choices[0]?.message?.content || '{}')

    return {
      fileId: input.fileId,
      entities: {
        tasks: input.entityTypes.includes('tasks') ? extracted.tasks || [] : undefined,
        dates: input.entityTypes.includes('dates') ? extracted.dates || [] : undefined,
        invoices: input.entityTypes.includes('invoices') ? extracted.invoices || [] : undefined,
        contacts: input.entityTypes.includes('contacts') ? extracted.contacts || [] : undefined,
      },
    }
  },

  idempotencyKey(context, input) {
    return `file_extract_entities_${input.fileId}_${input.entityTypes.sort().join(',')}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.extract_entities',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        fileId: input.fileId,
        entityTypes: input.entityTypes,
      },
      result: output ? {
        entityCounts: {
          tasks: output.entities.tasks?.length || 0,
          dates: output.entities.dates?.length || 0,
          invoices: output.entities.invoices?.length || 0,
          contacts: output.entities.contacts?.length || 0,
        },
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
