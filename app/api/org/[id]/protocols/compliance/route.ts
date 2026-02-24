/**
 * PROTOCOL / STANDARDIZATION ENGINE - Compliance API
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, isAuthSuccess } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { checkProtocolCompliance } from '@/lib/protocol/compliance-checker'
import { generateProtocolProofPack } from '@/lib/protocol/proof-pack'
import { enrollOrganizationInProtocol } from '@/lib/protocol/auto-enrollment'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id
    const protocolSpecId = request.nextUrl.searchParams.get('protocolSpecId')

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    if (protocolSpecId) {
      // Get specific compliance report
      const { data: report } = await supabase
        .from('protocol_compliance_reports')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('protocol_spec_id', protocolSpecId)
        .single()

      if (!report) {
        // Check compliance if report doesn't exist
        const complianceReport = await checkProtocolCompliance(organizationId, protocolSpecId)
        return NextResponse.json({
          success: true,
          report: complianceReport,
        })
      }

      return NextResponse.json({
        success: true,
        report: {
          id: report.id,
          organizationId: report.organization_id,
          protocolSpecId: report.protocol_spec_id,
          status: report.status,
          missingItems: report.missing_items || [],
          riskNotes: report.risk_notes || [],
          lastCheckedAt: report.last_checked_at,
          proofPackUri: report.proof_pack_uri,
          complianceScore: parseFloat(report.compliance_score || 0),
          details: report.details || {},
        },
      })
    } else {
      // Get all compliance reports
      const { data: reports } = await supabase
        .from('protocol_compliance_reports')
        .select('*')
        .eq('organization_id', organizationId)
        .order('last_checked_at', { ascending: false })

      return NextResponse.json({
        success: true,
        reports: (reports || []).map(r => ({
          id: r.id,
          protocolSpecId: r.protocol_spec_id,
          status: r.status,
          complianceScore: parseFloat(r.compliance_score || 0),
          lastCheckedAt: r.last_checked_at,
        })),
      })
    }
  } catch (error) {
    console.error('Failed to get compliance:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const auth = await requireAuth(request); if (!isAuthSuccess(auth)) return auth; const { userId } = auth
    const organizationId = params.id
    const body = await request.json()

    const supabase = await createClient()

    // Verify access
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', userId)
      .single()

    if (!member || !['owner', 'admin'].includes(member.role)) {
      return NextResponse.json(
        { success: false, error: 'Not authorized' },
        { status: 403 }
      )
    }

    if (body.action === 'check_compliance' && body.protocolSpecId) {
      const report = await checkProtocolCompliance(organizationId, body.protocolSpecId)
      return NextResponse.json({ success: true, report })
    }

    if (body.action === 'generate_proof_pack' && body.protocolSpecId) {
      const proofPack = await generateProtocolProofPack(organizationId, body.protocolSpecId)
      return NextResponse.json({ success: true, proofPack })
    }

    if (body.action === 'enroll' && body.protocolSpecId) {
      await enrollOrganizationInProtocol(organizationId, body.protocolSpecId, false, body.config)
      return NextResponse.json({ success: true })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('Failed to process protocol action:', error)
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
