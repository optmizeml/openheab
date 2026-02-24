/**
 * Competence Awareness Layer
 * 
 * PHASE E — COMPETENCE AWARENESS LAYER
 * 
 * System must know what it is good at and what it is weak at.
 * Features:
 * - Per-domain confidence tracking
 * - Escalation when confidence < threshold
 * - Honest language ("I can do this, but I'm less confident than usual.")
 */

import { createClient } from '@/lib/supabase/server'
import type { RouterOutput } from './router'

export interface DomainCompetence {
  domain: string
  confidence: number // 0.0 - 1.0
  successRate: number // 0.0 - 1.0
  attemptCount: number
  successCount: number
  lastAttemptAt: string
  lastSuccessAt?: string
  averageConfidence: number
  competenceLevel: 'expert' | 'proficient' | 'capable' | 'learning' | 'novice'
}

export interface CompetenceAssessment {
  domain: string
  currentConfidence: number
  historicalConfidence: number
  competenceLevel: DomainCompetence['competenceLevel']
  isBelowThreshold: boolean
  threshold: number
  honestMessage?: string
  shouldEscalate: boolean
}

export interface CompetenceStats {
  domain: string
  totalAttempts: number
  totalSuccesses: number
  successRate: number
  averageConfidence: number
  competenceLevel: DomainCompetence['competenceLevel']
  lastAttemptAt: string
  lastSuccessAt?: string
}

/**
 * Get competence for a domain
 */
export async function getDomainCompetence(
  userId: string,
  domain: string
): Promise<DomainCompetence | null> {
  const supabase = await createClient()

  const { data: stats, error } = await supabase
    .from('competence_tracking')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .single()

  if (error || !stats) {
    return null
  }

  return mapCompetenceFromDb(stats)
}

/**
 * Record an attempt and its outcome
 */
export async function recordCompetenceAttempt(
  userId: string,
  domain: string,
  confidence: number,
  success: boolean,
  runId?: string
): Promise<void> {
  const supabase = await createClient()

  // Get existing stats
  const { data: existing } = await supabase
    .from('competence_tracking')
    .select('*')
    .eq('user_id', userId)
    .eq('domain', domain)
    .single()

  if (existing) {
    // Update existing
    const newAttemptCount = existing.attempt_count + 1
    const newSuccessCount = existing.success_count + (success ? 1 : 0)
    const newSuccessRate = newSuccessCount / newAttemptCount
    const newAverageConfidence = (existing.average_confidence * existing.attempt_count + confidence) / newAttemptCount

    await supabase
      .from('competence_tracking')
      .update({
        attempt_count: newAttemptCount,
        success_count: newSuccessCount,
        success_rate: newSuccessRate,
        average_confidence: newAverageConfidence,
        last_attempt_at: new Date().toISOString(),
        last_success_at: success ? new Date().toISOString() : existing.last_success_at,
        competence_level: calculateCompetenceLevel(newSuccessRate, newAverageConfidence),
      })
      .eq('id', existing.id)
  } else {
    // Create new
    await supabase
      .from('competence_tracking')
      .insert({
        user_id: userId,
        domain,
        attempt_count: 1,
        success_count: success ? 1 : 0,
        success_rate: success ? 1.0 : 0.0,
        average_confidence: confidence,
        last_attempt_at: new Date().toISOString(),
        last_success_at: success ? new Date().toISOString() : null,
        competence_level: calculateCompetenceLevel(success ? 1.0 : 0.0, confidence),
      })
  }
}

/**
 * Assess competence for a domain and current confidence
 */
export async function assessCompetence(
  userId: string,
  domain: string,
  currentConfidence: number,
  threshold: number = 0.7
): Promise<CompetenceAssessment> {
  const competence = await getDomainCompetence(userId, domain)

  if (!competence) {
    // No historical data - assume learning level
    return {
      domain,
      currentConfidence,
      historicalConfidence: currentConfidence,
      competenceLevel: 'learning',
      isBelowThreshold: currentConfidence < threshold,
      threshold,
      honestMessage: generateHonestMessage('learning', currentConfidence, threshold),
      shouldEscalate: currentConfidence < threshold,
    }
  }

  const isBelowThreshold = currentConfidence < threshold || competence.confidence < threshold
  const shouldEscalate = isBelowThreshold && competence.competenceLevel !== 'expert'

  return {
    domain,
    currentConfidence,
    historicalConfidence: competence.confidence,
    competenceLevel: competence.competenceLevel,
    isBelowThreshold,
    threshold,
    honestMessage: generateHonestMessage(competence.competenceLevel, currentConfidence, threshold, competence),
    shouldEscalate,
  }
}

/**
 * Calculate competence level from success rate and average confidence
 */
