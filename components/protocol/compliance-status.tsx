/**
 * PROTOCOL / STANDARDIZATION ENGINE - Compliance Status Component
 * 
 * PHASE 6: UI showing compliance status
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CheckCircle2, AlertTriangle, XCircle, Download, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface ComplianceStatusProps {
  organizationId: string
}

interface ComplianceReport {
  id: string
  protocolSpecId: string
  protocolName?: string
  status: 'compliant' | 'partially_compliant' | 'not_compliant'
  complianceScore: number
  missingItems: string[]
  riskNotes: string[]
  lastCheckedAt: string
}

export function ComplianceStatus({ organizationId }: ComplianceStatusProps) {
  const [reports, setReports] = useState<ComplianceReport[]>([])
  const [loading, setLoading] = useState(true)
  const [protocolSpecs, setProtocolSpecs] = useState<Record<string, { name: string }>>({})

  useEffect(() => {
    loadCompliance()
    loadProtocolSpecs()
  }, [organizationId])

  async function loadCompliance() {
    try {
      const res = await fetch(`/api/org/${organizationId}/protocols/compliance`)
      const data = await res.json()
      if (data.success) {
        setReports(data.reports || [])
      }
    } catch (error) {
      console.error('Failed to load compliance:', error)
    } finally {
      setLoading(false)
    }
  }

  async function loadProtocolSpecs() {
    try {
      const res = await fetch('/api/protocol/specs')
      const data = await res.json()
      if (data.success) {
        const specsMap: Record<string, { name: string }> = {}
        for (const spec of data.specs || []) {
          specsMap[spec.id] = { name: spec.name }
        }
        setProtocolSpecs(specsMap)
      }
    } catch (error) {
      console.error('Failed to load protocol specs:', error)
    }
  }

  async function checkCompliance(protocolSpecId: string) {
    try {
      const res = await fetch(`/api/org/${organizationId}/protocols/compliance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'check_compliance',
          protocolSpecId,
        }),
      })
      const data = await res.json()
      if (data.success) {
        await loadCompliance()
      }
    } catch (error) {
      console.error('Failed to check compliance:', error)
    }
  }

  async function generateProofPack(protocolSpecId: string) {
    try {
      const res = await fetch(`/api/org/${organizationId}/protocols/compliance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_proof_pack',
          protocolSpecId,
        }),
      })
      const data = await res.json()
      if (data.success && data.proofPack?.assuranceReportPdfUri) {
        window.open(data.proofPack.assuranceReportPdfUri, '_blank')
      }
    } catch (error) {
      console.error('Failed to generate proof pack:', error)
    }
  }

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground">Loading...</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold mb-2">Protocol Compliance</h2>
        <p className="text-muted-foreground">
          Your operational assurance level across standardized protocols
        </p>
      </div>

      {reports.length === 0 ? (
        <Card>
          <CardContent className="text-center py-8 text-muted-foreground">
            <p>No protocol enrollments yet</p>
            <p className="text-sm mt-2">Enroll in a protocol to start tracking compliance</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <Card
              key={report.id}
              className={cn(
                report.status === 'compliant' && 'border-green-200 bg-green-50',
                report.status === 'partially_compliant' && 'border-yellow-200 bg-yellow-50',
                report.status === 'not_compliant' && 'border-red-200 bg-red-50'
              )}
            >
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {report.status === 'compliant' && <CheckCircle2 className="h-5 w-5 text-green-600" />}
                      {report.status === 'partially_compliant' && <AlertTriangle className="h-5 w-5 text-yellow-600" />}
                      {report.status === 'not_compliant' && <XCircle className="h-5 w-5 text-red-600" />}
                      {protocolSpecs[report.protocolSpecId]?.name || 'Protocol'}
                    </CardTitle>
                    <CardDescription>
                      {report.status === 'compliant'
                        ? 'You are compliant with this protocol'
                        : report.status === 'partially_compliant'
                        ? 'Partially compliant - some requirements missing'
                        : 'Not compliant - requirements missing'}
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      report.status === 'compliant' && 'bg-green-100 text-green-700',
                      report.status === 'partially_compliant' && 'bg-yellow-100 text-yellow-700',
                      report.status === 'not_compliant' && 'bg-red-100 text-red-700'
                    )}
                  >
                    {report.complianceScore}%
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {report.missingItems.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">Missing Requirements:</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                        {report.missingItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {report.riskNotes.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">Risk Notes:</p>
                      <ul className="list-disc list-inside space-y-1 text-sm text-yellow-700">
                        {report.riskNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => checkCompliance(report.protocolSpecId)}
                    >
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Recheck
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => generateProofPack(report.protocolSpecId)}
                    >
                      <Download className="h-4 w-4 mr-2" />
                      Generate Proof Pack
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
