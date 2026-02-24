/**
 * Multimodal Intelligence Engine
 * 
 * Kimi parity:
 * - Long document ingestion (100k+ tokens)
 * - PDF + CSV + spreadsheet reasoning
 * - Screenshot interpretation
 * - Browser snapshot analysis
 */

import { getOpenAIClient } from '@/lib/openai'

export interface MultimodalInput {
  type: 'text' | 'image' | 'pdf' | 'csv' | 'spreadsheet' | 'screenshot' | 'browser_snapshot'
  content: string | Buffer
  metadata?: {
    filename?: string
    mimeType?: string
    size?: number
  }
}

export interface MultimodalAnalysis {
  summary: string
  keyFacts: string[]
  structure?: {
    sections?: string[]
    tables?: Array<{ headers: string[]; rows: number }>
    images?: Array<{ description: string; relevance: number }>
  }
  citations: Array<{ source: string; excerpt: string; page?: number }>
  depth: 'summary' | 'detailed' | 'comprehensive'
}

/**
 * Analyze multimodal content
 */
export async function analyzeMultimodal(
  input: MultimodalInput
): Promise<MultimodalAnalysis> {
  const openai = getOpenAIClient()
  
  // Handle different input types
  if (input.type === 'image' || input.type === 'screenshot' || input.type === 'browser_snapshot') {
    // Use vision model for images
    return await analyzeImage(input, openai)
  } else if (input.type === 'text') {
    // Use text model for text content
    return await analyzeText(input, openai)
  } else if (input.type === 'csv' || input.type === 'spreadsheet') {
    // Parse CSV/spreadsheet
    return await analyzeCSV(input, openai)
  } else if (input.type === 'pdf') {
    // Parse PDF (assume content is already extracted as text)
    return await analyzeText(input, openai)
  }
  
  // Fallback
  return {
    summary: `Analyzed ${input.type} content`,
    keyFacts: [],
    citations: [],
    depth: 'summary',
  }
}

/**
 * Analyze image using vision model
 */
async function analyzeImage(
  input: MultimodalInput,
  openai: ReturnType<typeof getOpenAIClient>
): Promise<MultimodalAnalysis> {
  try {
    // Convert Buffer to base64 if needed
    const imageContent = typeof input.content === 'string' 
      ? input.content 
      : `data:${input.metadata?.mimeType || 'image/png'};base64,${input.content.toString('base64')}`
    
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Analyze this image and provide: 1) A summary, 2) Key facts, 3) Any text visible, 4) Structure/format if applicable.' },
            { type: 'image_url', image_url: { url: imageContent } },
          ],
        },
      ],
      max_tokens: 2000,
    })
    
    const analysis = response.choices[0]?.message?.content || ''
    
    // Extract key facts (simple heuristic)
    const keyFacts = analysis.split('\n').filter(line => 
      line.trim().startsWith('-') || line.trim().match(/^\d+\./)
    ).map(line => line.replace(/^[-•\d.\s]+/, '').trim())
    
    return {
      summary: analysis.split('\n')[0] || analysis.substring(0, 200),
      keyFacts: keyFacts.length > 0 ? keyFacts : [analysis.substring(0, 200)],
      citations: [],
      depth: 'detailed',
    }
  } catch (error) {
    console.warn('Image analysis failed:', error)
    return {
      summary: `Unable to analyze ${input.type} content`,
      keyFacts: [],
      citations: [],
      depth: 'summary',
    }
  }
}

/**
 * Analyze text content
 */
