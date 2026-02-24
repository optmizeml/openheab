/**
 * FINOPS ENTERPRISE SUITE - Exports
 * 
 * PHASE 5: Export functionality for finance teams
 */

import { createClient } from '@/lib/supabase/server'

export interface InvoiceIndexRow {
  vendor: string
  month: string
  amount?: number
  fileProofLink: string
  capturedAt: string
}

export interface RenewalLogRow {
  vendor: string
  subscriptionName: string
  renewalDate: string
  action: 'stopped' | 'approved' | 'auto_cancelled'
  approvedBy?: string
  approvalDate?: string
  amount?: number
}

export interface SavingsLedgerRow {
  date: string
  action: string
  vendor: string
  estimatedValue: number
  confidence: number
  proofLink?: string
}

/**
 * Export invoice index CSV
 */
export async function exportInvoiceIndex(organizationId: string): Promise<string> {
  const supabase = await createClient()

  // Get all invoice-related proof stories/action records
  const { data: invoices } = await supabase
    .from('action_records')
    .select(`
      domain,
      performed_at,
      proof_json,
      goals!inner(organization_id)
    `)
    .eq('goals.organization_id', organizationId)
    .eq('action_type', 'download_invoice')
    .order('performed_at', { ascending: false })

  const rows: InvoiceIndexRow[] = []

  for (const invoice of invoices || []) {
    const date = new Date(invoice.performed_at)
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const proof = invoice.proof_json as any

    rows.push({
      vendor: invoice.domain || 'Unknown',
      month,
      amount: proof?.amount,
      fileProofLink: proof?.fileUrl || proof?.screenshotUrl || '',
      capturedAt: invoice.performed_at,
    })
  }

  // Convert to CSV
  const headers = ['Vendor', 'Month', 'Amount', 'File Proof Link', 'Captured At']
  const csvRows = [
    headers.join(','),
    ...rows.map(row => [
      `"${row.vendor}"`,
      `"${row.month}"`,
      row.amount || '',
      `"${row.fileProofLink}"`,
      `"${row.capturedAt}"`,
    ].join(',')),
  ]

  return csvRows.join('\n')
}

/**
 * Export renewal log CSV
 */
export async function exportRenewalLog(organizationId: string): Promise<string> {
  const supabase = await createClient()

  // Get all subscription-related actions
  const { data: renewals } = await supabase
    .from('action_records')
    .select(`
      domain,
      action_type,
      performed_at,
      metadata,
      goals!inner(organization_id, intent_text)
    `)
    .eq('goals.organization_id', organizationId)
    .in('action_type', ['cancel_subscription', 'confirm_renewal', 'review_subscription'])
    .order('performed_at', { ascending: false })

  const rows: RenewalLogRow[] = []

  for (const renewal of renewals || []) {
    const metadata = renewal.metadata as any
    const action: 'stopped' | 'approved' | 'auto_cancelled' =
      renewal.action_type === 'cancel_subscription' ? 'stopped' :
      renewal.action_type === 'confirm_renewal' ? 'approved' :
      'auto_cancelled'

    rows.push({
      vendor: renewal.domain || 'Unknown',
      subscriptionName: (Array.isArray(renewal.goals) ? renewal.goals[0]?.intent_text : (renewal.goals as { intent_text?: string })?.intent_text) || 'Unknown',
      renewalDate: metadata?.renewalDate || renewal.performed_at,
      action,
      approvedBy: metadata?.approvedBy,
      approvalDate: metadata?.approvedAt,
      amount: metadata?.amount,
    })
  }

  // Convert to CSV
  const headers = ['Vendor', 'Subscription Name', 'Renewal Date', 'Action', 'Approved By', 'Approval Date', 'Amount']
  const csvRows = [
    headers.join(','),
    ...rows.map(row => [
      `"${row.vendor}"`,
      `"${row.subscriptionName}"`,
      `"${row.renewalDate}"`,
      `"${row.action}"`,
      `"${row.approvedBy || ''}"`,
      `"${row.approvalDate || ''}"`,
      row.amount || '',
    ].join(',')),
  ]

  return csvRows.join('\n')
}

/**
 * Export savings ledger CSV
 */
export async function exportSavingsLedger(organizationId: string): Promise<string> {
  const supabase = await createClient()

  // Get value ledger entries for org
  const { data: savings } = await supabase
    .from('value_ledger')
    .select(`
      *,
      goals!inner(organization_id)
    `)
    .eq('goals.organization_id', organizationId)
    .order('created_at', { ascending: false })

  const rows: SavingsLedgerRow[] = []

  for (const entry of savings || []) {
    rows.push({
      date: entry.created_at,
      action: entry.action_type || 'unknown',
      vendor: entry.domain || 'Unknown',
      estimatedValue: entry.value_amount || 0,
      confidence: entry.confidence || 0.5,
      proofLink: entry.proof_anchor_id ? `/proof/${entry.proof_anchor_id}` : undefined,
    })
  }

  // Convert to CSV
  const headers = ['Date', 'Action', 'Vendor', 'Estimated Value', 'Confidence', 'Proof Link']
  const csvRows = [
    headers.join(','),
    ...rows.map(row => [
      `"${row.date}"`,
      `"${row.action}"`,
      `"${row.vendor}"`,
      row.estimatedValue,
      row.confidence,
      `"${row.proofLink || ''}"`,
    ].join(',')),
  ]

  return csvRows.join('\n')
}