function calculateCompetenceLevel(
  successRate: number,
  averageConfidence: number
): DomainCompetence['competenceLevel'] {
  const combinedScore = (successRate * 0.6 + averageConfidence * 0.4)

  if (combinedScore >= 0.9) return 'expert'
  if (combinedScore >= 0.75) return 'proficient'
  if (combinedScore >= 0.6) return 'capable'
  if (combinedScore >= 0.4) return 'learning'
  return 'novice'
}

/**
 * Generate honest message about competence
 */
function generateHonestMessage(
  competenceLevel: DomainCompetence['competenceLevel'],
  currentConfidence: number,
  threshold: number,
  competence?: DomainCompetence
): string {
  const isBelowThreshold = currentConfidence < threshold

  if (!isBelowThreshold) {
    // Above threshold - can be confident
    switch (competenceLevel) {
      case 'expert':
        return 'I\'m handling this.'
      case 'proficient':
        return 'I\'m handling this.'
      case 'capable':
        return 'I\'m handling this. I\'ll be careful.'
      case 'learning':
        return 'I\'m handling this. I\'m still learning in this area, so I\'ll adjust if needed.'
      case 'novice':
        return 'I\'m handling this. I\'m less experienced here, so I\'ll adjust if needed.'
    }
  } else {
    // Below threshold - be honest about limitations
    switch (competenceLevel) {
      case 'expert':
        return 'I can do this, but I\'m less confident than usual. Let me proceed carefully.'
      case 'proficient':
        return 'I can do this, but I\'m not as confident as I usually am in this area.'
      case 'capable':
        return 'I can try this, but I\'m less confident than usual. I may need your help.'
      case 'learning':
        return 'I\'m handling this. I\'m still learning in this area, so I\'ll proceed carefully and adjust if needed.'
      case 'novice':
        return 'I\'m not very experienced with this, so I\'m less confident. I\'d recommend getting help or doing more research first.'
    }
  }
}

/**
 * Get all domain competences for a user
 */
export async function getAllDomainCompetences(userId: string): Promise<DomainCompetence[]> {
  const supabase = await createClient()

  const { data: stats, error } = await supabase
    .from('competence_tracking')
    .select('*')
    .eq('user_id', userId)
    .order('success_rate', { ascending: false })
    .order('average_confidence', { ascending: false })

  if (error) {
    console.warn('Failed to get domain competences:', error)
    return []
  }

  return (stats || []).map(mapCompetenceFromDb)
}

/**
 * Get competence stats for a domain
 */
export async function getCompetenceStats(
  userId: string,
  domain: string
): Promise<CompetenceStats | null> {
  const competence = await getDomainCompetence(userId, domain)
  if (!competence) return null

  return {
    domain: competence.domain,
    totalAttempts: competence.attemptCount,
    totalSuccesses: competence.successCount,
    successRate: competence.successRate,
    averageConfidence: competence.averageConfidence,
    competenceLevel: competence.competenceLevel,
    lastAttemptAt: competence.lastAttemptAt,
    lastSuccessAt: competence.lastSuccessAt,
  }
}

/**
 * Check if system should escalate due to low competence
 */
export async function shouldEscalateForCompetence(
  userId: string,
  domain: string,
  currentConfidence: number,
  threshold: number = 0.7
): Promise<boolean> {
  const assessment = await assessCompetence(userId, domain, currentConfidence, threshold)
  return assessment.shouldEscalate
}

/**
 * Get honest competence message for a domain
 */
export async function getHonestCompetenceMessage(
  userId: string,
  domain: string,
  currentConfidence: number,
  threshold: number = 0.7
): Promise<string> {
  const assessment = await assessCompetence(userId, domain, currentConfidence, threshold)
  return assessment.honestMessage || 'I can help with this.'
}

/**
 * Map database row to DomainCompetence
 */
function mapCompetenceFromDb(row: any): DomainCompetence {
  return {
    domain: row.domain,
    confidence: row.average_confidence || 0,
    successRate: row.success_rate || 0,
    attemptCount: row.attempt_count || 0,
    successCount: row.success_count || 0,
    lastAttemptAt: row.last_attempt_at,
    lastSuccessAt: row.last_success_at,
    averageConfidence: row.average_confidence || 0,
    competenceLevel: row.competence_level || 'learning',
  }
}

/**
 * Get default competence threshold for a domain
 */
export function getDefaultCompetenceThreshold(domain: string): number {
  // Higher threshold for critical domains
  const criticalDomains = ['safety', 'security', 'financial', 'legal', 'medical']
  if (criticalDomains.includes(domain.toLowerCase())) {
    return 0.85
  }

  // Medium threshold for standard domains
  return 0.7
}
