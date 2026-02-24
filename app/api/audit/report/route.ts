/**
 * RRL — Periodic audit report. Monthly operational assurance, control coverage, violations, liability summary.
 * Human-readable PDF-style JSON output.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateEvidencePack } from '@/lib/rrl/evidence-pack'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const orgId = request.nextUrl.searchParams.get('org')
    const startParam = request.nextUrl.searchParams.get('start')
    const endParam = request.nextUrl.searchParams.get('end')

    let organizationId: string | null = orgId ?? null
    if (!organizationId) {
      const { data: profile } = await supabase
        .from('responsibilities')
        .select('organization_id')
        .eq('user_id', user.id)
        .not('organization_id', 'is', null)
        .limit(1)
        .single()
      organizationId = (profile as any)?.organization_id ?? null
    }
    if (!organizationId) {
      return NextResponse.json({ error: 'Organization required (org param or user context)' }, { status: 400 })
    }

    const now = new Date()
    const end = endParam ? new Date(endParam) : now
    const start = startParam ? new Date(startParam) : new Date(now.getFullYear(), now.getMonth(), 1)
    const startStr = start.toISOString().slice(0, 10)
    const endStr = end.toISOString().slice(0, 10)

    const pack = await generateEvidencePack({
      organizationId,
      startDate: startStr,
      endDate: endStr,
    })

    const { data: violations } = await supabase
      .from('operational_violations')
      .select('id, external_system, workflow_name, risk_level, status, recommended_resolution, created_at')
      .eq('organization_id', organizationId)
      .gte('created_at', startStr)
      .lte('created_at', endStr)
      .order('created_at', { ascending: false })

    const { data: coverages } = await supabase
      .from('liability_coverages')
      .select('id, coverage_type, max_coverage_amount, deductible, active, policy_version, expires_at')
      .eq('organization_id', organizationId)
      .eq('active', true)

    const { data: mappings } = await supabase
      .from('compliance_mappings')
      .select('framework, control_id, evidence_type, mapping_description')

    const report = {
      title: 'ExecutionOS Operational Assurance Report',
      period: { start: startStr, end: endStr },
      generatedAt: new Date().toISOString(),
      organizationId,
      summary: {
        ...pack.auditorSummary,
        totalViolations: (violations ?? []).length,
        openViolations: (violations ?? []).filter((v: any) => v.status === 'open').length,
        activeCoveragePolicies: (coverages ?? []).length,
        complianceMappings: (mappings ?? []).length,
      },
      controlCoverageSummary: (mappings ?? []).reduce((acc: Record<string, number>, m: any) => {
        const key = `${m.framework}:${m.evidence_type}`
        acc[key] = (acc[key] ?? 0) + 1
        return acc
      }, {}),
      violationsAndResolutions: (violations ?? []).map((v: any) => ({
        id: v.id,
        system: v.external_system,
        workflow: v.workflow_name,
        risk_level: v.risk_level,
        status: v.status,
        recommended_resolution: v.recommended_resolution,
        created_at: v.created_at,
      })),
      liabilityCoverageSummary: (coverages ?? []).map((c: any) => ({
        coverage_type: c.coverage_type,
        max_coverage_amount: c.max_coverage_amount,
        deductible: c.deductible,
        policy_version: c.policy_version,
        expires_at: c.expires_at,
      })),
      evidencePack: pack,
    }

    return NextResponse.json(report)
  } catch (e) {
    console.error('[RRL] audit report failed', e)
    return NextResponse.json(
      { error: 'Report generation failed', message: (e as Error).message },
      { status: 500 }
    )
  }
}
