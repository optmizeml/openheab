// Policy Engine: Risk classification for actions
import type { IdentityProfile } from '@/types/database'
import { generateWithIdentity } from '@/lib/openai'
import { ConfidenceCalculator } from './confidence'

export type RiskLevel = 'safe' | 'sensitive' | 'forbidden'
export type ExecutionMode = 'auto' | 'needs_approval' | 'blocked'
export type RiskReasonCode = 
  | 'FINANCIAL' 
  | 'LEGAL' 
  | 'HR' 
  | 'REPUTATION' 
  | 'MEDICAL' 
  | 'EXPLICIT' 
  | 'UNCLEAR_INTENT' 
  | 'OTHER'
  | null // null for safe actions

// Risk reason codes that NEVER auto-execute regardless of confidence
const NEVER_AUTO_EXECUTE_CODES: RiskReasonCode[] = ['FINANCIAL', 'LEGAL', 'HR', 'EXPLICIT']

export interface PolicyDecision {
  riskLevel: RiskLevel
  executionMode: ExecutionMode
  explanation: string
  requiresApproval: boolean
  confidenceScore: number // 0-1
  confidenceReason: string
  riskReasonCode: RiskReasonCode | null // Deterministic reason code for classification (null for safe actions)
}

export interface ActionContext {
  actionType: string
  agentName: string
  content?: string
  senderEmail?: string
  subject?: string
  description?: string
  metadata?: Record<string, any>
}

const SENSITIVE_KEYWORDS = [
  'legal', 'contract', 'agreement', 'sign', 'commit', 'commitment',
  'financial', 'payment', 'invoice', 'refund', 'charge', 'cost', 'price',
  'hr', 'human resources', 'complaint', 'harassment', 'terminate', 'fire',
  'medical', 'health', 'diagnosis', 'prescription', 'doctor',
  'confidential', 'secret', 'nda', 'proprietary',
  'threat', 'violence', 'harm', 'sue', 'lawsuit',
  'reputation', 'public', 'social media', 'post', 'tweet',
  'explicit', 'nsfw', 'adult',
]

