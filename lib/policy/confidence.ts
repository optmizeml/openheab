// Confidence scoring for execute-first behavior
import { createServiceClient } from '@/lib/supabase/service'
import type { ActionContext, PolicyDecision } from './engine'

export interface ConfidenceFactors {
  riskLevel: 'safe' | 'sensitive' | 'forbidden'
  pastApprovals: number
  pastOverrides: number
  clarityScore: number // 0-1 based on content clarity
  ruleMatch: boolean
}

export class ConfidenceCalculator {
  constructor(private userId: string) {
    this.supabase = createServiceClient()
  }

  private supabase = createServiceClient()

  async calculateConfidence(
    context: ActionContext,
    decision: Omit<PolicyDecision, 'confidenceScore' | 'confidenceReason'>
  ): Promise<{ score: number; reason: string }> {
    // Base confidence from risk level
    let baseScore = decision.riskLevel === 'safe' ? 0.8 : decision.riskLevel === 'sensitive' ? 0.5 : 0.0

    // Get past feedback for similar actions
    const { pastApprovals, pastOverrides } = await this.getPastFeedback(context)

    // Calculate approval rate (higher = more confidence)
    const totalFeedback = pastApprovals + pastOverrides
    if (totalFeedback > 0) {
      const approvalRate = pastApprovals / totalFeedback
      // Blend base score with approval rate (70% base, 30% history)
      baseScore = baseScore * 0.7 + approvalRate * 0.3
    }

    // Adjust for clarity
    const clarityScore = this.assessClarity(context)
    baseScore = baseScore * 0.9 + clarityScore * 0.1

    // Adjust for rule matching
    const ruleMatch = this.checkRuleMatch(context)
    if (ruleMatch) {
      baseScore = Math.min(1.0, baseScore + 0.1)
    }

    // Ensure score is in valid range
    const score = Math.max(0, Math.min(1, baseScore))

    // Generate reason
    const reasons: string[] = []
    if (decision.riskLevel === 'safe') reasons.push('safe action type')
    if (decision.riskLevel === 'sensitive') reasons.push('sensitive action')
    if (decision.riskLevel === 'forbidden') reasons.push('forbidden action')
    if (pastApprovals > 0) reasons.push(`${pastApprovals} past approval${pastApprovals > 1 ? 's' : ''}`)
    if (clarityScore > 0.7) reasons.push('clear intent')
    if (ruleMatch) reasons.push('matches user rules')
    if (pastOverrides > 0 && pastOverrides > pastApprovals) {
      reasons.push(`reduced by ${pastOverrides} override${pastOverrides > 1 ? 's' : ''}`)
    }

    return {
      score,
      reason: reasons.length > 0 ? reasons.join(', ') : 'default confidence',
    }
  }

  private async getPastFeedback(context: ActionContext): Promise<{ pastApprovals: number; pastOverrides: number }> {
    // Get similar past actions
    const { data: similarActions } = await this.supabase
      .from('agent_actions')
      .select('status, overridden')
      .eq('user_id', this.userId)
      .eq('action_type', context.actionType)
      .order('created_at', { ascending: false })
      .limit(10)

    if (!similarActions) {
      return { pastApprovals: 0, pastOverrides: 0 }
    }

    const pastApprovals = similarActions.filter(a => a.status === 'completed' && !a.overridden).length
    const pastOverrides = similarActions.filter(a => a.overridden === true).length

    return { pastApprovals, pastOverrides }
  }

  private assessClarity(context: ActionContext): number {
    const text = `${context.subject || ''} ${context.content || ''} ${context.description || ''}`.trim()
    
    if (text.length === 0) return 0.0
    if (text.length < 10) return 0.3 // Very short = unclear
    if (text.length < 50) return 0.6 // Short = somewhat clear
    if (text.length > 500) return 0.9 // Detailed = very clear
    
    // Check for question marks (indicates need for response)
    if (text.includes('?')) return 0.8
    
    return 0.7 // Default moderate clarity
  }

  private checkRuleMatch(context: ActionContext): boolean {
    // This would check against user's rules
    // For now, return false (can be enhanced)
    return false
  }

  async recordFeedback(
    actionId: string,
    wasApproved: boolean,
    pattern?: Record<string, any>
  ): Promise<void> {
    // Store feedback for learning
    await this.supabase.from('feedback_corrections').insert({
      user_id: this.userId,
      resource_type: 'agent_action',
      resource_id: actionId,
      correction_type: wasApproved ? 'approval' : 'override',
      pattern_match: pattern || {},
      confidence_impact: wasApproved ? 0.1 : -0.1, // Positive for approvals, negative for overrides
    })
  }
}
