/**
 * COUNTERPARTY ENROLLMENT TRIGGER — Exports
 */

export {
  deriveCounterpartyFingerprint,
  recordCounterpartyEncounter,
  type EncounterType,
} from './encounter-tracking'

export {
  computeCounterpartyReadiness,
  type CounterpartyReadiness,
} from './readiness-scoring'

export {
  generateEnrollmentPack,
  type EnrollmentPack,
} from './pack-generation'

export {
  shouldDeliverPack,
  deliverEnrollmentPack,
  type DeliveryChannel,
} from './delivery'
