/**
 * UNIVERSAL PORTAL INTELLIGENCE LAYER — SECTION 2: Build Blueprint from Skills
 * When persistent case maintained + verification confirmed: convert skill + playbook + routes into PORTAL BLUEPRINT.
 * Strip user-specific data, hash domain, extract navigation/verification/recovery patterns.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import type {
  PortalBlueprint,
  PortalRoute,
  PortalVerifier,
  PortalRecoveryPattern,
  PortalCapabilities,
  SiteCategory,
  BlockerType,
} from './types'
import { createHash } from 'crypto'

const MIN_SUCCESSFUL_RUNS = 3
const MIN_CONFIDENCE_THRESHOLD = 0.6

function hashDomainFingerprint(domain: string): string {
  const normalized = domain.toLowerCase().replace(/^www\./, '').trim()
  if (normalized.length === 0) return ''
  let h = 0
  for (let i = 0; i < normalized.length; i++) {
    h = (h << 5) - h + normalized.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}

function hashRouteSignature(patterns: unknown[]): string {
  const canonical = JSON.stringify(patterns)
  return createHash('sha256').update(canonical).digest('hex').slice(0, 16)
}

/**
 * Infer site category from goal type and domain patterns.
 */
function inferSiteCategory(goalType: string, domain: string): SiteCategory {
  const domainLower = domain.toLowerCase()
  if (domainLower.includes('billing') || domainLower.includes('invoice') || goalType.includes('invoice')) {
    return 'billing_portal'
  }
  if (domainLower.includes('bank') || domainLower.includes('financial')) {
    return 'banking_like'
  }
  if (domainLower.includes('gov') || domainLower.includes('government')) {
    return 'government'
  }
  if (domainLower.includes('utility') || domainLower.includes('electric') || domainLower.includes('water')) {
    return 'utility'
  }
  if (goalType.includes('subscription') || goalType.includes('cancel') || goalType.includes('plan')) {
    return 'saas_dashboard'
  }
  return 'ecommerce'
}

/**
 * Extract navigation patterns from skill bundle (anonymized).
 */
function extractNavPatterns(skillJson: any): unknown[] {
  const patterns: unknown[] = []
  if (skillJson.navigation?.patterns) {
    for (const p of skillJson.navigation.patterns) {
      patterns.push({
        type: p.type,
        keywords: p.keywords?.map((k: string) => k.toLowerCase()),
        landmarkRoles: p.landmarkRoles,
      })
    }
  }
  return patterns
}

/**
 * Extract landmark sequence from skill bundle.
 */
function extractLandmarkSequence(skillJson: any): unknown[] {
  const sequence: unknown[] = []
  if (skillJson.navigation?.landmarkSequence) {
    for (const lm of skillJson.navigation.landmarkSequence) {
      sequence.push({
        role: lm.role,
        textPattern: lm.textPattern?.toLowerCase(),
        relativePosition: lm.relativePosition,
      })
    }
  }
  return sequence
}

/**
 * Extract verification patterns from skill bundle.
 */
function extractVerificationPatterns(skillJson: any): {
  independenceClasses: string[]
  signals: unknown[]
} {
  const classes: string[] = []
  const signals: unknown[] = []

  if (skillJson.verification?.sources) {
    for (const src of skillJson.verification.sources) {
      if (src.independenceClass && !classes.includes(src.independenceClass)) {
        classes.push(src.independenceClass)
      }
      if (src.signals) {
        signals.push(...src.signals.map((s: string) => s.toLowerCase()))
      }
    }
  }

  return { independenceClasses: classes, signals: [...new Set(signals)] }
}

/**
 * Extract recovery patterns from skill bundle.
 */
function extractRecoveryPatterns(skillJson: any): Array<{ blockerType: BlockerType; strategy: Record<string, unknown> }> {
  const patterns: Array<{ blockerType: BlockerType; strategy: Record<string, unknown> }> = []
  if (skillJson.recovery) {
    for (const r of skillJson.recovery) {
      if (r.blockerType) {
        patterns.push({
          blockerType: r.blockerType as BlockerType,
          strategy: {
            action: r.action,
            waitTime: r.waitTime,
            retryCount: r.retryCount,
          },
        })
      }
    }
  }
  return patterns
}

/**
 * Validate blueprint data contains NO PII (SECTION 6: Privacy Guarantee).
 */
