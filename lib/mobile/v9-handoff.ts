/**
 * V9 — Mobile Handoff Flow
 * Dead simple resume + handoff for mobile users
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

export interface HandoffResult {
  resumeUrl: string
  handoffCode: string
  expiresAt: string
}

/**
 * Generate handoff code and resume URL
 */
export async function generateMobileHandoff(
  supabase: SupabaseClient,
  organizationId: string,
  commandId: string,
  redirectUrl?: string
): Promise<HandoffResult> {
  const service = createServiceClient()
  
  // Generate unique handoff code
  const handoffCode = createHash('sha256')
    .update(`${organizationId}-${commandId}-${Date.now()}`)
    .digest('hex')
    .substring(0, 12)
    .toUpperCase()
  
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString() // 15 minutes
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executionos.com'
  const resumeUrl = `${base}/app/operator/resume?code=${handoffCode}`
  
  // Store handoff code
  await service.from('operator_handoff_codes').insert({
    code: handoffCode,
    organization_id: organizationId,
    redirect_url: redirectUrl || '/app/operator',
    expires_at: expiresAt,
  })
  
  return {
    resumeUrl,
    handoffCode,
    expiresAt,
  }
}

/**
 * Validate handoff code and get redirect URL
 */
export async function validateHandoffCode(
  supabase: SupabaseClient,
  code: string
): Promise<{ valid: boolean; redirectUrl?: string; error?: string }> {
  const service = createServiceClient()
  
  const { data: handoff } = await service
    .from('operator_handoff_codes')
    .select('redirect_url, expires_at')
    .eq('code', code.toUpperCase())
    .maybeSingle()
  
  if (!handoff) {
    return { valid: false, error: 'Invalid handoff code' }
  }
  
  const expiresAt = new Date(handoff.expires_at)
  if (expiresAt < new Date()) {
    return { valid: false, error: 'Handoff code expired' }
  }
  
  // Delete used code (single-use)
  await service
    .from('operator_handoff_codes')
    .delete()
    .eq('code', code.toUpperCase())
  
  return {
    valid: true,
    redirectUrl: handoff.redirect_url || '/app/operator',
  }
}
