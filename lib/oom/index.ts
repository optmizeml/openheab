/**
 * OUTCOME OWNERSHIP MODE — Exports
 */

export {
  computeOwnedOutcomes,
  type OutcomeOwnership,
  type OutcomeStatus,
  type OutcomeCategory,
  type DegradedReasonCode,
} from './outcome-ownership'

export {
  computeReceiptLevel,
  getReceiptCopy,
  resolveProofBundleHash,
  checkInsuranceCoverageForOutcome,
  type ReceiptLevel,
  type GuardianMode,
  type ReceiptCopy,
  RECEIPT_COPY,
} from './receipts'

export {
  buildReceiptArtifact,
  buildReceiptArtifactCanonical,
  buildReceiptEnvelope,
  validateReceiptArtifactNoPII,
  canonicalizeJson,
  computeArtifactHash,
  computeArtifactHashCanonical,
  verifyReceiptSignature,
  generatePlainTextReceipt,
  type ReceiptArtifact,
  type ReceiptArtifactCanonical,
  type ReceiptEnvelope,
} from './receipt-artifact'

export {
  signReceipt,
  verifyReceiptSig,
  buildReceiptPayload,
  type ReceiptSignature,
  type ReceiptPayload,
} from './receipt-signing'
