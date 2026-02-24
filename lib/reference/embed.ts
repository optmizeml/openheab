/**
 * Protocol Distribution Layer — Document & Export Embedding
 * Embeds references into downloadable artifacts (PDF, CSV, JSON, webhooks).
 */

import { buildMachineReference, buildCompactReference } from './block'
import type { ExecutionEventReference } from './block'

/**
 * Append reference to PDF footer.
 */
export function appendToPdfFooter(
  originalContent: string,
  event: ExecutionEventReference
): string {
  const ref = buildMachineReference(event)
  return originalContent + '\n\nExecution Reference: ' + ref
}

/**
 * Add reference to JSON export.
 */
export function addToJsonExport(
  originalData: Record<string, unknown>,
  event: ExecutionEventReference
): Record<string, unknown> {
  return {
    ...originalData,
    _execution_reference: buildMachineReference(event),
  }
}

/**
 * Append reference to CSV (as last row comment).
 */
export function appendToCsv(
  originalCsv: string,
  event: ExecutionEventReference
): string {
  const ref = buildCompactReference(event)
  return originalCsv + '\n# Execution Reference: ' + ref
}

/**
 * Add reference to webhook payload.
 */
export function addToWebhookPayload(
  originalPayload: Record<string, unknown>,
  event: ExecutionEventReference
): Record<string, unknown> {
  return {
    ...originalPayload,
    _execution_reference: buildMachineReference(event),
  }
}
