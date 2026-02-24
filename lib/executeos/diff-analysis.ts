/**
 * Diff-Based Suggestions
 * 
 * PHASE D: Coding & Technical Dominance
 * 
 * Before/after comparisons
 * Risk analysis
 * Rollback instructions
 */

import { getOpenAIClient } from '@/lib/openai'

export interface DiffAnalysisRequest {
  before: string
  after: string
  context?: string // What changed and why
  filePath?: string
}

export interface DiffAnalysis {
  summary: string
  changes: Array<{
    type: 'addition' | 'deletion' | 'modification'
    location: string
    description: string
    impact: 'low' | 'medium' | 'high'
  }>
  risks: Array<{
    risk: string
    severity: 'low' | 'medium' | 'high'
    mitigation: string
  }>
  suggestions: Array<{
    suggestion: string
    priority: 'low' | 'medium' | 'high'
  }>
  rollbackInstructions?: string
}

/**
 * Analyze code diff
 */
export async function analyzeDiff(
  request: DiffAnalysisRequest
): Promise<DiffAnalysis> {
  const openai = getOpenAIClient()
  
  const prompt = `Analyze this code diff:

${request.context ? `Context: ${request.context}\n\n` : ''}
${request.filePath ? `File: ${request.filePath}\n\n` : ''}

BEFORE:
\`\`\`
${request.before}
\`\`\`

AFTER:
\`\`\`
${request.after}
\`\`\`

Provide:
1. Summary of changes
2. Detailed change list with impact assessment
3. Risk analysis with mitigation strategies
4. Improvement suggestions
5. Rollback instructions if needed

Format as structured JSON.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a code diff analysis engine. Analyze changes, assess risks, and provide actionable feedback.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
    })
    
    const content = response.choices[0]?.message?.content || '{}'
    const analysis = JSON.parse(content)
    
    return {
      summary: analysis.summary || 'Diff analyzed',
      changes: analysis.changes || [],
      risks: analysis.risks || [],
      suggestions: analysis.suggestions || [],
      rollbackInstructions: analysis.rollbackInstructions,
    }
  } catch (error) {
    console.error('Diff analysis failed:', error)
    
    // Fallback: basic analysis
    const beforeLines = request.before.split('\n').length
    const afterLines = request.after.split('\n').length
    const lineDiff = afterLines - beforeLines
    
    return {
      summary: `Code changed: ${lineDiff > 0 ? '+' : ''}${lineDiff} lines`,
      changes: [{
        type: 'modification',
        location: 'entire file',
        description: `Changed from ${beforeLines} to ${afterLines} lines`,
        impact: Math.abs(lineDiff) > 50 ? 'high' : 'medium',
      }],
      risks: [],
      suggestions: [],
    }
  }
}

/**
 * Generate rollback instructions
 */
export async function generateRollbackInstructions(
  diffAnalysis: DiffAnalysis,
  originalContent: string
): Promise<string> {
  if (diffAnalysis.rollbackInstructions) {
    return diffAnalysis.rollbackInstructions
  }
  
  // Generate rollback instructions based on changes
  const instructions = [
    'To rollback these changes:',
    '',
    '1. Restore the original file content:',
    '```',
    originalContent.substring(0, 500),
    '```',
    '',
    '2. Review the following changes that will be reverted:',
    ...diffAnalysis.changes.map(c => `- ${c.description} (${c.impact} impact)`),
    '',
    '3. Test after rollback to ensure functionality is restored.',
  ]
  
  return instructions.join('\n')
}