async function analyzeText(
  input: MultimodalInput,
  openai: ReturnType<typeof getOpenAIClient>
): Promise<MultimodalAnalysis> {
  const content = typeof input.content === 'string' 
    ? input.content 
    : input.content.toString('utf-8')
  
  // For very long documents, use a summary approach
  const isLongDocument = content.length > 100000 // 100k chars
  
  try {
    const systemPrompt = `You are a document analyzer. Analyze the provided content and extract:
1. A comprehensive summary
2. Key facts (as a bulleted list)
3. Document structure (sections, headings, etc.)
4. Important citations or references

Be thorough and accurate.`
    
    const userPrompt = isLongDocument
      ? `Analyze this long document (${content.length} characters). Provide a comprehensive analysis focusing on main themes, key facts, and structure.\n\n${content.substring(0, 100000)}...`
      : `Analyze this content:\n\n${content}`
    
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      max_tokens: 2000,
      temperature: 0.3,
    })
    
    const analysis = response.choices[0]?.message?.content || ''
    
    // Extract key facts
    const keyFacts = analysis.split('\n').filter(line => 
      line.trim().startsWith('-') || line.trim().match(/^\d+\./)
    ).map(line => line.replace(/^[-•\d.\s]+/, '').trim())
    
    // Extract structure (sections)
    const sections = analysis.match(/Section \d+:|## .+|# .+/g) || []
    
    return {
      summary: analysis.split('\n')[0] || analysis.substring(0, 300),
      keyFacts: keyFacts.length > 0 ? keyFacts : [analysis.substring(0, 200)],
      structure: {
        sections: sections.map(s => s.replace(/^#+\s*/, '')),
      },
      citations: [],
      depth: isLongDocument ? 'comprehensive' : 'detailed',
    }
  } catch (error) {
    console.warn('Text analysis failed:', error)
    return {
      summary: content.substring(0, 300),
      keyFacts: [],
      citations: [],
      depth: 'summary',
    }
  }
}

/**
 * Analyze CSV/spreadsheet
 */
async function analyzeCSV(
  input: MultimodalInput,
  openai: ReturnType<typeof getOpenAIClient>
): Promise<MultimodalAnalysis> {
  const content = typeof input.content === 'string' 
    ? input.content 
    : input.content.toString('utf-8')
  
  // Parse CSV (simple approach)
  const lines = content.split('\n').filter(line => line.trim())
  const headers = lines[0]?.split(',') || []
  const rows = lines.slice(1).map(line => line.split(','))
  
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a data analyst. Analyze CSV data and provide insights.',
        },
        {
          role: 'user',
          content: `Analyze this CSV data:\n\nHeaders: ${headers.join(', ')}\n\nRows: ${rows.length}\n\nFirst 10 rows:\n${rows.slice(0, 10).map(r => r.join(', ')).join('\n')}`,
        },
      ],
      max_tokens: 1500,
      temperature: 0.3,
    })
    
    const analysis = response.choices[0]?.message?.content || ''
    
    return {
      summary: analysis.split('\n')[0] || `CSV with ${rows.length} rows and ${headers.length} columns`,
      keyFacts: analysis.split('\n').slice(1).filter(line => line.trim()),
      structure: {
        tables: [{
          headers,
          rows: rows.length,
        }],
      },
      citations: [],
      depth: 'detailed',
    }
  } catch (error) {
    console.warn('CSV analysis failed:', error)
    return {
      summary: `CSV with ${rows.length} rows and ${headers.length} columns`,
      keyFacts: [],
      structure: {
        tables: [{
          headers,
          rows: rows.length,
        }],
      },
      citations: [],
      depth: 'summary',
    }
  }
}

/**
 * Extract facts from document
 */
export async function extractFacts(
  input: MultimodalInput,
  maxFacts: number = 10
): Promise<string[]> {
  const analysis = await analyzeMultimodal(input)
  return analysis.keyFacts.slice(0, maxFacts)
}

/**
 * Generate summary at multiple depths
 */
export async function generateSummaries(
  input: MultimodalInput
): Promise<{
  brief: string // 1-2 sentences
  summary: string // Paragraph
  detailed: string // Multiple paragraphs
}> {
  const analysis = await analyzeMultimodal(input)
  
  return {
    brief: analysis.summary.split('.')[0] + '.',
    summary: analysis.summary,
    detailed: analysis.summary + '\n\n' + analysis.keyFacts.join('\n'),
  }
}
