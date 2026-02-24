/**
 * DOCX Export Capability
 * 
 * PHASE 1C: Create DOCX files with styling and export
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import crypto from 'crypto'

export const docxExport = defineCapability({
  id: 'file.export_docx',
  description: 'Create and export DOCX file with styling',
  inputSchema: z.object({
    title: z.string(),
    content: z.array(z.object({
      type: z.enum(['paragraph', 'heading', 'list']),
      text: z.string(),
      level: z.number().optional(), // For headings (1-6) and list items
      style: z.enum(['normal', 'bold', 'italic', 'underline']).optional(),
    })),
    metadata: z.object({
      author: z.string().optional(),
      subject: z.string().optional(),
      keywords: z.array(z.string()).optional(),
    }).optional(),
  }),
  outputSchema: z.object({
    fileId: z.string(),
    downloadUrl: z.string(),
    fileHash: z.string(),
    fileName: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create DOCX: ${input.title}`,
      description: `${input.content.length} sections`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    
    // Import docx library
    let Docx: any
    try {
      const docxModule = await import('docx')
      Docx = docxModule
    } catch (error: any) {
      throw new Error(`DOCX creation requires docx library. Install with: npm install docx. Error: ${error.message}`)
    }

    // Build document sections
    const sections: any[] = []
    
    for (const item of input.content) {
      if (item.type === 'heading') {
        sections.push(
          new Docx.Paragraph({
            text: item.text,
            heading: `Heading${item.level || 1}` as any,
          })
        )
      } else if (item.type === 'list') {
        sections.push(
          new Docx.Paragraph({
            text: item.text,
            bullet: { level: item.level || 0 },
          })
        )
      } else {
        // Regular paragraph
        const runs: any[] = [new Docx.TextRun(item.text)]
        if (item.style === 'bold') {
          runs[0].bold = true
        } else if (item.style === 'italic') {
          runs[0].italics = true
        } else if (item.style === 'underline') {
          runs[0].underline = {}
        }
        
        sections.push(
          new Docx.Paragraph({
            children: runs,
          })
        )
      }
    }

    // Create document
    const doc = new Docx.Document({
      sections: [{
        properties: {},
        children: sections,
      }],
      creator: input.metadata?.author || 'ExecuteOS',
      title: input.title,
      subject: input.metadata?.subject,
      keywords: input.metadata?.keywords?.join(', '),
    })

    // Generate DOCX buffer
    const buffer = await Docx.Packer.toBuffer(doc)
    
    // Calculate file hash
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')
    
    // Generate filename
    const fileName = `${input.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.docx`
    
    // Upload to Supabase storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('user-files')
      .upload(`${context.userId}/${fileName}`, buffer, {
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(`Failed to upload DOCX: ${uploadError.message}`)
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('user-files')
      .getPublicUrl(uploadData.path)

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Created DOCX: ${input.title}`,
      data: { 
        stepId: context.stepId, 
        fileId: uploadData.path,
        fileName,
        fileHash,
      },
    })

    return {
      fileId: uploadData.path,
      downloadUrl: urlData.publicUrl,
      fileHash,
      fileName,
    }
  },

  idempotencyKey(context, input) {
    return `docx_export_${input.title}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.export_docx',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
        sectionCount: input.content.length,
      },
      result: output ? {
        fileId: output.fileId,
        fileName: output.fileName,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
