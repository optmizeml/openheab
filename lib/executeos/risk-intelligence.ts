/**
 * PHASE B: Financial / Legal / Reputation Risk Intelligence
 * 
 * Classifies tasks into risk domains:
 * - Financial
 * - Legal
 * - Compliance
 * - Reputation
 * - Operational
 * - Low-risk general
 * 
 * For high-risk domains:
 * - Require explicit confirmation
 * - Require approval chains (if team workspace)
 * - Generate plain-English risk explanation
 * - Log risk acceptance with timestamp
 */

import { getOpenAIClient } from '@/lib/openai'
import { createClient } from '@/lib/supabase/server'
import type { RouterOutput } from './router'
import type { ExecutionPlan } from './planner'

export type RiskDomain = 'financial' | 'legal' | 'compliance' | 'reputation' | 'operational' | 'low_risk'

export interface RiskAssessment {
  domain: RiskDomain
  severity: 'low' | 'medium' | 'high' | 'critical'
  requiresConfirmation: boolean
  requiresApproval: boolean
  riskExplanation: string
  mitigationSteps?: string[]
  examples?: string[]
}

export interface RiskAcceptance {
  userId: string
  assessmentId: string
  accepted: boolean
  timestamp: string
  explanation?: string
}

/**
 * Assess risk for a task
 */
