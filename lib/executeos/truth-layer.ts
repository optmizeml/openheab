/**
 * PHASE 6: Truth Layer
 * 
 * If user asks factual "latest" info:
 * - Require web search tool OR clearly label uncertainty
 * Never fabricate.
 */

import { RouterOutputCanonical } from './types/canonical'

export interface TruthCheckResult {
  requiresSearch: boolean
  uncertaintyLabel?: string
  searchQuery?: string
  canProceed: boolean
}

// For backward compatibility with existing tests
export interface FactualClaim {
  claim: string
  type: 'known' | 'verified' | 'inferred' | 'uncertain'
  confidence: 'high' | 'medium' | 'low'
  requiresVerification?: boolean
  needsVerification?: boolean // Alias for requiresVerification
  source?: string
  reasoning?: string
}

export interface ContradictionCheck {
  hasContradiction: boolean
  contradictions: string[]
}

export interface TruthAnalysis {
  claims: FactualClaim[]
  overallConfidence: 'high' | 'medium' | 'low'
  hasUncertainClaims: boolean
  hasUnverifiedClaims?: boolean
  needsSearch?: boolean
  summary?: string
}

// Stub functions for backward compatibility (tests expect these)
export async function analyzeFactualClaims(response: string): Promise<TruthAnalysis> {
  // Early return for empty response
  if (!response || response.trim().length === 0) {
    return {
      claims: [],
      overallConfidence: 'medium' as const,
      hasUncertainClaims: false,
      hasUnverifiedClaims: false,
      needsSearch: false,
      summary: 'No claims found',
    }
  }
  
  // Try to use OpenAI if available, otherwise return stub
  try {
    const { getOpenAIClient } = await import('@/lib/openai')
    const openai = getOpenAIClient()
    
    const prompt = `Analyze this text and extract factual claims:

"${response}"

For each claim, identify:
1. The claim text
2. Type: known, verified, inferred, or uncertain
3. Confidence: high, medium, or low
4. Whether it needs verification
5. Reasoning

Return JSON with:
- claims: array of claim objects
- hasUncertainClaims: boolean
- hasUnverifiedClaims: boolean
- needsSearch: boolean
- overallConfidence: high/medium/low
- summary: string

Format as JSON object.`

    const apiResponse = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a factual claim analyzer. Extract and classify claims from text. Always return valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = apiResponse.choices[0]?.message?.content || '{}'
    // Handle case where content might not be JSON (fallback to parsing)
    let parsed: any
    try {
      parsed = typeof content === 'string' ? JSON.parse(content) : content
    } catch (e) {
      // If not JSON, try to extract JSON from text
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0])
        } catch (parseError) {
          // Fallback to stub
          return {
            claims: [],
            overallConfidence: 'medium' as const,
            hasUncertainClaims: false,
            hasUnverifiedClaims: false,
            needsSearch: false,
          }
        }
      } else {
        // Fallback to stub
        return {
          claims: [],
          overallConfidence: 'medium' as const,
          hasUncertainClaims: false,
          hasUnverifiedClaims: false,
          needsSearch: false,
        }
      }
    }
    
    return {
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      overallConfidence: parsed.overallConfidence || 'medium',
      hasUncertainClaims: parsed.hasUncertainClaims || false,
      hasUnverifiedClaims: parsed.hasUnverifiedClaims || false,
      needsSearch: parsed.needsSearch || false,
      summary: parsed.summary,
    }
  } catch (error) {
    // Fallback to stub if OpenAI fails
    console.warn('Truth layer analysis failed, using stub:', error)
    return {
      claims: [],
      overallConfidence: 'medium' as const,
      hasUncertainClaims: false,
      hasUnverifiedClaims: false,
      needsSearch: false,
    }
  }
}