function validateBlueprintPrivacy(data: {
  navPatterns?: unknown[]
  landmarkSequence?: unknown[]
  signals?: unknown[]
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const piiPatterns = [
    /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
    /\b\d{3}-\d{2}-\d{4}\b/, // SSN
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
    /\$\d+\.?\d*/, // Dollar amounts
    /\b(invoice|receipt|order)\s+#?\d{4,}\b/i, // Invoice numbers
  ]

  const checkText = (text: string, context: string) => {
    for (const pattern of piiPatterns) {
      if (pattern.test(text)) {
        errors.push(`PII detected in ${context}: ${text.slice(0, 50)}`)
      }
    }
  }

  const checkArray = (arr: unknown[], context: string) => {
    for (const item of arr) {
      if (typeof item === 'string') {
        checkText(item, context)
      } else if (typeof item === 'object' && item !== null) {
        const str = JSON.stringify(item)
        checkText(str, context)
      }
    }
  }

  if (data.navPatterns) checkArray(data.navPatterns, 'navPatterns')
  if (data.landmarkSequence) checkArray(data.landmarkSequence, 'landmarkSequence')
  if (data.signals) checkArray(data.signals, 'signals')

  return { valid: errors.length === 0, errors }
}

/**
 * Build portal blueprint from successful skill run.
 * Called when persistent case maintained + verification confirmed.
 */
export async function buildBlueprintFromSkill(
  skillId: string,
  runId: string,
  domain: string,
  goalType: string
): Promise<PortalBlueprint | null> {
  const supabase = await createClient()

  const { data: skill } = await supabase.from('operator_skills').select('*').eq('id', skillId).single()
  if (!skill) return null

  const { data: runs } = await supabase
    .from('skill_runs')
    .select('result, verify_class_count')
    .eq('skill_id', skillId)
    .eq('result', 'success')
    .gte('verify_class_count', 2)
    .order('created_at', { ascending: false })
    .limit(100)

  if ((runs ?? []).length < MIN_SUCCESSFUL_RUNS) {
    return null
  }

  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const domainFingerprint = hashDomainFingerprint(domain)
  const siteCategory = inferSiteCategory(goalType, domain)

  const skillJson = skill.skill_json as any
  const navPatterns = extractNavPatterns(skillJson)
  const landmarkSequence = extractLandmarkSequence(skillJson)
  const verification = extractVerificationPatterns(skillJson)
  const recoveryPatterns = extractRecoveryPatterns(skillJson)

  const privacyCheck = validateBlueprintPrivacy({
    navPatterns,
    landmarkSequence,
    signals: verification.signals,
  })

  if (!privacyCheck.valid) {
    console.warn(`Blueprint privacy validation failed: ${privacyCheck.errors.join(', ')}`)
    return null
  }

  const { data: existing } = await supabase
    .from('portal_blueprints')
    .select('*')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .order('version', { ascending: false })
    .limit(1)
    .single()

  let blueprint: PortalBlueprint
  if (existing) {
    const newVersion = ((existing as any).version ?? 1) + 1
    const { data: created } = await supabase
      .from('portal_blueprints')
      .insert({
        auth_family_key: authFamilyKey,
        domain_fingerprint: domainFingerprint,
        site_category: siteCategory,
        confidence_score: Math.min(1, ((existing as any).confidence_score ?? 0.5) * 0.9 + 0.1),
        reliability_score: Math.min(1, ((existing as any).reliability_score ?? 0.5) * 0.9 + 0.1),
        sample_size: ((existing as any).sample_size ?? 0) + 1,
        version: newVersion,
        previous_version_id: existing.id,
        last_validated_at: new Date().toISOString(),
      })
      .select()
      .single()
    blueprint = mapBlueprint(created!)
  } else {
    const { data: created } = await supabase
      .from('portal_blueprints')
      .insert({
        auth_family_key: authFamilyKey,
        domain_fingerprint: domainFingerprint,
        site_category: siteCategory,
        confidence_score: 0.7,
        reliability_score: 0.6,
        sample_size: (runs ?? []).length,
        version: 1,
        last_validated_at: new Date().toISOString(),
      })
      .select()
      .single()
    blueprint = mapBlueprint(created!)
  }

  const routeSignatureHash = hashRouteSignature(navPatterns)
  await supabase
    .from('portal_routes')
    .upsert(
      {
        blueprint_id: blueprint.id,
        goal_type: goalType,
        route_signature_hash: routeSignatureHash,
        nav_patterns_json: navPatterns,
        landmark_sequence_json: landmarkSequence,
        success_rate: 0.7,
        avg_steps: (skillJson.navigation?.avgSteps as number) ?? 5,
        last_used_at: new Date().toISOString(),
      },
      { onConflict: 'blueprint_id,goal_type,route_signature_hash' }
    )

  await supabase
    .from('portal_verifiers')
    .upsert(
      {
        blueprint_id: blueprint.id,
        goal_type: goalType,
        independence_classes_json: verification.independenceClasses,
        signals_json: verification.signals,
        reliability_score: 0.7,
      },
      { onConflict: 'blueprint_id,goal_type' }
    )

  for (const rp of recoveryPatterns) {
    await supabase
      .from('portal_recovery_patterns')
      .upsert(
        {
          blueprint_id: blueprint.id,
          blocker_type: rp.blockerType,
          resolution_strategy_json: rp.strategy,
          success_rate: 0.6,
          sample_count: 1,
        },
        { onConflict: 'blueprint_id,blocker_type' }
      )
  }

  await supabase
    .from('portal_capabilities')
    .upsert(
      {
        blueprint_id: blueprint.id,
        supported_goals_json: [goalType],
      },
      { onConflict: 'blueprint_id' }
    )

  return blueprint
}

function mapBlueprint(row: any): PortalBlueprint {
  return {
    id: row.id,
    authFamilyKey: row.auth_family_key,
    domainFingerprint: row.domain_fingerprint,
    siteCategory: row.site_category,
    confidenceScore: parseFloat(row.confidence_score ?? 0.5),
    reliabilityScore: parseFloat(row.reliability_score ?? 0.5),
    sampleSize: parseInt(row.sample_size ?? 0, 10),
    version: parseInt(row.version ?? 1, 10),
    previousVersionId: row.previous_version_id,
    lastValidatedAt: row.last_validated_at ? new Date(row.last_validated_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
