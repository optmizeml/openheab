/**
 * OPERATIONS INBOX LAYER - Execution Attachment
 * 
 * PHASE 5: Attach runs/proofs/guarantees to OperationItems
 */

import { createClient } from '@/lib/supabase/server'
import { updateOperationItemStatus } from './operation-item'

/**
 * Attach execution run to operation item
 */
export async function attachRunToOperationItem(
  itemId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('operation_items')
    .update({
      related_run_id: runId,
      status: 'executing',
    })
    .eq('id', itemId)
}

/**
 * Attach proof to operation item resolution
 */
export async function attachProofToOperationItem(
  itemId: string,
  proofId: string,
  resolutionSummary: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('operation_items')
    .update({
      resolution_proof_id: proofId,
      resolution_summary: resolutionSummary,
      status: 'resolved',
      resolved_at: new Date().toISOString(),
    })
    .eq('id', itemId)
}

/**
 * Resolve operation item with human resolution
 */
export async function resolveOperationItemManually(
  itemId: string,
  userId: string,
  resolutionSummary: string,
  proofId?: string
): Promise<void> {
  await updateOperationItemStatus(itemId, 'resolved', {
    resolutionSummary,
    resolutionProofId: proofId,
  })
}

/**
 * When a run completes, check if it resolves an operation item
 */
export async function checkRunResolvesOperationItem(
  runId: string,
  terminal: string
): Promise<void> {
  const supabase = await createClient()

  if (terminal !== 'COMPLETE' && terminal !== 'COMPLETE_WITH_PROOF') {
    return // Not a successful completion
  }

  // Find operation item linked to this run
  const { data: item } = await supabase
    .from('operation_items')
    .select('*')
    .eq('related_run_id', runId)
    .in('status', ['executing', 'waiting'])
    .single()

  if (!item) {
    return // No linked operation item
  }

  // Get proof if available
  const { data: run } = await supabase
    .from('execution_runs')
    .select('proof_anchor_id')
    .eq('id', runId)
    .single()

  const proofId = run?.proof_anchor_id

  // Resolve operation item
  await attachProofToOperationItem(
    item.id,
    proofId || '',
    `Resolved automatically via execution run ${runId}`
  )

  // PHASE 6: Update guarantee status if linked
  if (item.related_guarantee_id) {
    await updateGuaranteeFromOperationItem(item.related_guarantee_id, 'resolved')
  }
}

/**
 * Link operation item to guarantee
 */
export async function linkOperationItemToGuarantee(
  itemId: string,
  guaranteeId: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('operation_items')
    .update({ related_guarantee_id: guaranteeId })
    .eq('id', itemId)

  // PHASE 6: Degrade guarantee if item is unresolved
  const { data: item } = await supabase
    .from('operation_items')
    .select('status')
    .eq('id', itemId)
    .single()

  if (item && item.status !== 'resolved') {
    await updateGuaranteeFromOperationItem(guaranteeId, 'degraded')
  }
}

/**
 * Update guarantee based on operation item status
 */
async function updateGuaranteeFromOperationItem(
  guaranteeId: string,
  itemStatus: 'resolved' | 'degraded'
): Promise<void> {
  const supabase = await createClient()

  if (itemStatus === 'resolved') {
    // Check if all items for this guarantee are resolved
    const { data: items } = await supabase
      .from('operation_items')
      .select('status')
      .eq('related_guarantee_id', guaranteeId)
      .neq('status', 'resolved')

    if (!items || items.length === 0) {
      // All items resolved - restore guarantee to active
      await supabase
        .from('guarantees')
        .update({ status: 'active' })
        .eq('id', guaranteeId)
    }
  } else {
    // Degrade guarantee
    await supabase
      .from('guarantees')
      .update({ status: 'degraded' })
      .eq('id', guaranteeId)
  }
}