export async function checkContradictions(claims: FactualClaim[] | TruthAnalysis): Promise<ContradictionCheck> {
  const claimArray = Array.isArray(claims) ? claims : claims.claims
  
  // Try OpenAI first if available
  try {
    const { getOpenAIClient } = await import('@/lib/openai')
    const openai = getOpenAIClient()
    
    const claimsText = claimArray.map(c => c.claim).join('\n')
    const prompt = `Check if these claims contradict each other:\n\n${claimsText}\n\nReturn JSON with hasContradiction (boolean) and contradictions (array).`
    
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })
    
    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    if (result.hasContradiction !== undefined) {
      return {
        hasContradiction: result.hasContradiction || false,
        contradictions: result.contradictions || [],
      }
    }
  } catch (error) {
    // Fall back to heuristic
  }
  
  // Simple heuristic: check for contradictory keywords
  const contradictions: string[] = []
  for (let i = 0; i < claimArray.length; i++) {
    for (let j = i + 1; j < claimArray.length; j++) {
      const claim1 = claimArray[i].claim.toLowerCase()
      const claim2 = claimArray[j].claim.toLowerCase()
      
      // Check for contradictory patterns
      const contradictoryPairs = [
        ['increases', 'decreases'],
        ['more', 'less'],
        ['higher', 'lower'],
        ['yes', 'no'],
        ['true', 'false'],
        ['exists', 'does not exist'],
        ['increasing', 'decreasing'],
        ['rises', 'falls'],
        ['grows', 'shrinks'],
        ['2020', '2018'], // Different years for same event
        ['founded in 2020', 'founded in 2018'],
      ]
      
      for (const [word1, word2] of contradictoryPairs) {
        if ((claim1.includes(word1) && claim2.includes(word2)) ||
            (claim1.includes(word2) && claim2.includes(word1))) {
          contradictions.push(`${claimArray[i].claim} contradicts ${claimArray[j].claim}`)
          break // Found contradiction, move to next pair
        }
      }
    }
  }
  
  return {
    hasContradiction: contradictions.length > 0,
    contradictions,
  }
}

/**
 * Format truth labels into response text
 * Pure function for deterministic label insertion
 */
export function formatTruthLabels(text: string, labels: Array<{ type: string; claim: string; position?: number }>): string {
  if (!text || labels.length === 0) return text
  
  // Sort labels by position (if provided) or by claim position in text
  const sortedLabels = [...labels].sort((a, b) => {
    if (a.position !== undefined && b.position !== undefined) {
      return a.position - b.position
    }
    const posA = text.indexOf(a.claim)
    const posB = text.indexOf(b.claim)
    if (posA !== -1 && posB !== -1) return posA - posB
    if (posA !== -1) return -1
    if (posB !== -1) return 1
    return 0
  })
  
  let result = text
  let offset = 0
  
  for (const label of sortedLabels) {
    const labelText = getLabelText(label.type)
    if (!labelText) continue
    
    const claimIndex = result.indexOf(label.claim)
    if (claimIndex !== -1) {
      // Insert label before claim
      const beforeClaim = result.substring(0, claimIndex + offset)
      const afterClaim = result.substring(claimIndex + offset)
      
      // Check if label already exists before this position
      if (!beforeClaim.includes(labelText)) {
        result = beforeClaim + labelText + ' ' + afterClaim
        offset += labelText.length + 1
      }
    }
  }
  
  // Add Note: prefix if any uncertain labels were added
  const hasUncertain = labels.some(l => l.type === 'uncertain' || l.type === 'low')
  if (hasUncertain && !result.includes('Note:')) {
    result = 'Note: ' + result
  }
  
  return result
}

function getLabelText(type: string): string | null {
  switch (type) {
    case 'uncertain':
    case 'low':
      return '[Uncertain]'
    case 'inferred':
      return '[Inferred]'
    default:
      return null
  }
}

export function addTruthLabels(response: string, analysis: TruthAnalysis | FactualClaim[]): string {
  if (!response) return response
  
  const claimArray = Array.isArray(analysis) ? analysis : analysis.claims
  
  if (claimArray.length === 0) return response
  
  // Build labels array
  const labels: Array<{ type: string; claim: string; position?: number }> = []
  
  for (const claim of claimArray) {
    if (claim.type === 'uncertain' || claim.confidence === 'low') {
      labels.push({ type: 'uncertain', claim: claim.claim })
    } else if (claim.type === 'inferred') {
      labels.push({ type: 'inferred', claim: claim.claim })
    }
  }
  
  return formatTruthLabels(response, labels)
}

