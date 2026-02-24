/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Auth Helpers
 * 
 * Helper functions for authentication and organization membership checks.
 */

import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

/**
 * Require authentication and return user ID.
 */
export async function requireAuth(): Promise<{ userId: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('Unauthorized')
  }

  return { userId: user.id }
}

/**
 * Require authentication and organization membership.
 * Returns userId and organizationId.
 */
export async function requireOrgMembership(
  organizationId: string
): Promise<{ userId: string; organizationId: string }> {
  const { userId } = await requireAuth()
  const supabase = await createClient()

  // Check organization membership
  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .single()

  if (!member) {
    throw new Error('Not authorized: organization membership required')
  }

  return { userId, organizationId }
}

/**
 * Require authentication (returns user ID).
 * Used when org ID comes from elsewhere.
 */
export async function requireAuthOnly(): Promise<{ userId: string }> {
  return await requireAuth()
}

/**
 * Get organization ID from query params or session.
 */
export async function getOrganizationId(
  searchParams: URLSearchParams,
  userId: string
): Promise<string | null> {
  const orgIdFromQuery = searchParams.get('org')
  if (orgIdFromQuery) {
    return orgIdFromQuery
  }

  // Try to get from user's default organization
  const supabase = await createClient()
  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .single()

  return member?.organization_id || null
}

/**
 * Create error response helper.
 */
export function errorResponse(message: string, status: number = 400): NextResponse {
  return NextResponse.json({ error: message }, { status })
}

/**
 * Create success response helper.
 */
export function successResponse(data: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ ok: true, ...data })
}
