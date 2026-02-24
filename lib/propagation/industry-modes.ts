/**
 * DEPENDENCY PROPAGATION LAYER - Industry Modes
 *
 * PHASE 6: Vertical-specific verification standards.
 */

import { createClient } from '@/lib/supabase/server'

export type IndustryModeKey =
  | 'accounting_mode'
  | 'procurement_mode'
  | 'subscription_mode'
  | 'compliance_mode'

export interface IndustryMode {
  id: string
  modeKey: string
  name: string
  requiredGuarantees: string[]
  acceptableRiskThreshold: number
  requiredAttestationTypes: string[]
  configJson: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

/**
 * Get industry mode by key
 */
export async function getIndustryMode(modeKey: string): Promise<IndustryMode | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('industry_modes')
    .select('*')
    .eq('mode_key', modeKey)
    .single()

  if (error || !data) return null
  return mapToIndustryMode(data)
}

/**
 * List all industry modes
 */
export async function listIndustryModes(): Promise<IndustryMode[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('industry_modes')
    .select('*')
    .order('mode_key')

  if (error) return []
  return (data ?? []).map(mapToIndustryMode)
}

/**
 * Check if organization/workflow meets industry mode requirements
 */
export async function checkIndustryModeCompliance(
  modeKey: string,
  options: {
    attestationTypesPresent: string[]
    riskScore: number
    guaranteesPresent?: string[]
  }
): Promise<{ compliant: boolean; missing: string[] }> {
  const mode = await getIndustryMode(modeKey)
  if (!mode) return { compliant: false, missing: ['industry_mode_unknown'] }

  const missing: string[] = []

  for (const t of mode.requiredAttestationTypes) {
    if (!options.attestationTypesPresent.includes(t)) missing.push(`attestation:${t}`)
  }
  if (mode.requiredGuarantees.length > 0 && options.guaranteesPresent) {
    for (const g of mode.requiredGuarantees) {
      if (!options.guaranteesPresent.includes(g)) missing.push(`guarantee:${g}`)
    }
  }
  if (options.riskScore > mode.acceptableRiskThreshold) {
    missing.push(`risk_above_threshold:${mode.acceptableRiskThreshold}`)
  }

  return {
    compliant: missing.length === 0,
    missing,
  }
}

function mapToIndustryMode(row: any): IndustryMode {
  return {
    id: row.id,
    modeKey: row.mode_key,
    name: row.name,
    requiredGuarantees: row.required_guarantees ?? [],
    acceptableRiskThreshold: parseFloat(row.acceptable_risk_threshold),
    requiredAttestationTypes: row.required_attestation_types ?? [],
    configJson: (row.config_json as Record<string, unknown>) ?? {},
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
