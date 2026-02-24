/**
 * PHASE 7: Organization Invites
 * 
 * Email-based invite flow with tokens
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export interface OrganizationInvite {
  id: string
  organizationId: string
  email: string
  role: 'owner' | 'admin' | 'operator' | 'viewer'
  token: string
  invitedByUserId: string
  acceptedAt?: string
  expiresAt: string
  createdAt: string
}

/**
 * Create an organization invite
 */
export async function createOrganizationInvite(
  organizationId: string,
  email: string,
  role: 'owner' | 'admin' | 'operator' | 'viewer',
  invitedByUserId: string
): Promise<OrganizationInvite> {
  const supabase = await createClient()
  
  // Generate secure token
  const token = crypto.randomBytes(32).toString('hex')
  
  // Set expiry (7 days)
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 7)
  
  const { data: invite, error } = await supabase
    .from('organization_invites')
    .insert({
      organization_id: organizationId,
      email: email.toLowerCase(),
      role,
      token,
      invited_by_user_id: invitedByUserId,
      expires_at: expiresAt.toISOString(),
    })
    .select()
    .single()
  
  if (error) {
    throw new Error(`Failed to create invite: ${error.message}`)
  }
  
  return {
    id: invite.id,
    organizationId: invite.organization_id,
    email: invite.email,
    role: invite.role,
    token: invite.token,
    invitedByUserId: invite.invited_by_user_id,
    acceptedAt: invite.accepted_at || undefined,
    expiresAt: invite.expires_at,
    createdAt: invite.created_at,
  }
}

/**
 * Get invite by token
 */
export async function getInviteByToken(token: string): Promise<OrganizationInvite | null> {
  const supabase = await createClient()
  
  const { data: invite } = await supabase
    .from('organization_invites')
    .select('*')
    .eq('token', token)
    .single()
  
  if (!invite) {
    return null
  }
  
  // Check if expired
  if (new Date(invite.expires_at) < new Date()) {
    return null
  }
  
  // Check if already accepted
  if (invite.accepted_at) {
    return null
  }
  
  return {
    id: invite.id,
    organizationId: invite.organization_id,
    email: invite.email,
    role: invite.role,
    token: invite.token,
    invitedByUserId: invite.invited_by_user_id,
    acceptedAt: invite.accepted_at || undefined,
    expiresAt: invite.expires_at,
    createdAt: invite.created_at,
  }
}

/**
 * Accept an invite
 */
export async function acceptInvite(
  token: string,
  userId: string
): Promise<void> {
  const supabase = await createClient()
  
  const invite = await getInviteByToken(token)
  if (!invite) {
    throw new Error('Invalid or expired invite')
  }
  
  // Check if user email matches invite email
  const { data: user } = await supabase.auth.admin.getUserById(userId)
  if (!user?.user?.email || user.user.email.toLowerCase() !== invite.email) {
    throw new Error('Invite email does not match user email')
  }
  
  // Check if user is already a member
  const { data: existingMember } = await supabase
    .from('organization_members')
    .select('id')
    .eq('organization_id', invite.organizationId)
    .eq('user_id', userId)
    .single()
  
  if (existingMember) {
    // Already a member, just mark invite as accepted
    await supabase
      .from('organization_invites')
      .update({ accepted_at: new Date().toISOString() })
      .eq('id', invite.id)
    return
  }
  
  // Add user to organization
  await supabase
    .from('organization_members')
    .insert({
      organization_id: invite.organizationId,
      user_id: userId,
      role: invite.role,
    })
  
  // Mark invite as accepted
  await supabase
    .from('organization_invites')
    .update({ accepted_at: new Date().toISOString() })
    .eq('id', invite.id)
  
  // Log activity
  const { logOrganizationActivity } = await import('./activity')
  await logOrganizationActivity(
    invite.organizationId,
    userId,
    'member_added',
    'organization_member',
    userId
  )
}
