/**
 * BILATERAL TRUST NETWORK — Counterparty links and shared subjects
 */

import { createClient } from '@/lib/supabase/server'
import type { CounterpartyLink, SharedSubject, RelationshipType, TrustMode, SubjectType } from './types'

export async function createCounterpartyLink(
  orgAId: string,
  orgBId: string,
  relationshipType: RelationshipType,
  trustMode: TrustMode = 'observe'
): Promise<CounterpartyLink> {
  const supabase = await createClient()
  const normalized = [orgAId, orgBId].sort()
  const org_a_id = normalized[0]
  const org_b_id = normalized[1]

  const { data, error } = await supabase
    .from('counterparty_links')
    .upsert(
      {
        org_a_id,
        org_b_id,
        relationship_type: relationshipType,
        trust_mode: trustMode,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'org_a_id,org_b_id' }
    )
    .select()
    .single()

  if (error) throw error
  return mapLink(data)
}

export async function getLinksForOrganization(organizationId: string): Promise<CounterpartyLink[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('counterparty_links')
    .select('*')
    .or(`org_a_id.eq.${organizationId},org_b_id.eq.${organizationId}`)
  return (data ?? []).map(mapLink)
}

export async function getLinkBetweenOrgs(orgAId: string, orgBId: string): Promise<CounterpartyLink | null> {
  const supabase = await createClient()
  const normalized = [orgAId, orgBId].sort()
  const { data } = await supabase
    .from('counterparty_links')
    .select('*')
    .eq('org_a_id', normalized[0])
    .eq('org_b_id', normalized[1])
    .single()
  return data ? mapLink(data) : null
}

export async function addSharedSubject(
  counterpartyLinkId: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  authoritativeStateId?: string
): Promise<SharedSubject> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('shared_subjects')
    .upsert(
      {
        counterparty_link_id: counterpartyLinkId,
        subject_type: subjectType,
        subject_fingerprint: subjectFingerprint,
        authoritative_state_id: authoritativeStateId ?? null,
        last_synced_at: authoritativeStateId ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'counterparty_link_id,subject_type,subject_fingerprint' }
    )
    .select()
    .single()

  if (error) throw error
  return mapSharedSubject(data)
}

export async function updateSharedSubjectState(
  counterpartyLinkId: string,
  subjectType: SubjectType,
  subjectFingerprint: string,
  authoritativeStateId: string
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('shared_subjects')
    .update({
      authoritative_state_id: authoritativeStateId,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('counterparty_link_id', counterpartyLinkId)
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
}

function mapLink(row: any): CounterpartyLink {
  return {
    id: row.id,
    orgAId: row.org_a_id,
    orgBId: row.org_b_id,
    relationshipType: row.relationship_type,
    trustMode: row.trust_mode,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

function mapSharedSubject(row: any): SharedSubject {
  return {
    id: row.id,
    counterpartyLinkId: row.counterparty_link_id,
    subjectType: row.subject_type,
    subjectFingerprint: row.subject_fingerprint,
    authoritativeStateId: row.authoritative_state_id,
    lastSyncedAt: row.last_synced_at ? new Date(row.last_synced_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
