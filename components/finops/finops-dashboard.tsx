/**
 * FINOPS ENTERPRISE SUITE - FinOps Dashboard
 * 
 * PHASE 4: Main dashboard for FinOps operations
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Shield, CheckCircle2, AlertTriangle, Eye, Download, RefreshCw, TrendingDown, Clock } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { AssuranceView } from '@/components/guarantee/assurance-view'
import { EarlyWarningCard } from '@/components/collective/early-warning-card'
import Link from 'next/link'

interface FinOpsDashboardProps {
  organizationId: string
  userId: string
}

export function FinOpsDashboard({ organizationId, userId }: FinOpsDashboardProps) {
  const [loading, setLoading] = useState(true)
  const [coverage, setCoverage] = useState<{
    vendorsConnected: number
    vendorsTotal: number
  } | null>(null)
  const [guarantees, setGuarantees] = useState<{
    active: number
    watching: number
    degraded: number
    broken: number
  } | null>(null)
  const [savings, setSavings] = useState<{
    totalValue: number
    thisMonth: number
  } | null>(null)
  const [workQueue, setWorkQueue] = useState<Array<{
    id: string
    description: string
    assignedTo?: string
    createdAt: string
  }>>([])
  const [earlyWarnings, setEarlyWarnings] = useState<Array<{
    id: string
    patternId: string
    likelihood: number
    expectedTime: string
    recommendedPreparation: string
    status: string
    createdAt: string
  }>>([])

  useEffect(() => {
    loadDashboard()
  }, [organizationId])

  async function loadDashboard() {
    try {
      // Load coverage
      const coverageRes = await fetch(`/api/org/${organizationId}/finops/coverage`)
      const coverageData = await coverageRes.json()
      if (coverageData.success) {
        setCoverage(coverageData.coverage)
      }

      // Load guarantees summary
      const guaranteesRes = await fetch(`/api/org/${organizationId}/finops/guarantees`)
      const guaranteesData = await guaranteesRes.json()
      if (guaranteesData.success) {
        setGuarantees(guaranteesData.summary)
      }

      // Load savings
      const savingsRes = await fetch(`/api/org/${organizationId}/finops/savings`)
      const savingsData = await savingsRes.json()
      if (savingsData.success) {
        setSavings(savingsData.savings)
      }

      // Load work queue
      const queueRes = await fetch(`/api/org/${organizationId}/finops/work-queue`)
      const queueData = await queueRes.json()
      if (queueData.success) {
        setWorkQueue(queueData.items || [])
      }

      // Load early warnings (COLLECTIVE INTELLIGENCE)
      const warningsRes = await fetch(`/api/org/${organizationId}/collective/warnings`)
      const warningsData = await warningsRes.json()
      if (warningsData.success) {
        setEarlyWarnings(warningsData.warnings || [])
      }
    } catch (error) {
      console.error('Failed to load dashboard:', error)
    } finally {
      setLoading(false)
    }
  }

  async function handlePrepareWarning(warningId: string) {
    try {
      const res = await fetch(`/api/org/${organizationId}/collective/warnings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'prepare', warningId }),
      })
      const data = await res.json()
      if (data.success) {
        // Reload warnings
        const warningsRes = await fetch(`/api/org/${organizationId}/collective/warnings`)
        const warningsData = await warningsRes.json()
        if (warningsData.success) {
          setEarlyWarnings(warningsData.warnings || [])
        }
      }
    } catch (error) {
      console.error('Failed to prepare warning:', error)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Coverage Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Coverage
          </CardTitle>
          <CardDescription>
            Vendor portals connected and protected
          </CardDescription>
        </CardHeader>
        <CardContent>
          {coverage && (
            <div className="text-center py-4">
              <div className="text-4xl font-bold text-green-600 mb-2">
                {coverage.vendorsConnected}
              </div>
              <div className="text-sm text-muted-foreground">
                of {coverage.vendorsTotal} vendors protected
              </div>
            </div>
          )}
          <Link href={`/org/${organizationId}/finops/setup`}>
            <Button variant="outline" className="w-full mt-4">
              Add More Vendors
            </Button>
          </Link>
        </CardContent>
      </Card>

      {/* Guarantees Section */}
      <Card>
        <CardHeader>
          <CardTitle>Guarantees</CardTitle>
          <CardDescription>
            Active protection guarantees
          </CardDescription>
        </CardHeader>
        <CardContent>
          {guarantees && (
            <div className="grid grid-cols-4 gap-4 mb-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{guarantees.active}</div>
                <div className="text-sm text-muted-foreground">Active</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{guarantees.watching}</div>
                <div className="text-sm text-muted-foreground">Watching</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-600">{guarantees.degraded}</div>
                <div className="text-sm text-muted-foreground">Needs Attention</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">{guarantees.broken}</div>
                <div className="text-sm text-muted-foreground">Broken</div>
              </div>
            </div>
          )}
          <Link href={`/org/${organizationId}/finops/guarantees`}>
            <Button variant="outline" className="w-full">
              View All Guarantees
            </Button>
          </Link>
        </CardContent>
      </Card>

      {/* Savings Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingDown className="h-5 w-5 text-green-600" />
            Savings
          </CardTitle>
          <CardDescription>
            Value protected and saved
          </CardDescription>
        </CardHeader>
        <CardContent>
          {savings && (
            <div className="space-y-4">
              <div>
                <div className="text-3xl font-bold text-green-600">
                  ${savings.totalValue.toLocaleString()}
                </div>
                <div className="text-sm text-muted-foreground">Total protected</div>
              </div>
              <div>
                <div className="text-xl font-semibold">
                  ${savings.thisMonth.toLocaleString()}
                </div>
                <div className="text-sm text-muted-foreground">This month</div>
              </div>
            </div>
          )}
          <div className="flex gap-2 mt-4">
            <Link href={`/api/org/${organizationId}/finops/exports?type=savings`}>
              <Button variant="outline" className="flex-1">
                <Download className="h-4 w-4 mr-2" />
                Export Ledger
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Early Warnings Section (COLLECTIVE INTELLIGENCE) */}
      {earlyWarnings.length > 0 && (
        <Card className="border-yellow-200 bg-yellow-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-yellow-600" />
              Early Warnings
            </CardTitle>
            <CardDescription>
              We prepared for situations that commonly cause interruptions
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {earlyWarnings.map((warning) => (
                <EarlyWarningCard
                  key={warning.id}
                  warning={{
                    id: warning.id,
                    organizationId,
                    patternId: warning.patternId,
                    likelihood: warning.likelihood,
                    expectedTime: new Date(warning.expectedTime),
                    recommendedPreparation: warning.recommendedPreparation,
                    status: warning.status as any,
                    createdAt: new Date(warning.createdAt),
                    resolvedAt: undefined,
                  }}
                  onPrepare={() => handlePrepareWarning(warning.id)}
                />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Work Queue Section */}
      <Card>
        <CardHeader>
          <CardTitle>Work Queue</CardTitle>
          <CardDescription>
            Items requiring attention
          </CardDescription>
        </CardHeader>
        <CardContent>
          {workQueue.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <CheckCircle2 className="h-12 w-12 mx-auto mb-4 text-green-600" />
              <p>No items requiring attention</p>
            </div>
          ) : (
            <div className="space-y-2">
              {workQueue.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex-1">
                    <p className="font-medium">{item.description}</p>
                    {item.assignedTo && (
                      <p className="text-sm text-muted-foreground">
                        Assigned to: {item.assignedTo}
                      </p>
                    )}
                  </div>
                  <Badge variant="outline">Needs You</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Exports Section */}
      <Card>
        <CardHeader>
          <CardTitle>Audit & Exports</CardTitle>
          <CardDescription>
            Export data for finance teams
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Link href={`/api/org/${organizationId}/finops/exports?type=invoices`}>
              <Button variant="outline" className="w-full justify-start">
                <Download className="h-4 w-4 mr-2" />
                Invoice Index CSV
              </Button>
            </Link>
            <Link href={`/api/org/${organizationId}/finops/exports?type=renewals`}>
              <Button variant="outline" className="w-full justify-start">
                <Download className="h-4 w-4 mr-2" />
                Renewal Log CSV
              </Button>
            </Link>
            <Link href={`/api/org/${organizationId}/finops/exports?type=savings`}>
              <Button variant="outline" className="w-full justify-start">
                <Download className="h-4 w-4 mr-2" />
                Savings Ledger CSV
              </Button>
            </Link>
            <Link href={`/org/${organizationId}/finops/audit`}>
              <Button variant="outline" className="w-full justify-start">
                View Audit Trail
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
