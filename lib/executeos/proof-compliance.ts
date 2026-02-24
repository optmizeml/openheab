/**
 * Proof & Compliance Lock
 * 
 * Ensures all external actions produce proof bundles and require approvals when needed
 */

import { ConnectorProof } from '@/lib/connectors/types'
import { ActionMapping } from './action-map'
import { createClient } from '@/lib/supabase/server'

export interface ProofBundle {
  actionId: string
  timestamp: string
  action: string
  category: string
  connector: string
  isFallback: boolean
  proof: ConnectorProof & {
    integrity?: {
      payloadHash: string
      resultHash?: string | null
      screenshotHash?: string | null
    }
  }
  compliance: {
    requiresApproval: boolean
    approved: boolean
    approvedAt?: string
    approvedBy?: string
  }
  summary: {
    what: string
    when: string
    where: string // URL or system
    proof: string[] // Links, IDs, screenshots
  }
  incomplete?: boolean // True if proof cannot be produced
  verificationRequired?: boolean // True if user verification needed
}

export interface ComplianceMode {
  mode: 'safe' | 'power'
  approvalRequired: boolean
  rateLimits: {
    emailsPerDay: number
    actionsPerHour: number
  }
}

/**
 * Generate proof bundle for action
 * 
 * MANDATORY: All external actions must produce a proof bundle
 */
export async function generateProofBundle(
  actionId: string,
  action: string,
  category: string,
  connector: string,
  isFallback: boolean,
  proof: ConnectorProof,
  mapping: ActionMapping,
  userId: string
): Promise<ProofBundle> {
  const supabase = await createClient()

  // Validate proof has required fields
  if (!proof.timestamp || !proof.action || !proof.payload) {
    throw new Error('Proof bundle missing required fields. Cannot mark action as complete.')
  }

  // Generate integrity hashes
  const payloadHash = await generateHash(JSON.stringify(proof.payload))
  const resultHash = proof.result ? await generateHash(JSON.stringify(proof.result)) : null
  const screenshotHash = proof.screenshot ? await generateHash(proof.screenshot) : null

  // Check if approval was required and obtained
  const { data: approval } = await supabase
    .from('action_approvals')
    .select('*')
    .eq('action_id', actionId)
    .eq('user_id', userId)
    .single()

  const compliance: ProofBundle['compliance'] = {
    requiresApproval: mapping.requiresApproval,
    approved: approval?.approved ?? false,
    approvedAt: approval?.approved_at,
    approvedBy: approval?.approved_by,
  }

  // Build summary
  const summary: ProofBundle['summary'] = {
    what: `${mapping.category}.${mapping.action}`,
    when: proof.timestamp,
    where: proof.externalLink || proof.payload.url || connector,
    proof: [
      ...(proof.externalId ? [`ID: ${proof.externalId}`] : []),
      ...(proof.externalLink ? [`Link: ${proof.externalLink}`] : []),
      ...(proof.screenshot ? ['Screenshot captured'] : []),
      ...(payloadHash ? [`Payload hash: ${payloadHash.substring(0, 8)}...`] : []),
    ],
  }

  const bundle: ProofBundle = {
    actionId,
    timestamp: proof.timestamp,
    action,
    category,
    connector,
    isFallback,
    proof: {
      ...proof,
      integrity: {
        payloadHash,
        resultHash,
        screenshotHash,
      },
    },
    compliance,
    summary,
  }

  // Store proof bundle (MANDATORY)
  const { error } = await supabase.from('proof_bundles').insert({
    id: actionId,
    user_id: userId,
    bundle: bundle,
    created_at: new Date().toISOString(),
  })

  if (error) {
    throw new Error(`Failed to store proof bundle: ${error.message}. Action cannot be marked as complete.`)
  }

  return bundle
}

/**
 * Generate hash for integrity checking
 */
async function generateHash(data: string): Promise<string> {
  // Use Web Crypto API for hashing
  const encoder = new TextEncoder()
  const dataBuffer = encoder.encode(data)
  const hashBuffer = await crypto.subtle.digest('SHA-256', dataBuffer)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Get compliance mode for user
 */
export async function getUserComplianceMode(userId: string): Promise<ComplianceMode> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('user_compliance')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (data) {
    return {
      mode: data.mode || 'safe',
      approvalRequired: data.approval_required ?? true,
      rateLimits: data.rate_limits || {
        emailsPerDay: 50,
        actionsPerHour: 20,
      },
    }
  }

  // Default: safe mode
  return {
    mode: 'safe',
    approvalRequired: true,
    rateLimits: {
      emailsPerDay: 50,
      actionsPerHour: 20,
    },
  }
}

/**
 * Check if action requires approval
 */
export async function requiresApproval(
  mapping: ActionMapping,
  userId: string
): Promise<boolean> {
  const compliance = await getUserComplianceMode(userId)

  // Always require approval if mapping says so
  if (mapping.requiresApproval) {
    return true
  }

  // Check compliance mode
  if (compliance.mode === 'safe') {
    return true // Safe mode: always require approval
  }

  // Power mode: only require for high-risk
  return mapping.riskLevel === 'high'
}

/**
 * Request approval for action
 */
export async function requestApproval(
  actionId: string,
  action: string,
  category: string,
  payload: any,
  userId: string
): Promise<{ approvalId: string; requiresApproval: boolean }> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('action_approvals')
    .insert({
      id: `approval_${Date.now()}`,
      user_id: userId,
      action_id: actionId,
      action: `${category}.${action}`,
      payload: payload,
      approved: false,
      created_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create approval request: ${error.message}`)
  }

  return {
    approvalId: data.id,
    requiresApproval: true,
  }
}

/**
 * Check approval status
 */
export async function checkApproval(actionId: string, userId: string): Promise<boolean> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('action_approvals')
    .select('approved')
    .eq('action_id', actionId)
    .eq('user_id', userId)
    .single()

  return data?.approved ?? false
}

/**
 * Format proof bundle for user display
 */
export function formatProofBundle(bundle: ProofBundle): string {
  return `**Action Completed**

**What**: ${bundle.summary.what}
**When**: ${bundle.summary.when}
**Where**: ${bundle.summary.where}
**Method**: ${bundle.isFallback ? 'Browser (fallback)' : bundle.connector}

**Proof**:
${bundle.summary.proof.map(p => `- ${p}`).join('\n')}

${bundle.compliance.approved ? '✅ Approved' : '⚠️ Approval required'}`
}
