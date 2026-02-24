/**
 * Chart Reasoning Capability
 * 
 * Understand and reason about charts, graphs, and data visualizations
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'
import { getOpenAIClient } from '@/lib/openai'

export const chartReasoning = defineCapability({
  id: 'vision.chart_reasoning',
  description: 'Understand and reason about charts, graphs, and data visualizations',
  inputSchema: z.object({
    imageFileId: z.string(),
    question: z.string().optional(), // Optional question about the chart
    extractData: z.boolean().optional().default(false), // Whether to extract raw data
  }),
  outputSchema: z.object({
    chartType: z.string(),
    description: z.string(),
    insights: z.array(z.string()),
    dataPoints: z.array(z.object({
      label: z.string(),
      value: z.number().optional(),
      category: z.string().optional(),
    })).optional(),
    answer: z.string().optional(), // Answer to the question if provided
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
      title: `Analyze chart`,
      description: input.question ? `Question: ${input.question}` : 'Extract insights from chart',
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
      const systemPrompt = `You are a data visualization expert. Analyze charts, graphs, and data visualizations.

Extract:
1. Chart type (bar, line, pie, scatter, etc.)
2. Description of what the chart shows
3. Key insights (trends, patterns, outliers)
4. If extractData is true: Extract data points (labels, values, categories)
5. If a question is provided: Answer it based on the chart

Be precise and data-driven.`

      const userPrompt = input.question
        ? `Analyze this chart and answer: "${input.question}"${input.extractData ? ' Also extract the raw data points.' : ''}`
        : `Analyze this chart.${input.extractData ? ' Extract the raw data points.' : ''}`

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: systemPrompt,
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: userPrompt },
              { type: 'image_url', image_url: { url: imageUrl } },
            ],
          },
        ],
        max_tokens: 2000,
        temperature: 0.3,
        response_format: { type: 'json_object' },
      })

      const content = response.choices[0]?.message?.content || '{}'
      const analysis = JSON.parse(content)

      await emitEvent(context.runId, context.goalId, {
        kind: 'plan_step_completed',
        message: `Analyzed chart: ${analysis.chartType || 'unknown'}`,
        data: {
          stepId: context.stepId,
          imageFileId: input.imageFileId,
          chartType: analysis.chartType,
          insightCount: analysis.insights?.length || 0,
        },
      })

      return {
        chartType: analysis.chartType || 'unknown',
        description: analysis.description || '',
        insights: analysis.insights || [],
        dataPoints: input.extractData ? (analysis.dataPoints || []) : undefined,
        answer: input.question ? (analysis.answer || '') : undefined,
      }
    } catch (error: any) {
      console.error('Chart reasoning failed:', error)
      throw new Error(`Chart reasoning failed: ${error.message}`)
    }
  },

  idempotencyKey(context, input) {
    return `chart_reasoning_${input.imageFileId}_${input.question || 'no_question'}_${input.extractData}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'vision.chart_reasoning',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        imageFileId: input.imageFileId,
        question: input.question,
        extractData: input.extractData,
      },
      result: output ? {
        chartType: output.chartType,
        insightCount: output.insights?.length || 0,
        dataPointCount: output.dataPoints?.length || 0,
      } : undefined,
      error,
      riskLevel: 'low',
    }
  },
})
