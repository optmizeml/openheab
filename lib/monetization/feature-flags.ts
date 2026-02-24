/**
 * ExecutionOS v2.2 — Enterprise feature flags. Never mixed with core verification.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export interface OrganizationFeatures {
  audit_export: boolean
  economic_weight: boolean
  drift_alerts: boolean
  extended_history: boolean
  sla_priority: boolean
}

const DEFAULT_FEATURES: OrganizationFeatures = {
  audit_export: false,
  economic_weight: false,
  drift_alerts: false,
  extended_history: false,
  sla_priority: false,
}

export async function getOrganizationFeatures(
  supabase: SupabaseClient,
  organizationId: string
): Promise<OrganizationFeatures> {
  const { data } = await supabase
    .from('organization_features')
    .select('audit_export, economic_weight, drift_alerts, extended_history, sla_priority')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (!data) return { ...DEFAULT_FEATURES }

  return {
    audit_export: data.audit_export === true,
    economic_weight: data.economic_weight === true,
    drift_alerts: data.drift_alerts === true,
    extended_history: data.extended_history === true,
    sla_priority: data.sla_priority === true,
  }
}

export async function setOrganizationFeatures(
  supabase: SupabaseClient,
  organizationId: string,
  features: Partial<OrganizationFeatures>
): Promise<void> {
  try {
    await supabase
      .from('organization_features')
      .upsert(
        {
          organization_id: organizationId,
          ...features,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id' }
      )
  } catch {}
}
