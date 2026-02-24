/**
 * Universal Web Skill Library — composable skills with proof anchors.
 * Each skill returns proof anchors (screenshots, URLs, extracted IDs).
 */

export interface SkillResult {
  success: boolean
  proofAnchors: SkillProofAnchor[]
  error?: string
  metadata?: Record<string, unknown>
}

export type SkillId = 'login' | 'search' | 'fillForm' | 'checkout' | 'upload' | 'scrape'

export interface SkillProofAnchor {
  type: 'screenshot' | 'url' | 'id' | 'receipt'
  value: string
  label?: string
}

export interface SkillDefinition {
  id: SkillId
  name: string
  description: string
  domainHint?: string // e.g. "auth", "ecommerce"
  proofPoints: string[] // What proof to capture (e.g. "final URL", "screenshot")
}
