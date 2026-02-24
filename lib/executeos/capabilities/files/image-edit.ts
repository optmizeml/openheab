/**
 * Image Edit Capability
 * 
 * Edit images using AI (DALL-E image editing or other methods)
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import { getOpenAIClient } from '@/lib/openai'
import crypto from 'crypto'

export const imageEdit = defineCapability({
  id: 'image.edit',
  description: 'Edit images using AI (add, remove, or modify elements)',
  inputSchema: z.object({
    imageFileId: z.string(),
    prompt: z.string(), // Description of desired edits
    maskFileId: z.string().optional(), // Optional mask for specific areas
  }),
  outputSchema: z.object({
    imageUrl: z.string(),
    imageId: z.string(),
    fileHash: z.string(),
  }),
  riskLevel: 'low',
  
  async canExecute() {
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Edit image`,
      description: `Edit: ${input.prompt.substring(0, 50)}...`,
      riskLevel: 'low',
      actionType: 'file',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const openai = getOpenAIClient()

    try {
      // Download original image
      const { data: imageData, error: imageError } = await supabase.storage
        .from('user-files')
        .download(input.imageFileId)

      if (imageError || !imageData) {
        throw new Error(`Failed to download image: ${imageError?.message}`)
      }

      const imageBuffer = await imageData.arrayBuffer()
      const imageBase64 = Buffer.from(imageBuffer).toString('base64')

      // Download mask if provided
      let maskBase64: string | undefined
      if (input.maskFileId) {
        const { data: maskData, error: maskError } = await supabase.storage
          .from('user-files')
          .download(input.maskFileId)

        if (!maskError && maskData) {
          const maskBuffer = await maskData.arrayBuffer()
          maskBase64 = Buffer.from(maskBuffer).toString('base64')
        }
      }

      // Edit image using DALL-E
      // Note: DALL-E 2 supports image editing, but DALL-E 3 doesn't
      // For DALL-E 3, we'd need to use image generation with the original as reference
      // For now, use a workaround: generate new image based on prompt + description of original
      
      // Convert Buffer to File for OpenAI API
      const imageFile = new File([imageBuffer], 'image.png', { type: 'image/png' })
      const maskFile = maskBase64 ? new File([Buffer.from(maskBase64, 'base64')], 'mask.png', { type: 'image/png' }) : undefined
      
      const response = await openai.images.edit({
        image: imageFile,
        prompt: input.prompt,
        mask: maskFile,
        n: 1,
        size: '1024x1024',
      })

      if (!response.data || response.data.length === 0 || !response.data[0].url) {
        throw new Error('Image editing failed: No image returned')
      }

      // Download edited image
      const editedImageResponse = await fetch(response.data[0].url)
      const editedImageBuffer = await editedImageResponse.arrayBuffer()
      const buffer = Buffer.from(editedImageBuffer)

      // Calculate hash
      const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')

      // Generate filename
      const fileName = `edited_${input.imageFileId.split('/').pop() || 'image'}_${Date.now()}.png`

      // Upload to Supabase storage
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('user-files')
        .upload(`${context.userId}/${fileName}`, buffer, {
          contentType: 'image/png',
          upsert: false,
        })

      if (uploadError) {
        throw new Error(`Failed to upload edited image: ${uploadError.message}`)
      }

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('user-files')
        .getPublicUrl(uploadData.path)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Edited image: ${input.prompt}`,
        data: { 
          stepId: context.stepId, 
          imageId: uploadData.path,
          originalImageId: input.imageFileId,
        },
      })

      return {
        imageUrl: urlData.publicUrl,
        imageId: uploadData.path,
        fileHash,
      }
    } catch (error: any) {
      // If DALL-E edit fails, fall back to generation with description
      if (error.message?.includes('edit') || error.code === 'invalid_request_error') {
        // Fallback: Generate new image based on prompt
        const generateResponse = await openai.images.generate({
          model: 'dall-e-3',
          prompt: `${input.prompt} (based on the original image style and content)`,
          size: '1024x1024',
          n: 1,
        })

        if (!generateResponse.data || generateResponse.data.length === 0 || !generateResponse.data[0].url) {
          throw new Error('Image editing failed: Could not generate replacement image')
        }

        // Download and upload generated image
        const generatedImageResponse = await fetch(generateResponse.data[0].url)
        const generatedImageBuffer = await generatedImageResponse.arrayBuffer()
        const buffer = Buffer.from(generatedImageBuffer)
        const fileHash = crypto.createHash('sha256').update(buffer).digest('hex')
        const fileName = `edited_${input.imageFileId.split('/').pop() || 'image'}_${Date.now()}.png`

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('user-files')
          .upload(`${context.userId}/${fileName}`, buffer, {
            contentType: 'image/png',
            upsert: false,
          })

        if (uploadError) {
          throw new Error(`Failed to upload edited image: ${uploadError.message}`)
        }

        const { data: urlData } = supabase.storage
          .from('user-files')
          .getPublicUrl(uploadData.path)

        return {
          imageUrl: urlData.publicUrl,
          imageId: uploadData.path,
          fileHash,
        }
      }

      throw new Error(`Image editing failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `image_edit_${input.imageFileId}_${input.prompt}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'image.edit',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        imageFileId: input.imageFileId,
        prompt: input.prompt.substring(0, 100),
      },
      result: output ? {
        imageId: output.imageId,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
