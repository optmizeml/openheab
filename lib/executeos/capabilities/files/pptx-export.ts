/**
 * PPTX Export Capability
 * 
 * PHASE 1C: Create PPTX files with themes and export
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import crypto from 'crypto'

export const pptxExport = defineCapability({
  id: 'file.export_pptx',
  description: 'Create and export PPTX presentation with themes',
  inputSchema: z.object({
    title: z.string(),
    slides: z.array(z.object({
      title: z.string(),
      content: z.array(z.object({
        type: z.enum(['text', 'bullet', 'image']),
        text: z.string().optional(),
        imageUrl: z.string().optional(),
        level: z.number().optional(), // For bullet points
      })),
      layout: z.enum(['TITLE', 'TITLE_SLIDE', 'TITLE_AND_CONTENT', 'TITLE_AND_TWO_CONTENT', 'BLANK']).optional().default('TITLE_AND_CONTENT'),
    })),
    theme: z.enum(['OFFICE', 'OFFICE_365', 'GARNET', 'IMMERSIVE', 'INTEGRAL', 'ION', 'ION_BOARDROOM', 'SLICE', 'VARIEGATED', 'VIEW']).optional().default('OFFICE'),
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
      title: `Create PPTX: ${input.title}`,
      description: `${input.slides.length} slides`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    
    // Import pptxgenjs library
    let PptxGenJS: any
    try {
      const pptxModule = await import('pptxgenjs')
      PptxGenJS = pptxModule.default || pptxModule
    } catch (error: any) {
      throw new Error(`PPTX creation requires pptxgenjs library. Install with: npm install pptxgenjs. Error: ${error.message}`)
    }

    // Create presentation
    const pptx = new PptxGenJS()
    pptx.author = 'ExecuteOS'
    pptx.company = 'ExecuteOS'
    pptx.title = input.title
    pptx.theme = { name: input.theme }

    // Add slides
    for (const slideData of input.slides) {
      const slide = pptx.addSlide()
      
      // Set layout
      slide.layout = slideData.layout || 'TITLE_AND_CONTENT'
      
      // Add title
      slide.addText(slideData.title, {
        x: 0.5,
        y: 0.5,
        w: 9,
        h: 0.8,
        fontSize: 24,
        bold: true,
      })

      // Add content
      let yPos = 1.5
      for (const item of slideData.content) {
        if (item.type === 'text' && item.text) {
          slide.addText(item.text, {
            x: 0.5,
            y: yPos,
            w: 9,
            h: 0.5,
            fontSize: 14,
          })
          yPos += 0.6
        } else if (item.type === 'bullet' && item.text) {
          slide.addText(item.text, {
            x: 0.5 + (item.level || 0) * 0.5,
            y: yPos,
            w: 9 - (item.level || 0) * 0.5,
            h: 0.4,
            fontSize: 14,
            bullet: true,
          })
          yPos += 0.5
        } else if (item.type === 'image' && item.imageUrl) {
          // Note: Images would need to be downloaded and embedded
          // For now, we'll add a placeholder
          slide.addText(`[Image: ${item.imageUrl}]`, {
            x: 0.5,
            y: yPos,
            w: 9,
            h: 3,
            fontSize: 12,
            color: '666666',
          })
          yPos += 3.2
        }
      }
    }

    // Generate PPTX buffer
    const buffer = await pptx.write({ outputType: 'nodebuffer' })
    
    // Calculate file hash
    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')
    
    // Generate filename
    const fileName = `${input.title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_${Date.now()}.pptx`
    
    // Upload to Supabase storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('user-files')
      .upload(`${context.userId}/${fileName}`, buffer, {
        contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(`Failed to upload PPTX: ${uploadError.message}`)
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('user-files')
      .getPublicUrl(uploadData.path)

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Created PPTX: ${input.title}`,
      data: { 
        stepId: context.stepId, 
        fileId: uploadData.path,
        fileName,
        fileHash,
        slideCount: input.slides.length,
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
    return `pptx_export_${input.title}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'file.export_pptx',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        title: input.title,
        slideCount: input.slides.length,
        theme: input.theme,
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