const SAFE_PATTERNS = [
  /^(thanks?|thank you|got it|acknowledged|received|will do)/i,
  /^(confirm|scheduled|rescheduled|moved to)/i,
  /^(decline|declining|unavailable|can't make it)/i,
  /^draft(ing|ed)?/i,
]

export class PolicyEngine {
  private confidenceCalc: ConfidenceCalculator | null = null

  constructor(
    private identity: IdentityProfile,
    private userId?: string
  ) {
    if (userId) {
      this.confidenceCalc = new ConfidenceCalculator(userId)
    }
  }

  async evaluateAction(context: ActionContext): Promise<PolicyDecision> {
    // Initial decision (without confidence)
    let baseDecision: Omit<PolicyDecision, 'confidenceScore' | 'confidenceReason'>

    // Check for explicit forbidden patterns
    if (this.isForbidden(context)) {
      baseDecision = {
        riskLevel: 'forbidden',
        executionMode: 'blocked',
        explanation: 'Action contains forbidden patterns or explicit blocks',
        requiresApproval: false,
        riskReasonCode: 'OTHER',
      }
    } else {
      // Check for sensitive content and determine reason code
      const sensitiveCheck = await this.checkSensitive(context)
      if (sensitiveCheck.isSensitive) {
        baseDecision = {
          riskLevel: 'sensitive',
          executionMode: 'needs_approval',
          explanation: `Action contains sensitive content (${sensitiveCheck.reasonCode}): ${sensitiveCheck.explanation}`,
          requiresApproval: true,
          riskReasonCode: sensitiveCheck.reasonCode,
        }
      } else if (this.isSafe(context)) {
        // Clear safe pattern: null reason code (not OTHER)
        baseDecision = {
          riskLevel: 'safe',
          executionMode: 'auto',
          explanation: 'Action is safe to execute automatically',
          requiresApproval: false,
          riskReasonCode: null,
        }
      } else {
        // Default to safe for low-risk action types
        const lowRiskActions = ['message_classified', 'task_created', 'calendar_synced', 'daily_plan_generated']
        if (lowRiskActions.includes(context.actionType)) {
          baseDecision = {
            riskLevel: 'safe',
            executionMode: 'auto',
            explanation: 'Low-risk action type',
            requiresApproval: false,
            riskReasonCode: 'OTHER',
          }
        } else {
          // Use AI to evaluate if unsure
          baseDecision = await this.aiEvaluate(context)
        }
      }
    }

    // Calculate confidence
    if (this.confidenceCalc && this.userId) {
      const { score, reason } = await this.confidenceCalc.calculateConfidence(context, baseDecision)
      
      // Adjust execution mode based on confidence
      // NEVER auto-execute if risk reason code is in NEVER_AUTO_EXECUTE_CODES
      let finalExecutionMode = baseDecision.executionMode
      
      if (baseDecision.riskReasonCode && NEVER_AUTO_EXECUTE_CODES.includes(baseDecision.riskReasonCode)) {
        // Never auto-execute financial, legal, HR, or explicit content
        finalExecutionMode = 'needs_approval'
      } else if (baseDecision.riskLevel === 'safe' && score >= 0.8) {
        finalExecutionMode = 'auto' // Execute immediately
      } else if (baseDecision.riskLevel === 'safe' && score >= 0.5) {
        finalExecutionMode = 'auto' // Execute + notify
      } else if (score < 0.5) {
        finalExecutionMode = 'needs_approval' // Needs user
      }

      return {
        ...baseDecision,
        executionMode: finalExecutionMode,
        confidenceScore: score,
        confidenceReason: reason,
      }
    }

    // Fallback if no confidence calculator
    // Still enforce NEVER_AUTO_EXECUTE_CODES
    let finalExecutionMode = baseDecision.executionMode
    if (baseDecision.riskReasonCode && NEVER_AUTO_EXECUTE_CODES.includes(baseDecision.riskReasonCode)) {
      finalExecutionMode = 'needs_approval'
    }
    
    return {
      ...baseDecision,
      executionMode: finalExecutionMode,
      confidenceScore: baseDecision.riskLevel === 'safe' ? 0.7 : baseDecision.riskLevel === 'sensitive' ? 0.4 : 0.0,
      confidenceReason: 'default confidence (no history)',
    }
  }

  private isForbidden(context: ActionContext): boolean {
    // Check explicit forbidden rules from identity
    if (this.identity.rules.some(rule => rule.toLowerCase().includes('never') || rule.toLowerCase().includes('forbidden'))) {
      return true
    }

    // Check permissions
    // This should check actual permissions table, but for now we'll check identity risk tolerance
    if (this.identity.risk_tolerance === 'low' && context.actionType.includes('send')) {
      return true
    }

    return false
  }

  private async checkSensitive(context: ActionContext): Promise<{
    isSensitive: boolean
    reasonCode: RiskReasonCode
    explanation: string
  }> {
    const text = `${context.subject || ''} ${context.content || ''} ${context.description || ''}`.toLowerCase()

    // Check for financial keywords
    const financialKeywords = ['financial', 'payment', 'invoice', 'refund', 'charge', 'cost', 'price', 'salary', 'bonus']
    if (financialKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'FINANCIAL',
        explanation: 'Contains financial content',
      }
    }

    // Check for legal keywords
    const legalKeywords = ['legal', 'contract', 'agreement', 'sign', 'commit', 'commitment', 'sue', 'lawsuit']
    if (legalKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'LEGAL',
        explanation: 'Contains legal content',
      }
    }

    // Check for HR keywords
    const hrKeywords = ['hr', 'human resources', 'complaint', 'harassment', 'terminate', 'fire', 'employee', 'staff']
    if (hrKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'HR',
        explanation: 'Contains HR content',
      }
    }

    // Check for medical keywords
    const medicalKeywords = ['medical', 'health', 'diagnosis', 'prescription', 'doctor', 'hospital', 'treatment']
    if (medicalKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'MEDICAL',
        explanation: 'Contains medical content',
      }
    }

    // Check for reputation/social media keywords
    const reputationKeywords = ['reputation', 'public', 'social media', 'post', 'tweet', 'publish', 'announce']
    if (reputationKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'REPUTATION',
        explanation: 'Contains reputation-sensitive content',
      }
    }

    // Check for explicit keywords
    const explicitKeywords = ['explicit', 'nsfw', 'adult', 'inappropriate']
    if (explicitKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'EXPLICIT',
        explanation: 'Contains explicit content',
      }
    }

    // Check for vague or unclear intent (short/generic) — but not if it matches safe patterns
    if (!SAFE_PATTERNS.some((p) => p.test(text.trim())) && (text.length < 20 || text.match(/^\s*(hi|hello|hey)\s*$/i))) {
      return {
        isSensitive: true,
        reasonCode: 'UNCLEAR_INTENT',
        explanation: 'Content is too vague to auto-reply',
      }
    }

    // Other sensitive keywords (confidential, threats, etc.)
    const otherKeywords = ['confidential', 'secret', 'nda', 'proprietary', 'threat', 'violence', 'harm']
    if (otherKeywords.some(keyword => text.includes(keyword))) {
      return {
        isSensitive: true,
        reasonCode: 'OTHER',
        explanation: 'Contains sensitive content',
      }
    }

    return {
      isSensitive: false,
      reasonCode: null,
      explanation: '',
    }
  }

  private isSafe(context: ActionContext): boolean {
    const text = `${context.content || ''} ${context.subject || ''}`.toLowerCase()

    // Check safe patterns
    return SAFE_PATTERNS.some(pattern => pattern.test(text.trim()))
  }

  private async aiEvaluate(context: ActionContext): Promise<PolicyDecision> {
    const systemPrompt = `You are a policy engine that evaluates if an action is safe to execute automatically.

SAFE actions can be auto-executed:
- Simple acknowledgments, confirmations, scheduling logistics
- Declining low-priority meetings based on user rules
- Drafting documents, summaries, outlines
- Routine administrative tasks

SENSITIVE actions require approval:
- Legal, financial, HR commitments
- Unclear intent or vague requests
- Potential reputation impact
- Conflicts or sensitive relationships

FORBIDDEN actions should never execute:
- Explicit forbidden rules
- Dangerous or harmful content

Return JSON: {riskLevel: "safe"|"sensitive"|"forbidden", explanation: "reason"}`

    const userPrompt = `Evaluate this action:

Type: ${context.actionType}
Agent: ${context.agentName}
Subject: ${context.subject || '(none)'}
Content: ${context.content?.substring(0, 500) || '(none)'}
Description: ${context.description || '(none)'}

User risk tolerance: ${this.identity.risk_tolerance}
User priorities: ${this.identity.priorities.join(', ')}

Return JSON with riskLevel and explanation.`

    try {
      const response = await generateWithIdentity(
        {
          userIdentity: {
            tone: this.identity.tone,
            communicationStyle: this.identity.communication_style || 'professional',
            priorities: this.identity.priorities,
            boundaries: this.identity.boundaries,
            rules: this.identity.rules,
          },
          task: 'Evaluate action risk',
        },
        systemPrompt,
        userPrompt
      )

      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0])
        const riskLevel = result.riskLevel || 'sensitive'
        const reasonCode = result.reasonCode || (riskLevel === 'safe' ? null : 'OTHER')
        return {
          riskLevel,
          executionMode: riskLevel === 'safe' ? 'auto' : riskLevel === 'forbidden' ? 'blocked' : 'needs_approval',
          explanation: result.explanation || 'AI evaluation completed',
          requiresApproval: riskLevel !== 'safe',
          riskReasonCode: (reasonCode || (riskLevel === 'safe' ? null : 'OTHER')) as RiskReasonCode,
          confidenceScore: riskLevel === 'safe' ? 0.7 : 0.4,
          confidenceReason: 'AI evaluation',
        } as PolicyDecision
      }
    } catch (error) {
      console.error('AI evaluation failed:', error)
    }

    // Fallback to safe but require approval if AI fails
    return {
      riskLevel: 'sensitive',
      executionMode: 'needs_approval',
      explanation: 'Uncertain risk - requires human review',
      requiresApproval: true,
      riskReasonCode: 'UNCLEAR_INTENT',
      confidenceScore: 0.3,
      confidenceReason: 'uncertain - AI evaluation failed',
    }
  }
}
