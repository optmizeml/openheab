/**
 * Protocol Distribution Layer — Adapter Wrapper
 * Wraps proof adapters to inject references based on org/connection settings.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { getSystemProtocolMode } from '@/lib/guardian/mode'
import {
  appendToSlackMessage,
  appendToJiraComment,
  appendToZendeskNote,
  appendToSalesforceComment,
  appendToGoogleEmail,
  appendToTeamsMessage,
  addToStripeMetadata,
  appendToOktaNote,
  type ReferenceMode,
} from './inject'
import type { ExecutionEventReference } from './block'
import type { ProofAdapter } from '@/lib/proof-propagation/adapters/registry'

export interface ReferenceInjectionContext {
  organizationId: string
  connectionId?: string | null
  executionEventId: string
  finality: 'soft' | 'firm' | 'irreversible'
  state: string
  canonical: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  verifyUrl: string
  receiptHash?: string | null
}

/**
 * Get reference mode for connection (or org default).
 */
async function getReferenceMode(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string,
  connectionId?: string | null
): Promise<ReferenceMode> {
  // Check connection-specific setting
  if (connectionId) {
    const { data: conn } = await supabase
      .from('org_connections')
      .select('execution_reference_mode')
      .eq('id', connectionId)
      .maybeSingle()
    if (conn?.execution_reference_mode) {
      return conn.execution_reference_mode as ReferenceMode
    }
  }

  // Check org-level setting
  const { data: orgSettings } = await supabase
    .from('org_reference_settings')
    .select('attach_references, allow_compact, allow_full')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (!orgSettings?.attach_references) {
    return 'off'
  }
  if (orgSettings.allow_full) {
    return 'full'
  }
  if (orgSettings.allow_compact) {
    return 'compact'
  }
  return 'off'
}

/**
 * Check if pre-final references are allowed.
 */
async function getAllowPreFinal(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string
): Promise<boolean> {
  const { data: orgSettings } = await supabase
    .from('org_reference_settings')
    .select('allow_pre_final')
    .eq('organization_id', organizationId)
    .maybeSingle()
  return orgSettings?.allow_pre_final ?? false
}

/**
 * Wrap adapter publish call to inject references.
 */
export async function wrapAdapterWithReferenceInjection(
  adapter: ProofAdapter,
  params: Parameters<ProofAdapter['publish']>[0],
  context: ReferenceInjectionContext
): Promise<ReturnType<ProofAdapter['publish']>> {
  const supabase = createServiceClient()
  const { mode: guardianMode } = await getSystemProtocolMode()

  // Guardian safety: disabled if unsafe/halted, compact only if degraded
  if (guardianMode === 'unsafe' || guardianMode === 'halted') {
    return adapter.publish(params)
  }

  const referenceMode = await getReferenceMode(supabase, context.organizationId, context.connectionId)
  if (referenceMode === 'off') {
    return adapter.publish(params)
  }

  // Guardian degraded: force compact mode
  const effectiveMode: ReferenceMode = guardianMode === 'degraded' ? 'compact' : referenceMode

  const allowPreFinal = await getAllowPreFinal(supabase, context.organizationId)

  // Build reference event
  const referenceEvent: ExecutionEventReference = {
    executionEventId: context.executionEventId,
    state: context.state,
    finality: context.finality,
    canonical: context.canonical,
    reliance: context.reliance,
    verifyUrl: context.verifyUrl,
    receiptHash: context.receiptHash ?? null,
  }

  // Inject reference based on adapter type
  const systemName = adapter.systemName
  const publication = params.publication
  let modifiedBody = publication.renderedBody

  if (systemName === 'slack') {
    modifiedBody = appendToSlackMessage(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'jira') {
    modifiedBody = appendToJiraComment(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'zendesk') {
    modifiedBody = appendToZendeskNote(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'salesforce') {
    modifiedBody = appendToSalesforceComment(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'google') {
    modifiedBody = appendToGoogleEmail(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'microsoft') {
    modifiedBody = appendToTeamsMessage(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  } else if (systemName === 'okta') {
    modifiedBody = appendToOktaNote(modifiedBody, {
      event: referenceEvent,
      mode: effectiveMode,
      allowPreFinal,
      currentFinality: context.finality,
    })
  }
  // Stripe handled separately via metadata

  // Call adapter with modified body
  return adapter.publish({
    ...params,
    publication: {
      ...publication,
      renderedBody: modifiedBody,
    },
  })
}
