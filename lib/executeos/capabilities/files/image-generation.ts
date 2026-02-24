/**
 * Image Generation Capability
 * 
 * Generate images using DALL-E or other image generation APIs
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import { getOpenAIClient } from '@/lib/openai'
import crypto from 'crypto'

export const imageGenerate = defineCapability({
  id: 'image.generate',
  description: 'Generate images from text descriptions using AI',
  inputSchema: z.object({
    prompt: z.string(),
    size: z.enum(['256x256', '512x512', '1024x1024']).optional().default('1024x1024'),
    style: z.enum(['vivid', 'natural']).optional().default('natural'),
    n: z.number().optional().default(1), // Number of images
  }),
  outputSchema: z.object({
    imageUrls: z.array(z.string()),
    imageIds: z.array(z.string()),
    fileHashes: z.array(z.string()),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Generate image: ${input.prompt.substring(0, 50)}...`,
      description: `Size: ${input.size}, Style: ${input.style}`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const openai = getOpenAIClient()

    try {
      // Generate image using DALL-E
      const response = await openai.images.generate({
        model: 'dall-e-3',
        prompt: input.prompt,
        size: input.size as '256x256' | '512x512' | '1024x1024',
        quality: input.style === 'vivid' ? 'hd' : 'standard',
        n: Math.min(input.n || 1, 1), // DALL-E 3 only supports n=1
      })

      const imageUrls: string[] = []
      const imageIds: string[] = []
      const fileHashes: string[] = []

      if (!response.data || response.data.length === 0) {
        throw new Error('Image generation failed: No images returned')
      }
      
      for (const image of response.data) {
        if (!image.url) continue

        // Download image
        const imageResponse = await fetch(image.url)
        const imageBuffer = await imageResponse.arrayBuffer()
        const buffer = Buffer.from(imageBuffer)

        // Calculate hash
        const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')

        // Generate filename
        const fileName = `generated_${Date.now()}_${Math.random().toString(36).substring(7)}.png`

        // Upload to Supabase storage
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('user-files')
          .upload(`${context.userId}/${fileName}`, buffer, {
            contentType: 'image/png',
            upsert: false,
          })

        if (uploadError) {
          throw new Error(`Failed to upload image: ${uploadError.message}`)
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('user-files')
          .getPublicUrl(uploadData.path)

        imageUrls.push(urlData.publicUrl)
        imageIds.push(uploadData.path)
        fileHashes.push(fileHash)
      }

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Generated ${imageUrls.length} image(s)`,
        data: { 
          stepId: context.stepId, 
          imageCount: imageUrls.length,
          prompt: input.prompt,
        },
      })

      return {
        imageUrls,
        imageIds,
        fileHashes,
      }
    } catch (error: any) {
      throw new Error(`Image generation failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `image_generate_${input.prompt}_${input.size}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'image.generate',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        prompt: input.prompt.substring(0, 100),
        size: input.size,
        style: input.style,
      },
      result: output ? {
        imageCount: output.imageUrls?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
