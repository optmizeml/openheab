/**
 * PHASE 2: Audit Export
 * 
 * Export CSV with:
 * timestamp, organization, responsibility, action, result, verified, user involved, proof reference
 */

import { createClient } from '@/lib/supabase/server'

export interface AuditRow {
  timestamp: string
  organization: string
  responsibility: string
  action: string
  result: string
  verified: boolean
  userInvolved: string
  proofReference: string
}

/**
 * Generate audit export for an organization
 */
export async function generateAuditExport(
  organizationId: string,
  startDate?: Date,
  endDate?: Date
): Promise<AuditRow[]> {
  const supabase = await createClient()
  
  // Get organization name
  const { data: org } = await supabase
    .from('organizations')
    .select('name')
    .eq('id', organizationId)
    .single()
  
  const orgName = org?.name || 'Unknown'
  
  // Get all responsibilities for organization
  const { data: responsibilities } = await supabase
    .from('responsibilities')
    .select('id, outcome')
    .eq('organization_id', organizationId)
  
  if (!responsibilities || responsibilities.length === 0) {
    return []
  }
  
  const respIds = responsibilities.map(r => r.id)
  const respMap = new Map(responsibilities.map(r => [r.id, r.outcome]))
  
  // Get goals for organization (via responsibilities)
  const { data: goals } = await supabase
    .from('goals')
    .select('id, intent_text, user_id, metadata')
    .eq('organization_id', organizationId)
  
  // Actually, we need to get goals that belong to responsibilities
  // Let's get runs for organization responsibilities
  const goalIds = goals?.map(g => g.id) || []
  
  if (goalIds.length === 0) {
    return []
  }
  
  // Build query for execution runs
  let query = supabase
    .from('execution_runs')
    .select(`
      id,
      goal_id,
      status,
      started_at,
      ended_at,
      metadata,
      goals!inner(intent_text, user_id, responsibilities!inner(organization_id, outcome))
    `)
    .in('goal_id', goalIds)
  
  if (startDate) {
    query = query.gte('started_at', startDate.toISOString())
  }
  if (endDate) {
    query = query.lte('started_at', endDate.toISOString())
  }
  
  const { data: runs } = await query.order('started_at', { ascending: false })
  
  if (!runs) {
    return []
  }
  
  // Get proof anchors for runs
  const runIds = runs.map(r => r.id)
  const { data: events } = await supabase
    .from('execution_events')
    .select('run_id, kind, data_json')
    .in('run_id', runIds)
    .in('kind', ['execution_completed', 'plan_step_completed'])
  
  const proofMap = new Map<string, number>()
  for (const event of (events || [])) {
    const proofCount = (event.data_json as any)?.proofAnchorCount || 0
    if (proofCount > 0) {
      proofMap.set(event.run_id, proofCount)
    }
  }
  
  // Get guarantees
  const { data: guarantees } = await supabase
    .from('run_guarantees')
    .select('run_id, guarantee_type, satisfied')
    .in('run_id', runIds)
  
  const verifiedMap = new Map<string, boolean>()
  for (const guarantee of (guarantees || [])) {
    if (guarantee.guarantee_type === 'verified' && guarantee.satisfied) {
      verifiedMap.set(guarantee.run_id, true)
    }
  }
  
  // Build audit rows
  const rows: AuditRow[] = []
  
  for (const run of runs) {
    const goal = (run as any).goals
    const responsibility = (goal as any)?.responsibilities?.[0]
    const responsibilityName = responsibility?.outcome || goal?.intent_text || 'Unknown'
    const userInvolved = goal?.user_id || 'Unknown'
    
    // PHASE 7: Include source and external reference in audit
    const goalMetadata = goal?.metadata || {}
    const source = goalMetadata.source || 'user'
    const externalReferenceId = goalMetadata.external_reference_id || null
    
    rows.push({
      timestamp: run.started_at || new Date().toISOString(),
      organization: orgName,
      responsibility: responsibilityName,
      action: goal?.intent_text || 'Unknown',
      result: run.status || 'unknown',
      verified: verifiedMap.get(run.id) || false,
      userInvolved: source === 'external_system' ? `API:${goalMetadata.api_key_id?.substring(0, 8)}` : userInvolved,
      proofReference: proofMap.get(run.id) 
        ? `proof_${run.id}_${proofMap.get(run.id)}anchors${externalReferenceId ? `_ext:${externalReferenceId}` : ''}`
        : 'none',
    })
  }
  
  return rows
}

/**
 * Convert audit rows to CSV
 */
export function auditRowsToCSV(rows: AuditRow[]): string {
  const headers = [
    'timestamp',
    'organization',
    'responsibility',
    'action',
    'result',
    'verified',
    'user_involved',
    'proof_reference',
  ]
  
  const csvRows = [
    headers.join(','),
    ...rows.map(row => [
      row.timestamp,
      `"${row.organization.replace(/"/g, '""')}"`,
      `"${row.responsibility.replace(/"/g, '""')}"`,
      `"${row.action.replace(/"/g, '""')}"`,
      row.result,
      row.verified ? 'true' : 'false',
      row.userInvolved,
      row.proofReference,
    ].join(',')),
  ]
  
  return csvRows.join('\n')
}
