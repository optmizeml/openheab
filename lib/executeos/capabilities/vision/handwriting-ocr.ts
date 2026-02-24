/**
 * Handwritten OCR Capability
 * 
 * Extract text from handwritten notes using vision models
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import { getOpenAIClient } from '@/lib/openai'

export const handwritingOCR = defineCapability({
  id: 'vision.handwriting_ocr',
  description: 'Extract text from handwritten notes using OCR',
  inputSchema: z.object({
    imageFileId: z.string(),
    language: z.string().optional().default('en'),
  }),
  outputSchema: z.object({
    text: z.string(),
    confidence: z.number().optional(),
    lines: z.array(z.object({
      text: z.string(),
      boundingBox: z.object({
        x: z.number(),
        y: z.number(),
        width: z.number(),
        height: z.number(),
      }).optional(),
    })).optional(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    const openai = getOpenAIClient()
    if (!openai) {
      return { allowed: false, reason: 'OpenAI client not configured.' }
    }
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Extract handwritten text`,
      description: `From image: ${input.imageFileId}`,
      riskLevel: 'low',
      actionType: 'vision',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const openai = getOpenAIClient()

    // Download image file
    const { data: imageData, error: imageError } = await supabase.storage
      .from('user-files')
      .download(input.imageFileId)

    if (imageError || !imageData) {
      throw new Error(`Failed to download image: ${imageError?.message}`)
    }

    // Convert to base64
    const arrayBuffer = await imageData.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)
    const base64 = buffer.toString('base64')
    const imageUrl = `data:image/png;base64,${base64}`

    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are an OCR expert. Extract all handwritten text from the image. Return the text exactly as written, preserving line breaks and structure. If text is unclear, indicate with [unclear].',
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: `Extract all handwritten text from this image. Language: ${input.language}. Return the text exactly as written.` },
              { type: 'image_url', image_url: { url: imageUrl } },
            ],
          },
        ],
        max_tokens: 2000,
        temperature: 0.1, // Low temperature for accuracy
      })

      const extractedText = response.choices[0]?.message?.content || ''

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Extracted handwritten text (${extractedText.length} characters)`,
        data: {
          stepId: context.stepId,
          imageFileId: input.imageFileId,
          textLength: extractedText.length,
        },
      })

      return {
        text: extractedText,
        confidence: 0.85, // Placeholder - would need actual OCR confidence scores
        lines: extractedText.split('\n').map((line, index) => ({
          text: line.trim(),
        })),
      }
    } catch (error: any) {
      console.error('Handwriting OCR failed:', error)
      throw new Error(`Handwriting OCR failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `handwriting_ocr_${input.imageFileId}_${input.language}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'vision.handwriting_ocr',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        imageFileId: input.imageFileId,
        language: input.language,
      },
      result: output ? {
        textLength: output.text?.length || 0,
        lineCount: output.lines?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