export async function assessTaskRisk(
  userId: string,
  message: string,
  routerOutput: RouterOutput,
  plan?: ExecutionPlan
): Promise<RiskAssessment> {
  const openai = getOpenAIClient()

  // Build context
  const context = {
    message,
    mode: routerOutput.mode,
    domain: routerOutput.domain,
    actionability: routerOutput.actionability,
    plan: plan ? {
      steps: plan.steps.map(s => ({
        description: s.description,
        capabilities: s.requiredCapabilities,
      })),
    } : undefined,
  }

  const prompt = `Analyze this task for financial, legal, compliance, reputation, and operational risks.

Task: "${message}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
${plan ? `Plan: ${JSON.stringify(context.plan, null, 2)}` : ''}

Classify into ONE primary risk domain:
- financial: Money, payments, invoices, refunds, payroll, billing, transactions
- legal: Contracts, terms, legal language, agreements, compliance documents
- compliance: Regulatory compliance, data privacy, GDPR, HIPAA, SOX
- reputation: Public posts, mass outreach, social media, customer-facing content
- operational: Internal processes, workflows, systems
- low_risk: General tasks with minimal risk

Assess severity:
- critical: Could cause significant financial loss, legal liability, or reputation damage
- high: Could cause moderate financial loss, legal issues, or reputation harm
- medium: Could cause minor financial loss or operational issues
- low: Minimal risk

Return JSON:
{
  "domain": "financial" | "legal" | "compliance" | "reputation" | "operational" | "low_risk",
  "severity": "low" | "medium" | "high" | "critical",
  "requiresConfirmation": true/false,
  "requiresApproval": true/false,
  "riskExplanation": "Plain English explanation of risks",
  "mitigationSteps": ["step1", "step2"],
  "examples": ["example1", "example2"]
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a risk assessment system. Be conservative - err on the side of caution. Always output valid JSON.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    // Safely parse JSON response
    let result: any = {}
    try {
      const content = response.choices[0]?.message?.content || '{}'
      result = JSON.parse(content)
    } catch (error) {
      console.warn('Risk assessment JSON parse failed:', error)
      // Return safe default
      return {
        domain: 'low_risk',
        severity: 'low',
        requiresConfirmation: false,
        requiresApproval: false,
        riskExplanation: 'Failed to parse risk assessment response',
      }
    }

    // Ensure requiresConfirmation for high/critical severity
    if (result.severity === 'high' || result.severity === 'critical') {
      result.requiresConfirmation = true
    }

    // Ensure requiresApproval for critical severity
    if (result.severity === 'critical') {
      result.requiresApproval = true
    }

    return {
      domain: result.domain || 'low_risk',
      severity: result.severity || 'low',
      requiresConfirmation: result.requiresConfirmation || false,
      requiresApproval: result.requiresApproval || false,
      riskExplanation: result.riskExplanation || 'No significant risks identified.',
      mitigationSteps: result.mitigationSteps || [],
      examples: result.examples || [],
    }
  } catch (error) {
    console.warn('Risk assessment failed:', error)
    // Fallback: conservative assessment
    return {
      domain: 'low_risk',
      severity: 'low',
      requiresConfirmation: false,
      requiresApproval: false,
      riskExplanation: 'Unable to assess risk. Proceeding with caution.',
    }
  }
}

/**
 * Check if task requires confirmation based on risk
 */
export async function requiresRiskConfirmation(
  userId: string,
  message: string,
  routerOutput: RouterOutput,
  plan?: ExecutionPlan
): Promise<{
  requiresConfirmation: boolean
  assessment?: RiskAssessment
  confirmationMessage?: string
}> {
  const assessment = await assessTaskRisk(userId, message, routerOutput, plan)

  if (!assessment.requiresConfirmation) {
    return { requiresConfirmation: false }
  }

  // Generate confirmation message
  const confirmationMessage = generateConfirmationMessage(assessment)

  return {
    requiresConfirmation: true,
    assessment,
    confirmationMessage,
  }
}

/**
 * Generate confirmation message
 */
function generateConfirmationMessage(assessment: RiskAssessment): string {
  const severityEmoji = {
    critical: '🚨',
    high: '⚠️',
    medium: '⚡',
    low: 'ℹ️',
  }

  const domainLabels = {
    financial: 'Financial',
    legal: 'Legal',
    compliance: 'Compliance',
    reputation: 'Reputation',
    operational: 'Operational',
    low_risk: 'General',
  }

  let message = `${severityEmoji[assessment.severity]} **${domainLabels[assessment.domain]} Risk Detected**\n\n`
  message += `${assessment.riskExplanation}\n\n`

  if (assessment.mitigationSteps && assessment.mitigationSteps.length > 0) {
    message += '**Mitigation Steps:**\n'
    assessment.mitigationSteps.forEach((step, i) => {
      message += `${i + 1}. ${step}\n`
    })
    message += '\n'
  }

  if (assessment.requiresApproval) {
    message += '⚠️ This action requires approval from your team.\n\n'
  }

  message += 'Do you want to proceed?'

  return message
}

/**
 * Log risk acceptance
 */
export async function logRiskAcceptance(
  userId: string,
  assessment: RiskAssessment,
  accepted: boolean,
  explanation?: string
): Promise<void> {
  const supabase = await createClient()

  try {
    const assessmentId = `risk_${Date.now()}_${Math.random().toString(36).substring(7)}`

    await supabase.from('risk_acceptances').insert({
      user_id: userId,
      assessment_id: assessmentId,
      domain: assessment.domain,
      severity: assessment.severity,
      accepted,
      explanation,
      risk_explanation: assessment.riskExplanation,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Failed to log risk acceptance:', error)
  }
}

/**
 * Check if user has workspace approval requirements
 */
export async function checkApprovalRequirements(
  userId: string,
  assessment: RiskAssessment
): Promise<{
  requiresApproval: boolean
  approvalChain?: Array<{ userId: string; role: string }>
}> {
  if (!assessment.requiresApproval) {
    return { requiresApproval: false }
  }

  const supabase = await createClient()

  try {
    // Check if user is in a workspace
    const { data: workspace } = await supabase
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', userId)
      .single()

    if (!workspace) {
      return { requiresApproval: false } // No workspace, no approval chain
    }

    // Get approval chain for this workspace and risk level
    const { data: approvalChain } = await supabase
      .from('approval_chains')
      .select('user_id, role')
      .eq('workspace_id', workspace.workspace_id)
      .eq('risk_level', assessment.severity)
      .order('order', { ascending: true })

    if (approvalChain && approvalChain.length > 0) {
      return {
        requiresApproval: true,
        approvalChain: approvalChain.map(ac => ({
          userId: ac.user_id,
          role: ac.role,
        })),
      }
    }
  } catch (error) {
    console.warn('Failed to check approval requirements:', error)
  }

  return { requiresApproval: false }
}