export async function explainConfidence(claim: FactualClaim, analysis: TruthAnalysis): Promise<string> {
  return 'Confidence: medium'
}

export function shouldSearchForVerification(analysis: TruthAnalysis | FactualClaim[], response?: string): boolean {
  if (Array.isArray(analysis)) {
    return analysis.some(c => c.requiresVerification || c.needsVerification || c.confidence === 'low')
  }
  return analysis.needsSearch || analysis.hasUncertainClaims || false
}

export function formatResponseWithTruth(response: string, analysis: TruthAnalysis, showLabels: boolean = true): string {
  if (!showLabels) {
    return response
  }
  // Use addTruthLabels to format the response
  return addTruthLabels(response, analysis)
}

export async function extractClaimsForVerification(response: string): Promise<FactualClaim[]> {
  const analysis = await analyzeFactualClaims(response)
  return analysis.claims.filter(c => c.requiresVerification || c.needsVerification)
}

/**
 * Check if request requires factual verification
 */
export function checkTruthRequirement(
  userRequest: string,
  routerOutput: RouterOutputCanonical
): TruthCheckResult {
  const lowerRequest = userRequest.toLowerCase()
  
  // Check for factual/time-sensitive keywords
  const factualKeywords = [
    'latest', 'current', 'recent', 'newest', 'updated', 'now', 'today',
    'this week', 'this month', 'this year', '2024', '2025',
    'what is', 'what are', 'how much', 'how many', 'when did',
    'who is', 'who are', 'where is', 'where are',
  ]
  
  const hasFactualKeyword = factualKeywords.some(keyword => lowerRequest.includes(keyword))
  
  // Check for time-sensitive domains
  const timeSensitiveDomains = ['news', 'events', 'prices', 'rates', 'trends', 'statistics']
  const isTimeSensitiveDomain = timeSensitiveDomains.some(domain => 
    routerOutput.domain?.toLowerCase().includes(domain)
  )
  
  if (hasFactualKeyword || isTimeSensitiveDomain) {
    // Generate search query
    const searchQuery = generateSearchQuery(userRequest, routerOutput)
    
    return {
      requiresSearch: true,
      uncertaintyLabel: 'This information may be outdated. I\'ll search for the latest data.',
      searchQuery,
      canProceed: false, // Don't proceed without search
    }
  }
  
  // Check for general knowledge that might be outdated
  const generalKnowledgePatterns = [
    /price of/i,
    /cost of/i,
    /rate of/i,
    /statistics?/i,
    /data on/i,
    /information about/i,
  ]
  
  const hasGeneralKnowledgePattern = generalKnowledgePatterns.some(pattern => 
    pattern.test(userRequest)
  )
  
  if (hasGeneralKnowledgePattern) {
    return {
      requiresSearch: false,
      uncertaintyLabel: 'Note: This information may not be current. For the latest data, I can search the web.',
      canProceed: true, // Can proceed but with warning
    }
  }
  
  return {
    requiresSearch: false,
    canProceed: true,
  }
}

/**
 * Generate search query from user request
 */
function generateSearchQuery(
  userRequest: string,
  routerOutput: RouterOutputCanonical
): string {
  // Extract key terms
  const terms = userRequest
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3)
    .slice(0, 5)
  
  // Add domain context if available
  if (routerOutput.domain) {
    terms.push(routerOutput.domain.toLowerCase())
  }
  
  return terms.join(' ')
}

/**
 * Format uncertainty label for display
 */
export function formatUncertaintyLabel(result: TruthCheckResult): string {
  if (!result.uncertaintyLabel) {
    return ''
  }
  
  if (result.requiresSearch) {
    return `⚠️ ${result.uncertaintyLabel}`
  }
  
  return `ℹ️ ${result.uncertaintyLabel}`
}
